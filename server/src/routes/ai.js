import express from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { executeToolCall, getToolDeclarations, MAX_TOOL_CALLS_PER_TURN } from '../ai/tools.js';

const chatSchema = z.object({
  businessId: z.string().trim().min(1, 'businessId es obligatorio'),
  messages: z.array(
    z.object({
      role: z.enum(['user', 'assistant', 'model']),
      content: z.string().trim().min(1, 'El mensaje no puede estar vacío').max(2000)
    })
  ).min(1, 'Debes enviar al menos un mensaje').max(30)
});

const insightsSchema = z.object({
  businessId: z.string().trim().min(1, 'businessId es obligatorio'),
  periodDays: z.union([z.literal(7), z.literal(30)]).default(30)
});

const promoSchema = z.object({
  businessId: z.string().trim().min(1, 'businessId es obligatorio')
});

function formatHourRange(hhmm) {
  const h = Number(String(hhmm).slice(0, 2));
  return `${String(h).padStart(2, '0')}:00 a ${String(h + 1).padStart(2, '0')}:00`;
}

function countWords(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean).length;
}

const PROMO_MAX_WORDS = 60;

const promoLimiterOptions = {
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Has generado demasiados borradores seguidos. Espera un minuto antes de continuar.' }
};

const discoverSchema = z.object({
  messages: z.array(
    z.object({
      role: z.enum(['user', 'assistant', 'model']),
      content: z.string().trim().min(1, 'El mensaje no puede estar vacío').max(2000)
    })
  ).min(1, 'Debes enviar al menos un mensaje').max(30)
});

// Solo datos públicos del local: nada de clientes, citas ni teléfonos personales.
function buildPublicCatalog(businesses) {
  return businesses.map(b => ({
    id: b.id,
    nombre: b.name,
    categoria: b.category,
    direccion: b.address,
    telefono: b.phone,
    horario: `${b.openTime} a ${b.closeTime}`,
    especialistas: b.barbers.map(x => ({ nombre: x.name, especialidad: x.role })),
    servicios: b.services.map(s => ({ nombre: s.name, precioCOP: s.price, duracionMin: s.duration }))
  }));
}

// Catálogo oficial del local: única fuente de precios, servicios, horarios y especialistas para el chat
export function buildBusinessCatalog(business) {
  return {
    nombre: business.name,
    horario: `${business.openTime} a ${business.closeTime}`,
    servicios: (business.services || []).map(s => ({
      nombre: s.name,
      precioCOP: s.price,
      duracionMin: s.duration
    })),
    especialistas: (business.barbers || []).map(b => b.name)
  };
}

// Respaldo sin IA: información del local directamente desde los datos
export function buildFallbackChatReply(business) {
  const servicios = (business.services || []).map(s => `- ${s.name}: $${Number(s.price).toLocaleString('es-CO')} COP (${s.duration} min)`);
  const especialistas = (business.barbers || []).map(b => b.name).join(', ');
  return [
    'Por ahora el asistente inteligente no está disponible, pero aquí tienes la información del local:',
    `Horario: ${business.openTime} a ${business.closeTime}.`,
    'Servicios:',
    ...servicios,
    `Especialistas: ${especialistas || 'sin datos'}.`,
    'Para reservar, usa la pestaña Reservar y elige el servicio, el especialista y la hora. Intenta de nuevo en unos minutos para que te ayude a confirmar.'
  ].join('\n');
}

// Respaldo sin IA para el modo cliente: locales, horarios y precios del catálogo público
export function buildFallbackDiscoverReply(catalog) {
  const lines = [];
  catalog.forEach(b => {
    lines.push(`${b.nombre} (${b.horario}):`);
    b.servicios.forEach(s => lines.push(`- ${s.nombre}: $${Number(s.precioCOP).toLocaleString('es-CO')} COP (${s.duracionMin} min)`));
  });
  return [
    'Por ahora el asistente inteligente no está disponible, pero aquí tienes los locales y sus precios:',
    ...lines,
    'Intenta de nuevo en unos minutos para una comparación más detallada.'
  ].join('\n');
}

// Respuesta fija cuando una hora está ocupada: lista horarios libres reales del sistema
export function buildSlotConflictReply(conflict) {
  const alternativas = Array.isArray(conflict.alternativas) ? conflict.alternativas : [];
  if (!conflict.alternativas) {
    const motivo = conflict.error ? ` Motivo: ${conflict.error}.` : '';
    return `No pude agendar esa cita.${motivo} ¿Quieres intentar con otra fecha u hora?`;
  }
  if (!alternativas.length) {
    return 'Ese horario ya está ocupado y no encuentro horarios libres para ese servicio ese día. ¿Quieres probar otra fecha?';
  }
  const lines = alternativas.map(a => `- ${a.barbero}: ${a.horarios.join(', ')}`);
  return `Ese horario ya está ocupado. Estos horarios sí están libres para ese servicio:\n${lines.join('\n')}\n¿Cuál te sirve? Dime el horario y el especialista y te pido la confirmación.`;
}

const recoverySchema = z.object({
  businessId: z.string().trim().min(1, 'businessId es obligatorio'),
  clientId: z.string().trim().min(1, 'clientId es obligatorio')
});

function formatServerDateContext(now) {
  const days = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return {
    isoDate: `${y}-${m}-${d}`,
    weekday: days[now.getDay()],
    time24: `${hh}:${mm}`
  };
}

function buildChatSystemInstruction({ businessName, hasUserId, dateCtx, catalog }) {
  return [
    `Eres el asistente virtual de reservas de UrbanTime para el local "${businessName}".`,
    `Fecha y hora actual del servidor: ${dateCtx.weekday} ${dateCtx.isoDate}, ${dateCtx.time24} (zona local). Usa esta referencia para resolver "hoy", "mañana" o días de la semana en formato YYYY-MM-DD y horas en formato 24h HH:MM.`,
    'Responde siempre en español colombiano neutro, breve y amable.',
    'Solo puedes ayudar con citas, disponibilidad, servicios, precios, barberos/estilistas e información del local. Si el usuario pregunta temas ajenos (ej. consejos médicos, política, programación u otros temas), responde amablemente que solo puedes ayudar con citas e información del local.',
    'Nunca inventes precios, horarios ni disponibilidad: usa siempre las herramientas info_negocio y consultar_disponibilidad.',
    `Catálogo oficial del local (única fuente de precios, servicios, horarios y especialistas): ${JSON.stringify(catalog)}`,
    'Cuando des un precio, usa exactamente el "precioCOP" del catálogo y el nombre exacto del servicio. Si el servicio o el precio que piden no aparecen en el catálogo, dilo y no inventes un precio.',
    'Si una hora está ocupada con un barbero, dilo claramente ("ese horario ya está ocupado con X") y ofrece horarios libres del mismo barbero u otro especialista. Nunca digas que una cita quedó confirmada si crear_cita no devolvió ok:true.',
    'Si el usuario pide recomendaciones o su historial, usa historial_y_recomendacion y sugiere como máximo 1 servicio: el que venga en "recomendacion", con su precio tal como viene en la herramienta.',
    hasUserId
      ? 'Antes de ejecutar crear_cita, cancelar_cita o reprogramar_cita, DEBES presentar primero un resumen claro con servicio, barbero, fecha, hora y precio (en COP) y pedir confirmación explícita al usuario. Solo llama la herramienta con confirmed: true después de que el usuario confirme en un mensaje siguiente.'
      : 'El usuario NO ha iniciado sesión (sin X-User-Id). Solo puedes consultar disponibilidad e información del local; si intenta crear, listar, cancelar o reprogramar citas, indícale amablemente que necesita estar identificado como usuario para gestionar sus citas.'
  ].join('\n');
}

function shouldOfferConfirmationButtons(replyText, actions, requiresConfirmationFlag) {
  if (actions.length > 0) return false;
  if (requiresConfirmationFlag) return true;
  const text = String(replyText || '').toLowerCase();
  return /(confirmas|deseas confirmar|quieres confirmar|confírmame|para confirmar|¿confirma)/.test(text);
}

export function createAiRouter({ dataProvider, geminiClient, nowProvider = () => new Date() }) {
  const router = express.Router();

  const chatLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: req => req.header('X-User-Id')?.trim() || req.ip,
    message: { error: 'Has enviado demasiados mensajes seguidos. Espera un minuto antes de continuar.' }
  });

  // 1. Asistente virtual de reservas con function calling
  router.post('/chat', chatLimiter, async (req, res, next) => {
    try {
      const parsed = chatSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Solicitud inválida' });
      }

      const { businessId, messages } = parsed.data;
      const userId = req.header('X-User-Id')?.trim() || null;
      const hasUserId = Boolean(userId);

      // Verifica que el negocio exista antes de invocar al modelo
      const business = await dataProvider.getBusinessInfo(businessId);
      const dateCtx = formatServerDateContext(nowProvider());
      const systemInstruction = buildChatSystemInstruction({
        businessName: business.name,
        catalog: buildBusinessCatalog(business),
        hasUserId,
        dateCtx
      });

      const declarations = getToolDeclarations({ hasUserId });
      const contents = messages.map(msg => ({
        role: msg.role === 'assistant' ? 'model' : msg.role,
        parts: [{ text: msg.content }]
      }));

      const lastUserMessage = [...messages].reverse().find(m => m.role === 'user')?.content || '';
      const hasPriorAssistantTurn = messages.some(m => m.role === 'assistant' || m.role === 'model');

      const executedActions = [];
      let requiresConfirmation = false;
      let slotConflict = null;
      let toolCallCount = 0;

      let response = await geminiClient.generateContent({
        contents,
        systemInstruction,
        tools: [{ functionDeclarations: declarations }]
      });

      while (response.functionCalls && response.functionCalls.length > 0 && toolCallCount < MAX_TOOL_CALLS_PER_TURN) {
        const modelContent = response.candidates?.[0]?.content || {
          role: 'model',
          parts: response.functionCalls.map(fc => ({ functionCall: fc }))
        };
        contents.push(modelContent);

        const functionResponseParts = [];
        const remainingQuota = MAX_TOOL_CALLS_PER_TURN - toolCallCount;
        const callsToRun = response.functionCalls.slice(0, remainingQuota);

        for (const call of callsToRun) {
          toolCallCount += 1;
          const result = await executeToolCall({
            name: call.name,
            args: call.args || {},
            dataProvider,
            context: { userId, businessId, lastUserMessage, hasPriorAssistantTurn }
          });

          if (result.requiresConfirmation) requiresConfirmation = true;
          if (call.name === 'crear_cita' && !result.ok && !result.requiresConfirmation) slotConflict = result;
          if (result.ok && result.action) executedActions.push(result.action);

          functionResponseParts.push({
            functionResponse: {
              ...(call.id ? { id: call.id } : {}),
              name: call.name,
              response: { result }
            }
          });
        }

        contents.push({
          role: 'user',
          parts: functionResponseParts
        });

        // Si ya se alcanzó el máximo de 5 llamadas, pedir respuesta final sin más herramientas
        const toolsForNextTurn = toolCallCount >= MAX_TOOL_CALLS_PER_TURN
          ? undefined
          : [{ functionDeclarations: declarations }];

        response = await geminiClient.generateContent({
          contents,
          systemInstruction,
          tools: toolsForNextTurn
        });
      }

      let reply = (response.text || '').trim() || 'Listo, ¿en qué más te puedo ayudar con tu cita?';
      if (slotConflict && executedActions.length === 0) {
        reply = buildSlotConflictReply(slotConflict);
      }
      const awaitingConfirmation = shouldOfferConfirmationButtons(reply, executedActions, requiresConfirmation);

      return res.json({
        reply,
        actions: executedActions,
        awaitingConfirmation,
        toolCallsUsed: toolCallCount
      });
    } catch (err) {
      if (err.code === 'AI_UNAVAILABLE') {
        const business = await dataProvider.getBusinessInfo(req.body?.businessId).catch(() => null);
        if (business) {
          return res.json({ reply: buildFallbackChatReply(business), actions: [], awaitingConfirmation: false, fallback: true });
        }
      }
      return next(err);
    }
  });

  // 2. Analista de negocios
  router.post('/insights', async (req, res, next) => {
    try {
      const parsed = insightsSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Parámetros inválidos (periodDays debe ser 7 o 30)' });
      }

      const { businessId, periodDays } = parsed.data;
      const metrics = await dataProvider.getBusinessMetrics({ businessId, periodDays });

      const systemInstruction = [
        'Eres analista de negocios de UrbanTime.',
        'Resume las métricas entregadas en español colombiano claro, en máximo 5 viñetas (usando "-" al inicio de cada línea).',
        'Incluye exactamente una recomendación accionable al final basada únicamente en estos números.',
        'REGLA CRÍTICA: solo interpreta las cifras exactas del JSON entregado. No puedes inventar, estimar, proyectar ni agregar datos o cifras que no aparezcan en el JSON.'
      ].join('\n');

      const response = await geminiClient.generateContent({
        systemInstruction,
        contents: [
          {
            role: 'user',
            parts: [{ text: `Analiza estas métricas exactas del negocio:\n${JSON.stringify(metrics, null, 2)}` }]
          }
        ]
      });

      return res.json({
        metrics,
        summary: (response.text || '').trim()
      });
    } catch (err) {
      return next(err);
    }
  });

  // 3. Borrador de recuperación de clientes inactivos (NO envía nada)
  router.post('/recovery-message', async (req, res, next) => {
    try {
      const parsed = recoverySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Parámetros inválidos' });
      }

      const { businessId, clientId } = parsed.data;
      const business = await dataProvider.getBusinessInfo(businessId);
      const inactiveClients = await dataProvider.getInactiveClients({ businessId, days: 30 });
      const client = inactiveClients.find(c => c.clientId === clientId);

      if (!client) {
        return res.status(404).json({ error: 'Cliente inactivo no encontrado para este negocio' });
      }

      const systemInstruction = [
        'Redacta únicamente el borrador de un mensaje corto de WhatsApp para recuperar a un cliente que no vuelve hace tiempo.',
        'Reglas obligatorias:',
        '- Español colombiano cercano y amable.',
        '- Máximo 60 palabras.',
        '- Menciona el nombre del cliente y su último servicio.',
        '- Invítalo a volver al local sin prometer descuentos, promociones ni regalos que no existen.',
        '- Devuelve solo el texto del mensaje listo para copiar.'
      ].join('\n');

      const response = await geminiClient.generateContent({
        systemInstruction,
        contents: [
          {
            role: 'user',
            parts: [{
              text: JSON.stringify({
                businessName: business.name,
                clientName: client.name,
                lastService: client.lastService,
                lastAppointmentDate: client.lastAppointmentDate,
                daysSinceLastVisit: client.daysSinceLastVisit
              })
            }]
          }
        ]
      });

      return res.json({
        client,
        draft: (response.text || '').trim(),
        sent: false
      });
    } catch (err) {
      return next(err);
    }
  });

  // 4. Borrador de promoción para horas bajas reales (NO envía nada, sin descuentos inventados)
  const promoLimiter = rateLimit({
    ...promoLimiterOptions,
    keyGenerator: req => req.header('X-User-Id')?.trim() || req.ip
  });

  router.post('/promo-draft', promoLimiter, async (req, res, next) => {
    try {
      const parsed = promoSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Parámetros inválidos' });
      }

      const { businessId } = parsed.data;
      const business = await dataProvider.getBusinessInfo(businessId);
      const metrics = await dataProvider.getBusinessMetrics({ businessId, periodDays: 30 });
      const slowHours = (metrics.slowHours || []).map(h => formatHourRange(h.hour));

      if (!slowHours.length) {
        return res.json({ draft: null, reason: 'sin_horas_bajas', slowHours: [], sent: false });
      }

      const systemInstruction = [
        'Redacta únicamente un borrador corto para WhatsApp o Instagram que invite a reservar en las horas indicadas en "horasBajas".',
        `Máximo ${PROMO_MAX_WORDS} palabras. Tono cercano y en español colombiano.`,
        'Usa solo las horas de "horasBajas"; no inventes otras horas, servicios, precios ni disponibilidad.',
        'No prometas descuentos, promociones, regalos ni beneficios que no estén en los datos.',
        'Devuelve solo el texto del mensaje, sin comillas ni explicaciones.'
      ].join('\n');

      const response = await geminiClient.generateContent({
        systemInstruction,
        contents: [
          {
            role: 'user',
            parts: [{
              text: JSON.stringify({ businessName: business.name, horasBajas: slowHours })
            }]
          }
        ]
      });

      const draft = (response.text || '').trim();
      return res.json({
        draft,
        slowHours,
        sent: false,
        wordCount: countWords(draft),
        withinLimit: countWords(draft) <= PROMO_MAX_WORDS
      });
    } catch (err) {
      return next(err);
    }
  });

  // 5. Modo cliente: ayuda a elegir local comparando el catálogo público (sin reservar)
  const discoverLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: req => req.ip,
    message: { error: 'Has enviado demasiados mensajes seguidos. Espera un minuto antes de continuar.' }
  });

  router.post('/discover', discoverLimiter, async (req, res, next) => {
    try {
      const parsed = discoverSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Solicitud inválida' });
      }

      const catalog = buildPublicCatalog(await dataProvider.listBusinesses());
      const systemInstruction = [
        'Eres el asistente de descubrimiento de UrbanTime para clientes. Ayudas a elegir barbería o salón comparando los locales del catálogo.',
        'Responde siempre en español colombiano, breve y amable, en texto plano (sin asteriscos ni markdown; usa frases cortas o guiones simples).',
        'Usa únicamente el catálogo entregado. Nunca inventes precios, servicios, horarios, especialistas, calificaciones ni reseñas.',
        'No hay calificaciones ni reseñas de clientes. Si preguntan por "la mejor", no declares un ganador absoluto: pregunta o toma como criterio lo que diga el cliente (precio, servicio, especialista, horario) y compara con datos del catálogo, mostrando pros y contras.',
        'Los precios son en COP tal como aparecen en el catálogo.',
        'No conoces la ubicación del cliente: no asumas cercanía. Si pregunta por el local más cercano, pídele su zona o dirección.',
        'No reservas citas desde aquí: si quiere reservar, indícale que cambie a "Reservar", elija el local y pida la cita.',
        'Solo hablas de los locales del catálogo. Para otros temas responde amablemente que solo ayudas a elegir barbería o salón.',
        `Catálogo de locales: ${JSON.stringify(catalog)}`
      ].join('\n');

      const contents = parsed.data.messages.map(msg => ({
        role: msg.role === 'assistant' ? 'model' : msg.role,
        parts: [{ text: msg.content }]
      }));

      const response = await geminiClient.generateContent({ systemInstruction, contents });
      const reply = (response.text || '').trim() || 'Cuéntame qué buscas (precio, servicio o especialista) y te ayudo a comparar.';
      return res.json({ reply, locales: catalog.length });
    } catch (err) {
      if (err.code === 'AI_UNAVAILABLE') {
        const businesses = await dataProvider.listBusinesses().catch(() => null);
        if (businesses) {
          return res.json({
            reply: buildFallbackDiscoverReply(buildPublicCatalog(businesses)),
            locales: businesses.length,
            fallback: true
          });
        }
      }
      return next(err);
    }
  });

  return router;
}
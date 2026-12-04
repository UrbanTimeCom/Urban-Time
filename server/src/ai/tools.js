export const MAX_TOOL_CALLS_PER_TURN = 5;

const MUTATING_TOOLS = new Set(['crear_cita', 'cancelar_cita', 'reprogramar_cita']);
const AUTH_REQUIRED_TOOLS = new Set(['listar_mis_citas', 'crear_cita', 'cancelar_cita', 'reprogramar_cita', 'historial_y_recomendacion']);

// Acepta cualquier forma de hora que escriba la IA y la convierte a HH:MM (24h).
// Ejemplos: "3:00 PM", "3 pm", "15:00:00", "15:00" -> "15:00" / "03:00 PM" -> "15:00"
export function normalizeHour(value) {
  const raw = String(value || '').trim().toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ')
    .replace(/a m$/, 'am').replace(/p m$/, 'pm');
  const m = /^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*(am|pm)?$/.exec(raw);
  if (!m) return value;
  let h = Number(m[1]);
  const min = Number(m[2] || 0);
  if (m[3] === 'pm' && h < 12) h += 12;
  if (m[3] === 'am' && h === 12) h = 0;
  if (h > 23 || min > 59) return value;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function isExplicitUserConfirmation(messageText) {
  const norm = normalizeText(messageText);
  if (!norm) return false;
  // Rechaza frases negativas, dudas o solicitudes de cambio (excepto cuando confirma explícitamente cancelar/reprogramar)
  if (/\b(no|pero|mejor|espera|todavia no|luego|despues|olvida|olvidalo)\b/.test(norm)) {
    return false;
  }
  const hasCancelOrChangeWord = /\b(cancelar|cancela|cambiar|cambia)\b/.test(norm);
  const confirmsCancelOrChange = /\bconfirmo\b/.test(norm);
  if (hasCancelOrChangeWord && !confirmsCancelOrChange) {
    return false;
  }
  return /^(si|ok|okay|vale|dale|listo|claro|perfecto|de acuerdo|confirmo|confirmar|confirmado|hazlo|agendala|reservamela|aprobado)\b/.test(norm)
    || /\b(si confirmo|confirmo la cita|confirmo el cambio|confirmo la cancelacion|confirmo reservar|confirmo cancelar|confirmo reprogramar)\b/.test(norm);
}

function resolveService(business, query) {
  const q = normalizeText(query);
  if (!q) return { error: 'Debes indicar el nombre o ID del servicio.' };
  const exactId = business.services.find(s => normalizeText(s.id) === q);
  if (exactId) return { service: exactId };
  const matches = business.services.filter(s => normalizeText(s.name).includes(q) || q.includes(normalizeText(s.name)));
  if (matches.length === 1) return { service: matches[0] };
  if (matches.length > 1) {
    return {
      error: `Hay varios servicios que coinciden con "${query}": ${matches.map(m => `${m.name} ($${m.price.toLocaleString('es-CO')}, ${m.duration} min)`).join('; ')}. Pide al usuario precisar cuál desea.`
    };
  }
  return {
    error: `No encontré el servicio "${query}". Servicios disponibles: ${business.services.map(s => s.name).join(', ')}.`
  };
}

function resolveBarber(business, query) {
  const q = normalizeText(query);
  if (!q) return { error: 'Debes indicar el nombre o ID del barbero.' };
  const exactId = business.barbers.find(b => normalizeText(b.id) === q);
  if (exactId) return { barber: exactId };
  const matches = business.barbers.filter(b => normalizeText(b.name).includes(q));
  if (matches.length === 1) return { barber: matches[0] };
  if (matches.length > 1) {
    return { error: `Hay varios especialistas que coinciden con "${query}": ${matches.map(b => b.name).join(', ')}.` };
  }
  return {
    error: `No encontré al especialista "${query}". Especialistas disponibles: ${business.barbers.map(b => b.name).join(', ')}.`
  };
}

/**
 * Recomienda 1 servicio del catálogo que el cliente aún no ha reservado en este local.
 * Criterio: qué otros clientes que reservaron el último servicio del usuario también reservaron cada candidato.
 * Si no hay señal, usa el servicio más reservado (clientes distintos). Nunca devuelve datos de otros clientes.
 */
export function buildServiceRecommendation({ business, userAppointments, history }) {
  const services = business.services || [];
  const userId = userAppointments[0]?.userId || null;
  const triedIds = new Set(userAppointments.map(a => a.serviceId));

  const clientsByService = new Map();
  const servicesByClient = new Map();
  for (const h of history) {
    if (!clientsByService.has(h.serviceId)) clientsByService.set(h.serviceId, new Set());
    clientsByService.get(h.serviceId).add(h.clientId);
    if (!servicesByClient.has(h.clientId)) servicesByClient.set(h.clientId, new Set());
    servicesByClient.get(h.clientId).add(h.serviceId);
  }

  const popularity = s => clientsByService.get(s.id)?.size || 0;
  const candidates = services.filter(s => !triedIds.has(s.id));
  if (!candidates.length) {
    return { recommendation: null, reason: 'ya_reservo_todo_el_catalogo' };
  }

  const toRecommendation = (s, motivo, relacionados) => ({
    servicioId: s.id,
    nombre: s.name,
    precioCOP: s.price,
    duracionMin: s.duration,
    motivo,
    clientesRelacionados: relacionados
  });

  const byPopularity = [...candidates].sort((a, b) => popularity(b) - popularity(a));

  if (!userAppointments.length) {
    return { recommendation: toRecommendation(byPopularity[0], 'popular_en_el_local', popularity(byPopularity[0])), reason: 'sin_historial' };
  }

  const last = [...userAppointments].sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time))[0];
  const peers = new Set([...(clientsByService.get(last.serviceId) || [])].filter(id => id !== userId));

  let best = null;
  for (const s of candidates) {
    let together = 0;
    for (const peerId of peers) {
      if (servicesByClient.get(peerId)?.has(s.id)) together += 1;
    }
    if (!best || together > best.together) best = { service: s, together };
  }

  if (best && best.together > 0) {
    const lastName = services.find(s => s.id === last.serviceId)?.name || last.serviceName;
    return {
      recommendation: toRecommendation(best.service, `clientes que reservaron "${lastName}" también reservaron este servicio`, best.together),
      reason: 'complementario'
    };
  }

  return { recommendation: toRecommendation(byPopularity[0], 'popular_en_el_local', popularity(byPopularity[0])), reason: 'popular' };
}

export function getToolDeclarations({ hasUserId }) {
  const publicTools = [
    {
      name: 'info_negocio',
      description: 'Obtiene información del local actual: nombre, dirección, horarios de atención, barberos/estilistas y lista de servicios con precio en COP y duración en minutos.',
      parametersJsonSchema: {
        type: 'object',
        properties: {},
        required: []
      }
    },
    {
      name: 'consultar_disponibilidad',
      description: 'Consulta los horarios libres reales (formato 24h HH:MM) para un servicio y fecha específicos (YYYY-MM-DD), considerando la duración del servicio y citas existentes.',
      parametersJsonSchema: {
        type: 'object',
        properties: {
          servicio: {
            type: 'string',
            description: 'Nombre o ID del servicio (ej. "Corte Urbano", "Combo Full", "srv-1").'
          },
          fecha: {
            type: 'string',
            description: 'Fecha en formato ISO YYYY-MM-DD.'
          },
          barbero: {
            type: 'string',
            description: 'Nombre o ID opcional del barbero o estilista.'
          }
        },
        required: ['servicio', 'fecha']
      }
    }
  ];

  if (!hasUserId) {
    return publicTools;
  }

  const userTools = [
    {
      name: 'listar_mis_citas',
      description: 'Lista las citas activas del usuario autenticado actual.',
      parametersJsonSchema: {
        type: 'object',
        properties: {},
        required: []
      }
    },
    {
      name: 'crear_cita',
      description: 'Crea una cita nueva para el usuario actual. Solo debe llamarse cuando el usuario ya respondió confirmando explícitamente el resumen (servicio, barbero, fecha, hora y precio).',
      parametersJsonSchema: {
        type: 'object',
        properties: {
          servicio: { type: 'string', description: 'Nombre o ID del servicio.' },
          barbero: { type: 'string', description: 'Nombre o ID del barbero o estilista.' },
          fecha: { type: 'string', description: 'Fecha en formato ISO YYYY-MM-DD.' },
          hora: { type: 'string', description: 'Hora en formato 24h HH:MM (ej. "15:00").' },
          confirmed: {
            type: 'boolean',
            description: 'Debe ser true únicamente si el usuario ya confirmó explícitamente en un mensaje.'
          }
        },
        required: ['servicio', 'barbero', 'fecha', 'hora', 'confirmed']
      }
    },
    {
      name: 'cancelar_cita',
      description: 'Cancela una cita existente del usuario actual. Requiere confirmación explícita previa del usuario.',
      parametersJsonSchema: {
        type: 'object',
        properties: {
          cita_id: { type: 'string', description: 'ID de la cita a cancelar (ej. "apt-119").' },
          confirmed: {
            type: 'boolean',
            description: 'Debe ser true únicamente si el usuario ya confirmó explícitamente cancelar esa cita.'
          }
        },
        required: ['cita_id', 'confirmed']
      }
    },
    {
      name: 'reprogramar_cita',
      description: 'Reprograma una cita existente del usuario actual a una nueva fecha y hora. Requiere confirmación explícita previa del usuario.',
      parametersJsonSchema: {
        type: 'object',
        properties: {
          cita_id: { type: 'string', description: 'ID de la cita a reprogramar.' },
          nueva_fecha: { type: 'string', description: 'Nueva fecha en formato ISO YYYY-MM-DD.' },
          nueva_hora: { type: 'string', description: 'Nueva hora en formato 24h HH:MM.' },
          confirmed: {
            type: 'boolean',
            description: 'Debe ser true únicamente si el usuario ya confirmó explícitamente el nuevo horario.'
          }
        },
        required: ['cita_id', 'nueva_fecha', 'nueva_hora', 'confirmed']
      }
    }
  ];

  userTools.push({
    name: 'historial_y_recomendacion',
    description: 'Solo lectura. Devuelve el historial de servicios reservados por el usuario actual en este local y, si aplica, UN servicio recomendado del catálogo con su precio en COP. Úsala cuando el usuario pida recomendaciones o quiera saber qué ha reservado.',
    parametersJsonSchema: {
      type: 'object',
      properties: {},
      required: []
    }
  });

  return [...publicTools, ...userTools];
}

/**
 * Ejecuta una herramienta aplicando todas las reglas de seguridad obligatorias.
 */
export async function executeToolCall({ name, args = {}, dataProvider, context }) {
  const { userId, businessId, lastUserMessage = '', hasPriorAssistantTurn = false } = context;

  if (AUTH_REQUIRED_TOOLS.has(name) && !userId) {
    return {
      ok: false,
      error: 'No hay usuario identificado (X-User-Id). Sin sesión solo puedes consultar disponibilidad o información del local.'
    };
  }

  if (MUTATING_TOOLS.has(name)) {
    if (args.confirmed !== true || !hasPriorAssistantTurn || !isExplicitUserConfirmation(lastUserMessage)) {
      return {
        ok: false,
        requiresConfirmation: true,
        error: 'Se requiere confirmación explícita del usuario antes de modificar citas. Muestra el resumen completo (servicio, barbero, fecha, hora y precio si aplica) y pide confirmación al usuario.'
      };
    }
  }

  try {
    switch (name) {
      case 'info_negocio': {
        const info = await dataProvider.getBusinessInfo(businessId);
        return { ok: true, business: info };
      }

      case 'consultar_disponibilidad': {
        const biz = await dataProvider.getBusinessInfo(businessId);
        const srvRes = resolveService(biz, args.servicio);
        if (srvRes.error) return { ok: false, error: srvRes.error };

        let barberId;
        if (args.barbero) {
          const brRes = resolveBarber(biz, args.barbero);
          if (brRes.error) return { ok: false, error: brRes.error };
          barberId = brRes.barber.id;
        }

        const availability = await dataProvider.getAvailability({
          businessId,
          serviceId: srvRes.service.id,
          date: args.fecha,
          barberId
        });
        return {
          ok: true,
          availability,
          priceCOP: srvRes.service.price
        };
      }

      case 'listar_mis_citas': {
        const appointments = await dataProvider.listAppointments({ userId });
        return { ok: true, appointments };
      }

      case 'crear_cita': {
        const biz = await dataProvider.getBusinessInfo(businessId);
        const srvRes = resolveService(biz, args.servicio);
        if (srvRes.error) return { ok: false, error: srvRes.error };
        const brRes = resolveBarber(biz, args.barbero);
        if (brRes.error) return { ok: false, error: brRes.error };

        let appointment;
        try {
          appointment = await dataProvider.createAppointment({
            userId,
            businessId,
            serviceId: srvRes.service.id,
            barberId: brRes.barber.id,
            date: args.fecha,
            time: normalizeHour(args.hora)
          });
        } catch (err) {
          if (err.code !== 'SLOT_TAKEN') throw err;
          // Hora ocupada: devolver horarios libres reales para que la IA ofrezca alternativas
          const availability = await dataProvider.getAvailability({
            businessId,
            serviceId: srvRes.service.id,
            date: args.fecha
          });
          const alternativas = availability.barbers
            .map(b => ({ barbero: b.barberName, horarios: b.slots.slice(0, 6) }))
            .filter(a => a.horarios.length > 0);
          return {
            ok: false,
            error: `La cita NO fue creada: ${brRes.barber.name} ya tiene otra cita que se cruza a las ${args.hora}. Dile al cliente que ese horario está ocupado y ofrécele las "alternativas" (otro horario o especialista). No digas que la cita está confirmada hasta que el cliente elija y crear_cita devuelva ok.`,
            alternativas
          };
        }
        return {
          ok: true,
          action: {
            type: 'crear_cita',
            appointmentId: appointment.id,
            summary: `Cita creada: ${appointment.serviceName} con ${appointment.barberName} el ${appointment.date} a las ${appointment.time} ($${appointment.price.toLocaleString('es-CO')} COP).`,
            detalles: {
              businessName: appointment.businessName,
              serviceName: appointment.serviceName,
              duration: appointment.duration,
              price: appointment.price,
              barberName: appointment.barberName,
              date: appointment.date,
              time: appointment.time
            }
          },
          appointment
        };
      }

      case 'cancelar_cita': {
        const cancelled = await dataProvider.cancelAppointment({
          userId,
          appointmentId: args.cita_id
        });
        return {
          ok: true,
          action: {
            type: 'cancelar_cita',
            appointmentId: cancelled.id,
            summary: `Cita ${cancelled.id} (${cancelled.serviceName} del ${cancelled.date} a las ${cancelled.time}) cancelada.`
          },
          appointment: cancelled
        };
      }

      case 'reprogramar_cita': {
        const updated = await dataProvider.rescheduleAppointment({
          userId,
          appointmentId: args.cita_id,
          newDate: args.nueva_fecha,
          newTime: normalizeHour(args.nueva_hora)
        });
        return {
          ok: true,
          action: {
            type: 'reprogramar_cita',
            appointmentId: updated.id,
            summary: `Cita ${updated.id} reprogramada para el ${updated.date} a las ${updated.time}.`
          },
          appointment: updated
        };
      }

      case 'historial_y_recomendacion': {
        const biz = await dataProvider.getBusinessInfo(businessId);
        const all = await dataProvider.listAppointments({ userId });
        const userAppointments = all.filter(a => a.businessId === businessId);
        const history = await dataProvider.getServiceHistory({ businessId });
        const { recommendation, reason } = buildServiceRecommendation({ business: biz, userAppointments, history });

        const countsByName = new Map();
        for (const a of userAppointments) {
          countsByName.set(a.serviceName, (countsByName.get(a.serviceName) || 0) + 1);
        }
        const sortedLast = [...userAppointments].sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time))[0];

        return {
          ok: true,
          historial: {
            citas: userAppointments.length,
            serviciosReservados: Array.from(countsByName.entries()).map(([nombre, veces]) => ({ nombre, veces })),
            citaMasReciente: sortedLast
              ? { servicio: sortedLast.serviceName, fecha: sortedLast.date, hora: sortedLast.time }
              : null
          },
          recomendacion: recommendation,
          motivoRecomendacion: reason
        };
      }

      default:
        return { ok: false, error: `Herramienta desconocida: ${name}` };
    }
  } catch (err) {
    return {
      ok: false,
      statusCode: err.statusCode || 400,
      error: err.message || 'No se pudo ejecutar la acción.'
    };
  }
}
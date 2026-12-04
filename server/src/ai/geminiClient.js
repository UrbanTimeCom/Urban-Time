import { GoogleGenAI } from '@google/genai';
import { GEMINI_API_KEY, GEMINI_MODEL } from '../config.js';
import { createGroqClient } from './groqClient.js';

// Tiempo máximo por llamada. Si Gemini tarda más, se pasa al siguiente respaldo.
const GEMINI_TIMEOUT_MS = 20000;

// Modelo ligero de Gemini: primer respaldo si el principal está saturado o no responde.
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

// Razonamiento bajo: mucho más rápido que el valor por defecto (MEDIUM) y suficiente para chat y herramientas.
const THINKING_LEVEL = process.env.GEMINI_THINKING_LEVEL || 'LOW';

// Tras un fallo de Gemini, no volver a intentarlo durante este tiempo: se usa Groq directo (más rápido).
const GEMINI_COOLDOWN_MS = 60000;

const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);

export function createAiUnavailableError(cause) {
  const err = new Error('El servicio de inteligencia artificial no está disponible en este momento. Intenta de nuevo en unos minutos.');
  err.statusCode = 503;
  err.code = 'AI_UNAVAILABLE';
  err.cause = cause;
  return err;
}

function isRetryable(err) {
  if (RETRYABLE_STATUS.has(err?.status)) return true;
  if (err?.name === 'AbortError' || err?.name === 'TimeoutError') return true;
  return /retryable|aborted|timeout|timed out|gateway|fetch failed|unavailable|high demand|too many requests|rate limit|quota|resource_exhausted|429|503|504/i.test(String(err?.message || ''));
}

export function createGeminiClient({
  apiKey = GEMINI_API_KEY,
  sdkClient = null,
  groqClient = undefined,
  now = () => Date.now()
} = {}) {
  let client = sdkClient;
  let geminiDownUntil = 0;

  // Groq se activa solo si hay GROQ_API_KEY (o si se inyecta un cliente para pruebas)
  const groq = groqClient !== undefined
    ? groqClient
    : (process.env.GROQ_API_KEY ? createGroqClient({ apiKey: process.env.GROQ_API_KEY }) : null);

  function getClient() {
    if (client) return client;
    if (!apiKey) {
      throw createAiUnavailableError(new Error('Falta GEMINI_API_KEY en server/.env'));
    }
    client = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: GEMINI_TIMEOUT_MS,
        // Sin reintentos internos del SDK: los respaldos de abajo son los únicos reintentos.
        retryOptions: { attempts: 1 }
      }
    });
    return client;
  }

  const geminiModels = [...new Set([GEMINI_MODEL, FALLBACK_MODEL])];

  return {
    model: GEMINI_MODEL,
    async generateContent({ contents, systemInstruction, tools }) {
      let lastErr = null;

      // 1) Gemini (salvo que haya fallado hace poco)
      if (now() >= geminiDownUntil) {
        const sdk = getClient();
        const config = { thinkingConfig: { thinkingLevel: THINKING_LEVEL } };
        if (systemInstruction) config.systemInstruction = systemInstruction;
        if (tools && tools.length) config.tools = tools;

        for (const model of geminiModels) {
          try {
            return await sdk.models.generateContent({ model, contents, config });
          } catch (err) {
            lastErr = err;
            console.error(`[Gemini] ${model} falló (status ${err?.status ?? 'sin status'}):`, err?.message || err);
            if (!isRetryable(err)) break;
          }
        }
        geminiDownUntil = now() + GEMINI_COOLDOWN_MS;
      }

      // 2) Groq, si está configurado
      if (groq) {
        try {
          return await groq.generateContent({ contents, systemInstruction, tools });
        } catch (err) {
          lastErr = err;
          console.error('[Groq] falló:', err?.message || err);
        }
      }

      throw createAiUnavailableError(lastErr);
    }
  };
}
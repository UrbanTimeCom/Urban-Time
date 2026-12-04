// Adaptador de Groq (API compatible con OpenAI). Se usa solo como respaldo cuando Gemini falla.
// Devuelve la misma forma que Gemini (text, functionCalls, candidates) para que routes/ai.js no cambie.

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_TIMEOUT_MS = 20000;

export const GROQ_MODEL = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';

function partsText(parts = []) {
  return parts.filter(p => typeof p.text === 'string').map(p => p.text).join('\n');
}

function safeJsonParse(value) {
  if (!value) return {};
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(value);
  } catch (_err) {
    return {};
  }
}

// Gemini: [{ functionDeclarations: [...] }] -> Groq: [{ type: 'function', function: {...} }]
export function toGroqTools(tools = []) {
  return tools
    .flatMap(t => t.functionDeclarations || [])
    .map(d => ({
      type: 'function',
      function: {
        name: d.name,
        description: d.description || '',
        parameters: d.parametersJsonSchema || d.parameters || { type: 'object', properties: {} }
      }
    }));
}

// Gemini: contents con parts (text, functionCall, functionResponse) -> mensajes de Groq
export function toGroqMessages(systemInstruction, contents = []) {
  const messages = [];
  if (systemInstruction) messages.push({ role: 'system', content: systemInstruction });

  let callCounter = 0;
  for (const content of contents) {
    const parts = content.parts || [];
    const calls = parts.filter(p => p.functionCall);
    const responses = parts.filter(p => p.functionResponse);

    if (calls.length) {
      messages.push({
        role: 'assistant',
        content: partsText(parts) || null,
        tool_calls: calls.map(p => {
          callCounter += 1;
          return {
            id: p.functionCall.id || `call_${callCounter}`,
            type: 'function',
            function: {
              name: p.functionCall.name,
              arguments: JSON.stringify(p.functionCall.args || {})
            }
          };
        })
      });
    } else if (responses.length) {
      for (const p of responses) {
        messages.push({
          role: 'tool',
          tool_call_id: p.functionResponse.id || p.functionResponse.name,
          content: JSON.stringify(p.functionResponse.response ?? {})
        });
      }
    } else {
      messages.push({
        role: content.role === 'model' ? 'assistant' : 'user',
        content: partsText(parts)
      });
    }
  }
  return messages;
}

export function createGroqClient({ apiKey = process.env.GROQ_API_KEY || '', fetchImpl = fetch, model = GROQ_MODEL } = {}) {
  return {
    model,
    async generateContent({ contents, systemInstruction, tools }) {
      if (!apiKey) throw new Error('Falta GROQ_API_KEY en server/.env');

      const body = {
        model,
        messages: toGroqMessages(systemInstruction, contents),
        temperature: 0.3,
        max_tokens: 800
      };
      const groqTools = toGroqTools(tools);
      if (groqTools.length) {
        body.tools = groqTools;
        body.tool_choice = 'auto';
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), GROQ_TIMEOUT_MS);
      let res;
      try {
        res = await fetchImpl(GROQ_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify(body),
          signal: controller.signal
        });
      } finally {
        clearTimeout(timer);
      }

      if (!res.ok) {
        const err = new Error(`Groq HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }

      const data = await res.json();
      const msg = data.choices?.[0]?.message || {};
      const text = (msg.content || '').trim();
      const functionCalls = (msg.tool_calls || []).map(tc => ({
        id: tc.id,
        name: tc.function?.name,
        args: safeJsonParse(tc.function?.arguments)
      }));

      const parts = [];
      if (text) parts.push({ text });
      functionCalls.forEach(fc => parts.push({ functionCall: fc }));

      return {
        text,
        functionCalls,
        candidates: [{ content: { role: 'model', parts } }]
      };
    }
  };
}
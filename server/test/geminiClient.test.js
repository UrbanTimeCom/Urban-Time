import test from 'node:test';
import assert from 'node:assert/strict';
import { createGeminiClient, createAiUnavailableError } from '../src/ai/geminiClient.js';

function fakeSdk(behaviors) {
  const calls = [];
  return {
    calls,
    models: {
      async generateContent(params) {
        calls.push(params);
        const behavior = behaviors[params.model];
        if (behavior instanceof Error) throw behavior;
        return behavior ?? { text: `ok de ${params.model}` };
      }
    }
  };
}

const apiErr = (status, message) => Object.assign(new Error(message), { status });

test('si el modelo principal está saturado (503), usa el modelo ligero de respaldo sin esperas', async () => {
  const sdk = fakeSdk({ 'gemini-3.6-flash': apiErr(503, 'high demand') });
  const client = createGeminiClient({ sdkClient: sdk });
  const start = Date.now();
  const res = await client.generateContent({ contents: [{ role: 'user', parts: [{ text: 'hola' }] }] });
  const elapsed = Date.now() - start;

  assert.equal(res.text, 'ok de gemini-3.1-flash-lite');
  assert.equal(sdk.calls.length, 2);
  assert.equal(sdk.calls[0].model, 'gemini-3.6-flash');
  assert.equal(sdk.calls[1].model, 'gemini-3.1-flash-lite');
  assert.ok(elapsed < 200, `no debe haber esperas artificiales (tardó ${elapsed} ms)`);
});

test('cada llamada usa razonamiento bajo (thinkingLevel LOW) para responder más rápido', async () => {
  const sdk = fakeSdk({});
  const client = createGeminiClient({ sdkClient: sdk });
  await client.generateContent({ contents: [{ role: 'user', parts: [{ text: 'hola' }] }] });
  assert.equal(sdk.calls[0].config.thinkingConfig.thinkingLevel, 'LOW');
});

test('un error que no es de saturación (p. ej. clave inválida 400/403) no se reintenta', async () => {
  const sdk = fakeSdk({ 'gemini-3.6-flash': apiErr(403, 'API key not valid') });
  const client = createGeminiClient({ sdkClient: sdk });
  await assert.rejects(
    () => client.generateContent({ contents: [{ role: 'user', parts: [{ text: 'hola' }] }] }),
    err => err.statusCode === 503 && err.code === 'AI_UNAVAILABLE'
  );
  assert.equal(sdk.calls.length, 1);
});

test('si ambos modelos están saturados devuelve el error amable de no disponible', async () => {
  const sdk = fakeSdk({
    'gemini-3.6-flash': apiErr(503, 'high demand'),
    'gemini-3.1-flash-lite': apiErr(503, 'high demand')
  });
  const client = createGeminiClient({ sdkClient: sdk });
  await assert.rejects(
    () => client.generateContent({ contents: [{ role: 'user', parts: [{ text: 'hola' }] }] }),
    err => err.statusCode === 503 && /disponible/.test(err.message)
  );
  assert.equal(sdk.calls.length, 2);
});

test('createAiUnavailableError conserva el código y el mensaje amable', () => {
  const err = createAiUnavailableError(new Error('x'));
  assert.equal(err.statusCode, 503);
  assert.equal(err.code, 'AI_UNAVAILABLE');
});

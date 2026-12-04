import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';
import { MockDataProvider } from '../src/data/MockDataProvider.js';

const fixedNow = () => new Date(2026, 11, 1, 9, 0, 0);

function startTestServer(app) {
  return new Promise(resolve => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ baseUrl: `http://127.0.0.1:${port}`, close: () => new Promise(r => server.close(r)) });
    });
  });
}

test('listBusinesses devuelve los locales con sus servicios y precios', async () => {
  const provider = new MockDataProvider({ nowProvider: fixedNow });
  const list = await provider.listBusinesses();
  assert.equal(list.length, 2);
  assert.ok(list[0].services.every(s => typeof s.price === 'number'));
});

test('POST /api/ai/discover compara locales con el catálogo y no expone datos de clientes', async () => {
  const provider = new MockDataProvider({ nowProvider: fixedNow });
  let captured = null;
  const fakeGemini = {
    model: 'x',
    async generateContent(params) {
      captured = params;
      return { text: 'Urban Fade tiene el Corte Urbano desde $28.000 COP.' };
    }
  };

  const srv = await startTestServer(createApp({ dataProvider: provider, geminiClient: fakeGemini }));
  try {
    const res = await fetch(`${srv.baseUrl}/api/ai/discover`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-User-Id': 'user-1' },
      body: JSON.stringify({ messages: [{ role: 'user', content: '¿Cuál me conviene por precio?' }] })
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.match(data.reply, /28\.000/);
    assert.equal(data.locales, 2);

    // El catálogo llega al modelo con los locales reales
    assert.match(captured.systemInstruction, /Urban Fade Barber Studio/);
    assert.match(captured.systemInstruction, /Aura Beauty/);
    // Nunca datos de clientes ni de citas
    assert.equal(captured.systemInstruction.includes('Mateo Rojas'), false);
    assert.equal(captured.systemInstruction.includes('Sebastián Díaz'), false);
    assert.equal(captured.systemInstruction.includes('user-1'), false);
    assert.equal(captured.systemInstruction.includes('apt-'), false);
    // La instrucción prohíbe inventar calificaciones
    assert.match(captured.systemInstruction, /No hay calificaciones/);
  } finally {
    await srv.close();
  }
});

test('POST /api/ai/discover valida mensajes vacíos', async () => {
  const provider = new MockDataProvider({ nowProvider: fixedNow });
  const srv = await startTestServer(createApp({
    dataProvider: provider,
    geminiClient: { model: 'x', async generateContent() { return { text: 'ok' }; } }
  }));
  try {
    const res = await fetch(`${srv.baseUrl}/api/ai/discover`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [] })
    });
    assert.equal(res.status, 400);
  } finally {
    await srv.close();
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';
import { MockDataProvider } from '../src/data/MockDataProvider.js';
import { createAiUnavailableError } from '../src/ai/geminiClient.js';

function startTestServer(app) {
  return new Promise(resolve => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () => new Promise(r => server.close(r))
      });
    });
  });
}

test('POST /api/ai/chat responde info_negocio y respeta límite máximo de 5 herramientas', async () => {
  const provider = new MockDataProvider({ nowProvider: () => new Date(2026, 11, 1, 9, 0, 0) });
  let turn = 0;

  const fakeGemini = {
    model: 'gemini-3.6-flash',
    async generateContent() {
      turn += 1;
      if (turn === 1) {
        return {
          functionCalls: [{ id: 'c1', name: 'info_negocio', args: {} }],
          candidates: [{ content: { role: 'model', parts: [{ functionCall: { id: 'c1', name: 'info_negocio', args: {} } }] } }]
        };
      }
      return { text: 'El Corte Urbano + Perfilado cuesta $28.000 COP y dura 35 minutos.' };
    }
  };

  const srv = await startTestServer(createApp({ dataProvider: provider, geminiClient: fakeGemini }));
  try {
    const res = await fetch(`${srv.baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        businessId: 'biz-1',
        messages: [{ role: 'user', content: '¿Cuánto cuesta el corte?' }]
      })
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.match(data.reply, /28\.000/);
    assert.equal(data.toolCallsUsed, 1);
  } finally {
    await srv.close();
  }
});

test('POST /api/ai/chat corta al llegar a 5 llamadas a herramientas en un turno', async () => {
  const provider = new MockDataProvider({ nowProvider: () => new Date(2026, 11, 1, 9, 0, 0) });
  let calls = 0;

  const loopingGemini = {
    model: 'gemini-3.6-flash',
    async generateContent({ tools }) {
      calls += 1;
      if (!tools) {
        return { text: 'Aquí tienes la información solicitada.' };
      }
      return {
        functionCalls: [{ id: `c-${calls}`, name: 'info_negocio', args: {} }],
        candidates: [{ content: { role: 'model', parts: [{ functionCall: { id: `c-${calls}`, name: 'info_negocio', args: {} } }] } }]
      };
    }
  };

  const srv = await startTestServer(createApp({ dataProvider: provider, geminiClient: loopingGemini }));
  try {
    const res = await fetch(`${srv.baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        businessId: 'biz-1',
        messages: [{ role: 'user', content: 'Info del local' }]
      })
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.toolCallsUsed, 5);
  } finally {
    await srv.close();
  }
});

test('POST /api/ai/chat devuelve 503 amable cuando Gemini falla o sin cuota', async () => {
  const provider = new MockDataProvider({ nowProvider: () => new Date(2026, 11, 1, 9, 0, 0) });
  const failingGemini = {
    model: 'gemini-3.6-flash',
    async generateContent() {
      throw createAiUnavailableError(new Error('Quota exceeded'));
    }
  };

  const srv = await startTestServer(createApp({ dataProvider: provider, geminiClient: failingGemini }));
  try {
    const res = await fetch(`${srv.baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-User-Id': 'user-1' },
      body: JSON.stringify({
        businessId: 'biz-1',
        messages: [{ role: 'user', content: 'Hola' }]
      })
    });
    assert.equal(res.status, 503);
    const data = await res.json();
    assert.match(data.error, /disponible|minutos/i);
  } finally {
    await srv.close();
  }
});

test('POST /api/ai/insights devuelve métricas exactas y resumen; /api/owner/inactive-clients y recovery-message funcionan', async () => {
  const provider = new MockDataProvider({ nowProvider: () => new Date(2026, 11, 1, 9, 0, 0) });
  const mockGemini = {
    model: 'gemini-3.6-flash',
    async generateContent({ contents }) {
      const prompt = contents[0].parts[0].text;
      if (prompt.includes('totalRevenue')) {
        return { text: '- Ingresos exactos registrados según métricas.\n- Recomendación: reforzar la franja pico.' };
      }
      return { text: 'Hola Santiago, te extrañamos en Urban Fade Barber Studio. ¿Te gustaría agendar pronto tu próximo Combo Full?' };
    }
  };

  const srv = await startTestServer(createApp({ dataProvider: provider, geminiClient: mockGemini }));
  try {
    const insightsRes = await fetch(`${srv.baseUrl}/api/ai/insights`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ businessId: 'biz-1', periodDays: 30 })
    });
    assert.equal(insightsRes.status, 200);
    const insightsData = await insightsRes.json();
    assert.ok(insightsData.metrics.totalAppointments > 0);
    assert.ok(insightsData.summary.includes('Recomendación'));

    const inactiveRes = await fetch(`${srv.baseUrl}/api/owner/inactive-clients?businessId=biz-1&days=30`);
    assert.equal(inactiveRes.status, 200);
    const inactiveData = await inactiveRes.json();
    assert.equal(inactiveData.clients.length, 2);

    const recRes = await fetch(`${srv.baseUrl}/api/ai/recovery-message`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ businessId: 'biz-1', clientId: inactiveData.clients[0].clientId })
    });
    assert.equal(recRes.status, 200);
    const recData = await recRes.json();
    assert.equal(recData.sent, false);
    assert.ok(recData.draft.length > 0);
  } finally {
    await srv.close();
  }
});

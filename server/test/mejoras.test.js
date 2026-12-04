import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';
import { MockDataProvider } from '../src/data/MockDataProvider.js';
import { getToolDeclarations, executeToolCall, buildServiceRecommendation } from '../src/ai/tools.js';

// Fecha fija: 2026-12-01 09:00 local (mismo criterio que los tests existentes)
const fixedNow = () => new Date(2026, 11, 1, 9, 0, 0);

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

// ---------- Métricas nuevas ----------

test('getBusinessMetrics agrega averageTicket por barbero sin romper los campos existentes', async () => {
  const provider = new MockDataProvider({ nowProvider: fixedNow });
  const m = await provider.getBusinessMetrics({ businessId: 'biz-1', periodDays: 30 });
  assert.equal(m.barberPerformance.length, 2);
  for (const b of m.barberPerformance) {
    assert.ok(typeof b.name === 'string');
    assert.ok(typeof b.revenue === 'number');
    const expected = b.appointments ? Math.round(b.revenue / b.appointments) : 0;
    assert.equal(b.averageTicket, expected);
  }
});

test('slowHours devuelve 3 franjas dentro del horario de atención, ordenadas por menor demanda', async () => {
  const provider = new MockDataProvider({ nowProvider: fixedNow });
  const m = await provider.getBusinessMetrics({ businessId: 'biz-1', periodDays: 30 });
  assert.equal(m.slowHours.length, 3);
  for (const h of m.slowHours) {
    const hourNum = Number(h.hour.slice(0, 2));
    assert.ok(hourNum >= 9 && hourNum < 19, `hora fuera de horario: ${h.hour}`);
    assert.match(h.hour, /^\d{2}:00$/);
  }
  const counts = m.slowHours.map(h => h.count);
  assert.deepEqual([...counts].sort((a, b) => a - b), counts);
});

test('cancellationStats cuenta cancelaciones reales del periodo por cliente', async () => {
  const provider = new MockDataProvider({ nowProvider: fixedNow });
  const before = await provider.getBusinessMetrics({ businessId: 'biz-1', periodDays: 30 });
  assert.equal(before.cancellationStats.totalCancelled, 0); // la semilla no tiene cancelaciones inventadas

  // apt-117 es de user-2 en biz-1, dentro de los últimos 30 días
  await provider.cancelAppointment({ userId: 'user-2', appointmentId: 'apt-117' });
  const after = await provider.getBusinessMetrics({ businessId: 'biz-1', periodDays: 30 });
  assert.equal(after.cancellationStats.totalCancelled, 1);
  assert.equal(after.cancellationStats.topCancellers[0].clientId, 'user-2');
  assert.equal(after.cancellationStats.topCancellers[0].cancellations, 1);
});

// ---------- Recomendación complementaria ----------

test('la recomendación nunca sugiere un servicio que el cliente ya reservó y usa el precio del catálogo', async () => {
  const provider = new MockDataProvider({ nowProvider: fixedNow });
  const biz = await provider.getBusinessInfo('biz-1');
  const userApts = (await provider.listAppointments({ userId: 'user-1' })).filter(a => a.businessId === 'biz-1');
  const history = await provider.getServiceHistory({ businessId: 'biz-1' });
  const { recommendation } = buildServiceRecommendation({ business: biz, userAppointments: userApts, history });

  const tried = new Set(userApts.map(a => a.serviceId));
  assert.ok(recommendation, 'debe haber recomendación');
  assert.equal(tried.has(recommendation.servicioId), false);
  const catalogService = biz.services.find(s => s.id === recommendation.servicioId);
  assert.equal(recommendation.precioCOP, catalogService.price);
  assert.equal(recommendation.duracionMin, catalogService.duration);
});

test('cliente sin historial en el local recibe el servicio más reservado como sugerencia popular', async () => {
  const provider = new MockDataProvider({ nowProvider: fixedNow });
  const biz = await provider.getBusinessInfo('biz-1');
  const history = await provider.getServiceHistory({ businessId: 'biz-1' });
  const { recommendation, reason } = buildServiceRecommendation({ business: biz, userAppointments: [], history });
  assert.equal(reason, 'sin_historial');
  assert.ok(biz.services.some(s => s.id === recommendation.servicioId));
  assert.equal(recommendation.motivo, 'popular_en_el_local');
});

test('la herramienta historial_y_recomendacion solo aparece con sesión y no expone datos de otros clientes', async () => {
  const withoutSession = getToolDeclarations({ hasUserId: false }).map(d => d.name);
  assert.equal(withoutSession.includes('historial_y_recomendacion'), false);

  const withSession = getToolDeclarations({ hasUserId: true }).map(d => d.name);
  assert.equal(withSession.includes('historial_y_recomendacion'), true);

  const provider = new MockDataProvider({ nowProvider: fixedNow });
  const res = await executeToolCall({
    name: 'historial_y_recomendacion',
    args: {},
    dataProvider: provider,
    context: { userId: 'user-1', businessId: 'biz-1' }
  });
  assert.equal(res.ok, true);
  const serialized = JSON.stringify(res);
  assert.equal(serialized.includes('Sebastián Díaz'), false);
  assert.equal(serialized.includes('user-2'), false);
});

test('la herramienta rechaza ejecutarse sin userId (sigue la regla de autenticación)', async () => {
  const provider = new MockDataProvider({ nowProvider: fixedNow });
  const res = await executeToolCall({
    name: 'historial_y_recomendacion',
    args: {},
    dataProvider: provider,
    context: { userId: null, businessId: 'biz-1' }
  });
  assert.equal(res.ok, false);
});

// ---------- POST /api/ai/promo-draft ----------

test('POST /api/ai/promo-draft devuelve borrador con horas reales y sin enviar nada', async () => {
  const provider = new MockDataProvider({ nowProvider: fixedNow });
  const prompts = [];
  const fakeGemini = {
    model: 'gemini-3.6-flash',
    async generateContent({ systemInstruction, contents }) {
      prompts.push({ systemInstruction, text: contents[0].parts[0].text });
      return { text: 'Hola, te esperamos en Urban Fade hoy en una franja tranquila. Reserva tu corte en la app y llega cuando te quede bien.' };
    }
  };

  const srv = await startTestServer(createApp({ dataProvider: provider, geminiClient: fakeGemini }));
  try {
    const res = await fetch(`${srv.baseUrl}/api/ai/promo-draft`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ businessId: 'biz-1' })
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.sent, false);
    assert.ok(data.draft.length > 0);
    assert.equal(data.withinLimit, true);
    assert.ok(data.wordCount <= 60);
    assert.equal(data.slowHours.length, 3);

    // Las horas que llegan al modelo son exactamente las horas bajas reales
    const sent = JSON.parse(prompts[0].text);
    assert.deepEqual(sent.horasBajas, data.slowHours);
    assert.match(prompts[0].systemInstruction, /No prometas descuentos/);
  } finally {
    await srv.close();
  }
});

test('POST /api/ai/promo-draft valida businessId y responde 404 para un negocio inexistente', async () => {
  const provider = new MockDataProvider({ nowProvider: fixedNow });
  const fakeGemini = { model: 'x', async generateContent() { return { text: 'ok' }; } };
  const srv = await startTestServer(createApp({ dataProvider: provider, geminiClient: fakeGemini }));
  try {
    const bad = await fetch(`${srv.baseUrl}/api/ai/promo-draft`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    assert.equal(bad.status, 400);

    const missing = await fetch(`${srv.baseUrl}/api/ai/promo-draft`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ businessId: 'biz-999' })
    });
    assert.equal(missing.status, 404);
  } finally {
    await srv.close();
  }
});

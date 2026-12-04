import test from 'node:test';
import assert from 'node:assert/strict';
import { MockDataProvider } from '../src/data/MockDataProvider.js';
import { executeToolCall, getToolDeclarations, isExplicitUserConfirmation } from '../src/ai/tools.js';

function createProvider() {
  return new MockDataProvider({ nowProvider: () => new Date(2026, 11, 1, 9, 0, 0) });
}

test('Sin userId solo se exponen consultar_disponibilidad e info_negocio y se rechazan mutaciones', async () => {
  const decls = getToolDeclarations({ hasUserId: false }).map(d => d.name);
  assert.deepEqual(decls.sort(), ['consultar_disponibilidad', 'info_negocio']);

  const provider = createProvider();
  const res = await executeToolCall({
    name: 'crear_cita',
    args: { servicio: 'srv-1', barbero: 'barber-1', fecha: '2026-12-03', hora: '11:00', confirmed: true },
    dataProvider: provider,
    context: {
      userId: null,
      businessId: 'biz-1',
      lastUserMessage: 'Sí, confirmo',
      hasPriorAssistantTurn: true
    }
  });

  assert.equal(res.ok, false);
  assert.match(res.error, /X-User-Id|Sin sesión/i);
});

test('crear_cita exige confirmación explícita del usuario y confirmed=true', async () => {
  const provider = createProvider();

  // Aunque el modelo mande confirmed:true, si el mensaje del usuario no es confirmación explícita, se bloquea
  const blocked = await executeToolCall({
    name: 'crear_cita',
    args: { servicio: 'Corte Urbano', barbero: 'Carlos', fecha: '2026-12-03', hora: '11:00', confirmed: true },
    dataProvider: provider,
    context: {
      userId: 'user-1',
      businessId: 'biz-1',
      lastUserMessage: 'Quiero un corte mañana a las 11 con Carlos',
      hasPriorAssistantTurn: false
    }
  });

  assert.equal(blocked.ok, false);
  assert.equal(blocked.requiresConfirmation, true);

  // Cuando el usuario confirma tras el resumen, sí crea la cita
  assert.equal(isExplicitUserConfirmation('Sí, confirmo'), true);
  const created = await executeToolCall({
    name: 'crear_cita',
    args: { servicio: 'Corte Urbano', barbero: 'Carlos', fecha: '2026-12-03', hora: '11:00', confirmed: true },
    dataProvider: provider,
    context: {
      userId: 'user-1',
      businessId: 'biz-1',
      lastUserMessage: 'Sí, confirmo',
      hasPriorAssistantTurn: true
    }
  });

  assert.equal(created.ok, true);
  assert.equal(created.appointment.userId, 'user-1');
  assert.equal(created.appointment.date, '2026-12-03');
  assert.equal(created.appointment.time, '11:00');
});

test('Un usuario no puede cancelar la cita de otro aunque el modelo llame cancelar_cita con confirmed=true', async () => {
  const provider = createProvider();
  const res = await executeToolCall({
    name: 'cancelar_cita',
    args: { cita_id: 'apt-119', confirmed: true }, // apt-119 pertenece a user-1
    dataProvider: provider,
    context: {
      userId: 'user-2',
      businessId: 'biz-1',
      lastUserMessage: 'Confirmo cancelar',
      hasPriorAssistantTurn: true
    }
  });

  assert.equal(res.ok, false);
  assert.equal(res.statusCode, 403);
  assert.match(res.error, /otro usuario/i);
});

test('info_negocio y consultar_disponibilidad funcionan con nombres parciales', async () => {
  const provider = createProvider();
  const info = await executeToolCall({
    name: 'info_negocio',
    args: {},
    dataProvider: provider,
    context: { userId: null, businessId: 'biz-1' }
  });
  assert.equal(info.ok, true);
  assert.equal(info.business.name, 'Urban Fade Barber Studio');

  const avail = await executeToolCall({
    name: 'consultar_disponibilidad',
    args: { servicio: 'corte urbano', fecha: '2026-12-02', barbero: 'carlos' },
    dataProvider: provider,
    context: { userId: null, businessId: 'biz-1' }
  });
  assert.equal(avail.ok, true);
  assert.equal(avail.availability.barbers[0].barberId, 'barber-1');
  assert.ok(!avail.availability.barbers[0].slots.includes('10:00'));
});

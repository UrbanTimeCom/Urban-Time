import test from 'node:test';
import assert from 'node:assert/strict';
import { MockDataProvider } from '../src/data/MockDataProvider.js';

function createFixedProvider() {
  // Fecha fija: 2026-12-01 09:00 local
  const fixedNow = () => new Date(2026, 11, 1, 9, 0, 0);
  return new MockDataProvider({ nowProvider: fixedNow });
}

test('MockDataProvider carga 2 negocios, 4 barberos, 6-8 servicios y ~30 citas', async () => {
  const provider = createFixedProvider();
  assert.equal(provider.businesses.length, 2);
  const totalBarbers = provider.businesses.reduce((s, b) => s + b.barbers.length, 0);
  const totalServices = provider.businesses.reduce((s, b) => s + b.services.length, 0);
  assert.equal(totalBarbers, 4);
  assert.ok(totalServices >= 6 && totalServices <= 8);
  assert.ok(provider.appointments.length >= 28 && provider.appointments.length <= 35);
});

test('getAvailability calcula horarios libres de forma determinista según duración', async () => {
  const provider = createFixedProvider();
  // En 2026-12-02 (mañana): barber-1 tiene cita a las 10:00 de 35 min (termina 10:35)
  const avail = await provider.getAvailability({
    businessId: 'biz-1',
    serviceId: 'srv-2', // 60 min
    date: '2026-12-02',
    barberId: 'barber-1'
  });

  const slots = avail.barbers[0].slots;
  // Un servicio de 60 min a las 09:30 choca con la cita de las 10:00; 10:00 y 10:30 también chocan
  assert.ok(!slots.includes('09:30'));
  assert.ok(!slots.includes('10:00'));
  assert.ok(!slots.includes('10:30'));
  // A las 11:00 ya está libre
  assert.ok(slots.includes('11:00'));
});

test('createAppointment devuelve 409 si el horario se cruza con otra cita', async () => {
  const provider = createFixedProvider();
  await assert.rejects(
    () => provider.createAppointment({
      userId: 'user-3',
      businessId: 'biz-1',
      serviceId: 'srv-1',
      barberId: 'barber-1',
      date: '2026-12-02',
      time: '10:00'
    }),
    err => err.statusCode === 409
  );
});

test('cancelAppointment y rescheduleAppointment validan propiedad del userId (403)', async () => {
  const provider = createFixedProvider();
  await assert.rejects(
    () => provider.cancelAppointment({ userId: 'user-2', appointmentId: 'apt-119' }), // pertenece a user-1
    err => err.statusCode === 403
  );
  await assert.rejects(
    () => provider.rescheduleAppointment({
      userId: 'user-2',
      appointmentId: 'apt-119',
      newDate: '2026-12-03',
      newTime: '11:00'
    }),
    err => err.statusCode === 403
  );
});

test('getBusinessMetrics y getInactiveClients devuelven métricas exactas e inactivos', async () => {
  const provider = createFixedProvider();
  const metrics = await provider.getBusinessMetrics({ businessId: 'biz-1', periodDays: 30 });
  assert.ok(metrics.totalAppointments > 0);
  assert.ok(metrics.totalRevenue > 0);
  assert.ok(metrics.topService?.name);
  assert.ok(metrics.peakHour?.hour);
  assert.equal(metrics.barberPerformance.length, 2);

  const inactive30 = await provider.getInactiveClients({ businessId: 'biz-1', days: 30 });
  assert.equal(inactive30.length, 2);
  const inactive60 = await provider.getInactiveClients({ businessId: 'biz-1', days: 60 });
  assert.equal(inactive60.length, 1);
});

import { DataProvider } from './DataProvider.js';

function createHttpError(statusCode, message, code = 'ERROR') {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

function toMinutes(hhmm) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(hhmm || '').trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function minutesToHHMM(totalMinutes) {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function formatDateISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysISO(baseDate, offsetDays) {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + offsetDays);
  return formatDateISO(d);
}

function diffDaysISO(fromISO, toISO) {
  const [fy, fm, fd] = fromISO.split('-').map(Number);
  const [ty, tm, td] = toISO.split('-').map(Number);
  const a = Date.UTC(fy, fm - 1, fd);
  const b = Date.UTC(ty, tm - 1, td);
  return Math.round((b - a) / 86400000);
}

function isValidDateISO(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function buildSeedData(now) {
  const businesses = [
    {
      id: 'biz-1',
      name: 'Urban Fade Barber Studio',
      category: 'barberia',
      address: 'Calle 85 # 14-22, Zona T, Bogotá',
      phone: '+57 310 555 0101',
      openTime: '09:00',
      closeTime: '19:00',
      slotStepMinutes: 30,
      barbers: [
        { id: 'barber-1', name: 'Carlos Mendoza', role: 'Barbero Master · Degradados' },
        { id: 'barber-2', name: 'Andrés Felipe', role: 'Especialista en Barba y Navaja' }
      ],
      services: [
        { id: 'srv-1', name: 'Corte Urbano + Perfilado', duration: 35, price: 28000 },
        { id: 'srv-2', name: 'Combo Full (Corte + Barba + Cejas)', duration: 60, price: 48000 },
        { id: 'srv-3', name: 'Ritual de Barba con Toalla Caliente', duration: 25, price: 22000 },
        { id: 'srv-4', name: 'Diseño de Cejas con Navaja', duration: 15, price: 15000 }
      ]
    },
    {
      id: 'biz-2',
      name: 'Aura Beauty & Nails Lounge',
      category: 'salon',
      address: 'Carrera 11 # 71-40, Chapinero, Bogotá',
      phone: '+57 312 555 0202',
      openTime: '09:00',
      closeTime: '19:00',
      slotStepMinutes: 30,
      barbers: [
        { id: 'barber-3', name: 'Valeria Torres', role: 'Estilista Colorista y Keratina' },
        { id: 'barber-4', name: 'Julián Castro', role: 'Estilista Senior y Barbería' }
      ],
      services: [
        { id: 'srv-5', name: 'Corte Estilizado + Brushing', duration: 45, price: 45000 },
        { id: 'srv-6', name: 'Tratamiento Keratina Orgánica', duration: 90, price: 140000 },
        { id: 'srv-7', name: 'Manicure Semipermanente', duration: 45, price: 42000 },
        { id: 'srv-8', name: 'Laminado y Perfilado de Cejas', duration: 20, price: 20000 }
      ]
    }
  ];

  const clients = [
    { id: 'user-1', name: 'Mateo Rojas', phone: '+57 300 412 8890' },
    { id: 'user-2', name: 'Sebastián Díaz', phone: '+57 301 774 2210' },
    { id: 'user-3', name: 'Camila Herrera', phone: '+57 315 889 3412' },
    { id: 'user-4', name: 'Daniel Vargas', phone: '+57 318 220 9145' },
    { id: 'user-5', name: 'Laura Gómez', phone: '+57 311 603 4478' },
    { id: 'user-inactive-1', name: 'Santiago Pérez', phone: '+57 314 902 1134' },
    { id: 'user-inactive-2', name: 'Valentina Cruz', phone: '+57 320 441 7720' },
    { id: 'user-inactive-3', name: 'Nicolás Mora', phone: '+57 316 519 8832' }
  ];

  // ~30 citas distribuidas en los últimos 30 días + algunas futuras + clientes inactivos (38-72 días)
  const rawSchedule = [
    // biz-1 citas pasadas en los últimos 28 días (20 citas)
    { id: 'apt-101', biz: 'biz-1', srv: 'srv-1', barber: 'barber-1', user: 'user-1', offset: -27, time: '10:00', status: 'completed' },
    { id: 'apt-102', biz: 'biz-1', srv: 'srv-2', barber: 'barber-1', user: 'user-2', offset: -26, time: '16:00', status: 'completed' },
    { id: 'apt-103', biz: 'biz-1', srv: 'srv-1', barber: 'barber-2', user: 'user-4', offset: -24, time: '11:00', status: 'completed' },
    { id: 'apt-104', biz: 'biz-1', srv: 'srv-3', barber: 'barber-2', user: 'user-1', offset: -22, time: '15:00', status: 'completed' },
    { id: 'apt-105', biz: 'biz-1', srv: 'srv-1', barber: 'barber-1', user: 'user-2', offset: -20, time: '16:00', status: 'completed' },
    { id: 'apt-106', biz: 'biz-1', srv: 'srv-4', barber: 'barber-2', user: 'user-4', offset: -19, time: '17:00', status: 'completed' },
    { id: 'apt-107', biz: 'biz-1', srv: 'srv-2', barber: 'barber-1', user: 'user-1', offset: -17, time: '14:00', status: 'completed' },
    { id: 'apt-108', biz: 'biz-1', srv: 'srv-1', barber: 'barber-1', user: 'user-2', offset: -15, time: '16:00', status: 'completed' },
    { id: 'apt-109', biz: 'biz-1', srv: 'srv-3', barber: 'barber-2', user: 'user-4', offset: -13, time: '12:00', status: 'completed' },
    { id: 'apt-110', biz: 'biz-1', srv: 'srv-1', barber: 'barber-1', user: 'user-1', offset: -11, time: '16:00', status: 'completed' },
    { id: 'apt-111', biz: 'biz-1', srv: 'srv-2', barber: 'barber-2', user: 'user-2', offset: -9, time: '10:30', status: 'completed' },
    { id: 'apt-112', biz: 'biz-1', srv: 'srv-1', barber: 'barber-1', user: 'user-4', offset: -6, time: '16:00', status: 'completed' },
    { id: 'apt-113', biz: 'biz-1', srv: 'srv-1', barber: 'barber-1', user: 'user-1', offset: -5, time: '15:00', status: 'completed' },
    { id: 'apt-114', biz: 'biz-1', srv: 'srv-2', barber: 'barber-1', user: 'user-2', offset: -4, time: '17:00', status: 'completed' },
    { id: 'apt-115', biz: 'biz-1', srv: 'srv-3', barber: 'barber-2', user: 'user-4', offset: -3, time: '11:30', status: 'completed' },
    { id: 'apt-116', biz: 'biz-1', srv: 'srv-1', barber: 'barber-1', user: 'user-1', offset: -2, time: '16:00', status: 'completed' },
    { id: 'apt-117', biz: 'biz-1', srv: 'srv-4', barber: 'barber-2', user: 'user-2', offset: -1, time: '13:00', status: 'completed' },
    { id: 'apt-118', biz: 'biz-1', srv: 'srv-1', barber: 'barber-1', user: 'user-4', offset: -1, time: '16:00', status: 'completed' },
    // Citas próximas para biz-1 (mañana y pasado mañana)
    { id: 'apt-119', biz: 'biz-1', srv: 'srv-1', barber: 'barber-1', user: 'user-1', offset: 1, time: '10:00', status: 'confirmed' },
    { id: 'apt-120', biz: 'biz-1', srv: 'srv-2', barber: 'barber-2', user: 'user-2', offset: 1, time: '15:00', status: 'confirmed' },
    // biz-2 citas en los últimos 28 días + próximas (10 citas)
    { id: 'apt-201', biz: 'biz-2', srv: 'srv-5', barber: 'barber-3', user: 'user-3', offset: -25, time: '11:00', status: 'completed' },
    { id: 'apt-202', biz: 'biz-2', srv: 'srv-6', barber: 'barber-3', user: 'user-5', offset: -21, time: '14:00', status: 'completed' },
    { id: 'apt-203', biz: 'biz-2', srv: 'srv-7', barber: 'barber-4', user: 'user-3', offset: -16, time: '16:00', status: 'completed' },
    { id: 'apt-204', biz: 'biz-2', srv: 'srv-5', barber: 'barber-4', user: 'user-5', offset: -12, time: '10:00', status: 'completed' },
    { id: 'apt-205', biz: 'biz-2', srv: 'srv-8', barber: 'barber-3', user: 'user-3', offset: -7, time: '15:30', status: 'completed' },
    { id: 'apt-206', biz: 'biz-2', srv: 'srv-6', barber: 'barber-3', user: 'user-5', offset: -4, time: '14:00', status: 'completed' },
    { id: 'apt-207', biz: 'biz-2', srv: 'srv-5', barber: 'barber-4', user: 'user-3', offset: -2, time: '16:00', status: 'completed' },
    { id: 'apt-208', biz: 'biz-2', srv: 'srv-7', barber: 'barber-4', user: 'user-5', offset: 1, time: '11:00', status: 'confirmed' },
    // Clientes inactivos (> 30 y > 60 días) para recuperación
    { id: 'apt-301', biz: 'biz-1', srv: 'srv-2', barber: 'barber-1', user: 'user-inactive-1', offset: -42, time: '15:00', status: 'completed' },
    { id: 'apt-302', biz: 'biz-1', srv: 'srv-1', barber: 'barber-2', user: 'user-inactive-2', offset: -68, time: '11:00', status: 'completed' },
    { id: 'apt-303', biz: 'biz-2', srv: 'srv-6', barber: 'barber-3', user: 'user-inactive-3', offset: -50, time: '14:00', status: 'completed' }
  ];

  const bizMap = new Map(businesses.map(b => [b.id, b]));
  const clientMap = new Map(clients.map(c => [c.id, c]));

  const appointments = rawSchedule.map(row => {
    const biz = bizMap.get(row.biz);
    const srv = biz.services.find(s => s.id === row.srv);
    const barber = biz.barbers.find(br => br.id === row.barber);
    const client = clientMap.get(row.user);
    return {
      id: row.id,
      userId: client.id,
      clientName: client.name,
      clientPhone: client.phone,
      businessId: biz.id,
      businessName: biz.name,
      serviceId: srv.id,
      serviceName: srv.name,
      duration: srv.duration,
      price: srv.price,
      barberId: barber.id,
      barberName: barber.name,
      date: addDaysISO(now, row.offset),
      time: row.time,
      status: row.status
    };
  });

  return { businesses, clients, appointments };
}

/**
 * Franjas de 1 hora dentro del horario de atención con MENOS citas en el periodo.
 * Incluye horas sin citas (conteo 0), así que no depende solo de las horas ocupadas.
 */
function computeSlowHours(biz, hourCounts) {
  const openHour = Number(String(biz.openTime).slice(0, 2));
  const closeHour = Number(String(biz.closeTime).slice(0, 2));
  const buckets = [];
  for (let h = openHour; h < closeHour; h += 1) {
    const hour = `${String(h).padStart(2, '0')}:00`;
    buckets.push({ hour, count: hourCounts.get(hour) || 0 });
  }
  return buckets
    .sort((a, b) => a.count - b.count || a.hour.localeCompare(b.hour))
    .slice(0, 3);
}

/**
 * Cancelaciones del periodo agrupadas por cliente. Solo cuenta lo que existe en los datos:
 * no hay estado de ausencia (no-show) en el modelo, así que no se inventa.
 */
function computeCancellationStats(appointments, businessId, startISO, endISO) {
  const cancelled = appointments.filter(a =>
    a.businessId === businessId &&
    a.status === 'cancelled' &&
    a.date >= startISO &&
    a.date <= endISO
  );
  const byClient = new Map();
  for (const apt of cancelled) {
    const prev = byClient.get(apt.userId) || { clientId: apt.userId, name: apt.clientName, cancellations: 0 };
    prev.cancellations += 1;
    byClient.set(apt.userId, prev);
  }
  const topCancellers = Array.from(byClient.values())
    .sort((a, b) => b.cancellations - a.cancellations || a.name.localeCompare(b.name))
    .slice(0, 5);
  return { totalCancelled: cancelled.length, topCancellers };
}

export class MockDataProvider extends DataProvider {
  /**
   * @param {{ nowProvider?: () => Date }} [options]
   */
  constructor(options = {}) {
    super();
    this.nowProvider = options.nowProvider || (() => new Date());
    const seed = buildSeedData(this.nowProvider());
    this.businesses = seed.businesses;
    this.clients = seed.clients;
    this.appointments = seed.appointments;
    this.nextSeq = 1000;
  }

  _getBusinessOrThrow(businessId) {
    const biz = this.businesses.find(b => b.id === businessId);
    if (!biz) throw createHttpError(404, 'Negocio no encontrado', 'BUSINESS_NOT_FOUND');
    return biz;
  }

  _hasCollision({ businessId, barberId, date, time, duration, excludeAppointmentId = null }) {
    const startNew = toMinutes(time);
    const endNew = startNew + duration;
    return this.appointments.some(a => {
      if (a.id === excludeAppointmentId) return false;
      if (a.status === 'cancelled') return false;
      if (a.businessId !== businessId || a.barberId !== barberId || a.date !== date) return false;
      const startExisting = toMinutes(a.time);
      const endExisting = startExisting + Number(a.duration || 30);
      return startNew < endExisting && startExisting < endNew;
    });
  }

  async getBusinessInfo(businessId) {
    const biz = this._getBusinessOrThrow(businessId);
    return structuredClone(biz);
  }

  async getAvailability({ businessId, serviceId, date, barberId }) {
    const biz = this._getBusinessOrThrow(businessId);
    const service = biz.services.find(s => s.id === serviceId);
    if (!service) throw createHttpError(404, 'Servicio no encontrado', 'SERVICE_NOT_FOUND');
    if (!isValidDateISO(date)) throw createHttpError(400, 'Fecha inválida (usa YYYY-MM-DD)', 'INVALID_DATE');

    const now = this.nowProvider();
    const todayISO = formatDateISO(now);
    const nowMin = now.getHours() * 60 + now.getMinutes();

    if (date < todayISO) {
      return {
        businessId: biz.id,
        serviceId: service.id,
        serviceName: service.name,
        duration: service.duration,
        date,
        barbers: []
      };
    }

    const targetBarbers = barberId
      ? biz.barbers.filter(b => b.id === barberId)
      : biz.barbers;

    if (barberId && !targetBarbers.length) {
      throw createHttpError(404, 'Barbero no encontrado en este negocio', 'BARBER_NOT_FOUND');
    }

    const openMin = toMinutes(biz.openTime);
    const closeMin = toMinutes(biz.closeTime);
    const step = Number(biz.slotStepMinutes || 30);

    const barbers = targetBarbers.map(barber => {
      const slots = [];
      for (let t = openMin; t + service.duration <= closeMin; t += step) {
        if (date === todayISO && t < nowMin) continue;
        const hhmm = minutesToHHMM(t);
        if (!this._hasCollision({ businessId: biz.id, barberId: barber.id, date, time: hhmm, duration: service.duration })) {
          slots.push(hhmm);
        }
      }
      return {
        barberId: barber.id,
        barberName: barber.name,
        slots
      };
    });

    return {
      businessId: biz.id,
      serviceId: service.id,
      serviceName: service.name,
      duration: service.duration,
      date,
      barbers
    };
  }

  async createAppointment({ userId, businessId, serviceId, barberId, date, time }) {
    if (!userId) throw createHttpError(401, 'Se requiere identificación de usuario', 'UNAUTHORIZED');
    const biz = this._getBusinessOrThrow(businessId);
    const service = biz.services.find(s => s.id === serviceId);
    if (!service) throw createHttpError(404, 'Servicio no encontrado', 'SERVICE_NOT_FOUND');
    const barber = biz.barbers.find(b => b.id === barberId);
    if (!barber) throw createHttpError(404, 'Barbero no encontrado en este negocio', 'BARBER_NOT_FOUND');
    if (!isValidDateISO(date)) throw createHttpError(400, 'Fecha inválida (usa YYYY-MM-DD)', 'INVALID_DATE');

    const startMin = toMinutes(time);
    if (startMin === null) throw createHttpError(400, 'Hora inválida (usa HH:MM en 24h)', 'INVALID_TIME');

    const openMin = toMinutes(biz.openTime);
    const closeMin = toMinutes(biz.closeTime);
    if (startMin < openMin || startMin + service.duration > closeMin) {
      throw createHttpError(400, `Horario fuera de atención (${biz.openTime} a ${biz.closeTime})`, 'OUTSIDE_HOURS');
    }

    const now = this.nowProvider();
    const todayISO = formatDateISO(now);
    const nowMin = now.getHours() * 60 + now.getMinutes();
    if (date < todayISO || (date === todayISO && startMin < nowMin)) {
      throw createHttpError(400, 'No puedes agendar en una fecha u hora que ya pasó', 'PAST_SLOT');
    }

    if (this._hasCollision({ businessId: biz.id, barberId: barber.id, date, time, duration: service.duration })) {
      throw createHttpError(409, 'Ese horario ya está ocupado para el especialista seleccionado', 'SLOT_TAKEN');
    }

    const client = this.clients.find(c => c.id === userId) || { id: userId, name: `Cliente ${userId}`, phone: '' };
    const apt = {
      id: `apt-${++this.nextSeq}`,
      userId,
      clientName: client.name,
      clientPhone: client.phone,
      businessId: biz.id,
      businessName: biz.name,
      serviceId: service.id,
      serviceName: service.name,
      duration: service.duration,
      price: service.price,
      barberId: barber.id,
      barberName: barber.name,
      date,
      time,
      status: 'confirmed'
    };

    this.appointments.push(apt);
    return structuredClone(apt);
  }

  async listAppointments({ userId }) {
    if (!userId) throw createHttpError(401, 'Se requiere identificación de usuario', 'UNAUTHORIZED');
    return this.appointments
      .filter(a => a.userId === userId && a.status !== 'cancelled')
      .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
      .map(a => structuredClone(a));
  }

  async cancelAppointment({ userId, appointmentId }) {
    if (!userId) throw createHttpError(401, 'Se requiere identificación de usuario', 'UNAUTHORIZED');
    const apt = this.appointments.find(a => a.id === appointmentId);
    if (!apt) throw createHttpError(404, 'Cita no encontrada', 'APPOINTMENT_NOT_FOUND');
    if (apt.userId !== userId) {
      throw createHttpError(403, 'No tienes permiso para cancelar una cita que pertenece a otro usuario', 'FORBIDDEN');
    }
    if (apt.status === 'cancelled') {
      throw createHttpError(400, 'La cita ya se encuentra cancelada', 'ALREADY_CANCELLED');
    }
    apt.status = 'cancelled';
    return structuredClone(apt);
  }

  async rescheduleAppointment({ userId, appointmentId, newDate, newTime }) {
    if (!userId) throw createHttpError(401, 'Se requiere identificación de usuario', 'UNAUTHORIZED');
    const apt = this.appointments.find(a => a.id === appointmentId);
    if (!apt) throw createHttpError(404, 'Cita no encontrada', 'APPOINTMENT_NOT_FOUND');
    if (apt.userId !== userId) {
      throw createHttpError(403, 'No tienes permiso para reprogramar una cita de otro usuario', 'FORBIDDEN');
    }
    if (apt.status === 'cancelled') {
      throw createHttpError(400, 'No se puede reprogramar una cita cancelada', 'ALREADY_CANCELLED');
    }
    if (!isValidDateISO(newDate)) throw createHttpError(400, 'Fecha inválida (usa YYYY-MM-DD)', 'INVALID_DATE');
    const startMin = toMinutes(newTime);
    if (startMin === null) throw createHttpError(400, 'Hora inválida (usa HH:MM en 24h)', 'INVALID_TIME');

    const biz = this._getBusinessOrThrow(apt.businessId);
    const openMin = toMinutes(biz.openTime);
    const closeMin = toMinutes(biz.closeTime);
    if (startMin < openMin || startMin + Number(apt.duration || 30) > closeMin) {
      throw createHttpError(400, `Horario fuera de atención (${biz.openTime} a ${biz.closeTime})`, 'OUTSIDE_HOURS');
    }

    const now = this.nowProvider();
    const todayISO = formatDateISO(now);
    const nowMin = now.getHours() * 60 + now.getMinutes();
    if (newDate < todayISO || (newDate === todayISO && startMin < nowMin)) {
      throw createHttpError(400, 'No puedes reprogramar hacia una fecha u hora pasada', 'PAST_SLOT');
    }

    if (this._hasCollision({
      businessId: apt.businessId,
      barberId: apt.barberId,
      date: newDate,
      time: newTime,
      duration: Number(apt.duration || 30),
      excludeAppointmentId: apt.id
    })) {
      throw createHttpError(409, 'El nuevo horario ya está ocupado para ese barbero', 'SLOT_TAKEN');
    }

    apt.date = newDate;
    apt.time = newTime;
    return structuredClone(apt);
  }

  async getBusinessMetrics({ businessId, periodDays }) {
    const biz = this._getBusinessOrThrow(businessId);
    const days = Number(periodDays || 30);
    const now = this.nowProvider();
    const todayISO = formatDateISO(now);
    const startISO = addDaysISO(now, -(days - 1));

    const periodApts = this.appointments.filter(a =>
      a.businessId === biz.id &&
      a.status !== 'cancelled' &&
      a.date >= startISO &&
      a.date <= todayISO
    );

    const totalRevenue = periodApts.reduce((sum, a) => sum + Number(a.price || 0), 0);
    const totalAppointments = periodApts.length;

    const serviceCounts = new Map();
    const hourCounts = new Map();
    const barberStats = new Map(biz.barbers.map(b => [b.id, { barberId: b.id, name: b.name, appointments: 0, revenue: 0 }]));

    for (const apt of periodApts) {
      serviceCounts.set(apt.serviceName, (serviceCounts.get(apt.serviceName) || 0) + 1);
      const hourBucket = `${apt.time.slice(0, 2)}:00`;
      hourCounts.set(hourBucket, (hourCounts.get(hourBucket) || 0) + 1);
      const bStat = barberStats.get(apt.barberId);
      if (bStat) {
        bStat.appointments += 1;
        bStat.revenue += Number(apt.price || 0);
      }
    }

    let topService = null;
    for (const [name, count] of serviceCounts.entries()) {
      if (!topService || count > topService.count) {
        topService = { name, count };
      }
    }

    let peakHour = null;
    for (const [hour, count] of hourCounts.entries()) {
      if (!peakHour || count > peakHour.count) {
        peakHour = { hour, count };
      }
    }

    return {
      businessId: biz.id,
      businessName: biz.name,
      periodDays: days,
      dateRange: { from: startISO, to: todayISO },
      totalRevenue,
      totalAppointments,
      topService,
      peakHour,
      barberPerformance: Array.from(barberStats.values()).map(b => ({
        ...b,
        averageTicket: b.appointments ? Math.round(b.revenue / b.appointments) : 0
      })),
      slowHours: computeSlowHours(biz, hourCounts),
      cancellationStats: computeCancellationStats(this.appointments, biz.id, startISO, todayISO)
    };
  }

  async listBusinesses() {
    return this.businesses.map(b => structuredClone(b));
  }

  async getServiceHistory({ businessId }) {
    this._getBusinessOrThrow(businessId);
    return this.appointments
      .filter(a => a.businessId === businessId && a.status !== 'cancelled')
      .map(a => ({ clientId: a.userId, serviceId: a.serviceId, date: a.date, time: a.time }));
  }

  async getInactiveClients({ businessId, days }) {
    const biz = this._getBusinessOrThrow(businessId);
    const minInactiveDays = Number(days || 30);
    const todayISO = formatDateISO(this.nowProvider());

    const lastByClient = new Map();
    for (const apt of this.appointments) {
      if (apt.businessId !== biz.id || apt.status === 'cancelled') continue;
      const prev = lastByClient.get(apt.userId);
      if (!prev || apt.date > prev.date) {
        lastByClient.set(apt.userId, apt);
      }
    }

    const inactive = [];
    for (const [clientId, lastApt] of lastByClient.entries()) {
      const daysSince = diffDaysISO(lastApt.date, todayISO);
      if (daysSince >= minInactiveDays) {
        inactive.push({
          clientId,
          name: lastApt.clientName,
          phone: lastApt.clientPhone || '',
          lastService: lastApt.serviceName,
          lastAppointmentDate: lastApt.date,
          daysSinceLastVisit: daysSince
        });
      }
    }

    return inactive.sort((a, b) => b.daysSinceLastVisit - a.daysSinceLastVisit);
  }
}
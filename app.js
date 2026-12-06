// ==========================================
// UrbanTime - Lógica Principal (Cliente + Dueño de Negocio)
// ==========================================

let isRegisterMode = false;
let currentRole = 'cliente';
let currentSlideIndex = 0;
let carouselTimer = null;
let toastTimer = null;

let clientMap = null;
let mapMarkers = [];
let userLocationMarker = null;
let clientUserLocation = null;
let selectedShop = null;
let bookingState = {
  serviceId: null,
  staffId: null,
  dateStr: null,
  timeSlot: null
};
let calViewDate = new Date();
let ratingTargetShopId = null;
let selectedStars = 5;
// Convierte texto del usuario en texto seguro antes de pintarlo con innerHTML
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

const DEFAULT_SHOPS = [
  {
    id: 'shop-1',
    code: 'URB-101',
    name: 'Urban Fade Barber Studio',
    category: 'barberia',
    address: 'Calle 85 # 14-22, Zona T',
    lat: 4.6682,
    lng: -74.0538,
    rating: 4.9,
    reviewsCount: 142,
    staff: [
      { id: 'st-1', name: 'Carlos Mendoza', role: 'Barbero Master · Degradados' },
      { id: 'st-2', name: 'Andrés Felipe', role: 'Especialista en Barba y Navaja' },
      { id: 'st-3', name: 'Sebastián Ruiz', role: 'Estilista Capilar y Cejas' }
    ],
    services: [
      { id: 'sv-1', name: 'Corte Urbano + Perfilado', duration: 35, price: 28000 },
      { id: 'sv-2', name: 'Combo Full (Corte + Barba + Cejas)', duration: 50, price: 42000 },
      { id: 'sv-3', name: 'Ritual de Barba con Toalla Caliente', duration: 25, price: 20000 },
      { id: 'sv-4', name: 'Diseño de Cejas con Navaja', duration: 15, price: 12000 }
    ],
    timeSlots: ['09:00 AM', '10:00 AM', '11:00 AM', '02:00 PM', '03:00 PM', '04:30 PM', '06:00 PM']
  },
  {
    id: 'shop-2',
    code: 'URB-205',
    name: 'Aura Beauty & Nails Lounge',
    category: 'salon',
    address: 'Carrera 11 # 71-40, Chapinero',
    lat: 4.6565,
    lng: -74.0592,
    rating: 4.8,
    reviewsCount: 98,
    staff: [
      { id: 'st-4', name: 'Valeria Torres', role: 'Estilista · Uñas Acrílicas y Diseño' },
      { id: 'st-5', name: 'Camila Restrepo', role: 'Estilista Colorista y Cepillado' },
      { id: 'st-8', name: 'Mariana Gómez', role: 'Especialista en Cejas y Pestañas' }
    ],
    services: [
      { id: 'sv-5', name: 'Manicure Semipermanente + Diseño', duration: 45, price: 45000 },
      { id: 'sv-6', name: 'Cepillado + Hidratación Capilar', duration: 50, price: 55000 },
      { id: 'sv-7', name: 'Lifting de Pestañas y Diseño de Cejas', duration: 40, price: 50000 }
    ],
    timeSlots: ['09:30 AM', '11:00 AM', '01:30 PM', '03:30 PM', '05:00 PM']
  },
  {
    id: 'shop-3',
    code: 'URB-309',
    name: 'Blackstone Barber Club',
    category: 'barberia',
    address: 'Av. Pepe Sierra # 19-15, Usaquén',
    lat: 4.6981,
    lng: -74.0451,
    rating: 5.0,
    reviewsCount: 64,
    staff: [
      { id: 'st-6', name: 'Julián Castro', role: 'Barbero Senior' },
      { id: 'st-7', name: 'Kevin Duarte', role: 'Estilista y Cortes Clásicos' }
    ],
    services: [
      { id: 'sv-8', name: 'Corte Clásico Tijera', duration: 40, price: 32000 },
      { id: 'sv-9', name: 'Corte + Barba Express', duration: 45, price: 45000 }
    ],
    timeSlots: ['10:00 AM', '12:00 PM', '02:30 PM', '04:00 PM', '05:30 PM']
  },
  {
    id: 'shop-4',
    code: 'URB-412',
    name: 'Élan Salon & Hair Studio',
    category: 'salon',
    address: 'Calle 93B # 12-18, Parque de la 93',
    lat: 4.6768,
    lng: -74.0485,
    rating: 4.9,
    reviewsCount: 115,
    staff: [
      { id: 'st-9', name: 'Sofía Martínez', role: 'Estilista Master · Balayage y Color' },
      { id: 'st-10', name: 'Laura Castaño', role: 'Especialista en Keratina y Spa Capilar' }
    ],
    services: [
      { id: 'sv-10', name: 'Corte Estilizado + Brushing', duration: 50, price: 60000 },
      { id: 'sv-11', name: 'Tratamiento Keratina Orgánica', duration: 90, price: 140000 },
      { id: 'sv-12', name: 'Diseño de Cejas + Laminado', duration: 35, price: 45000 }
    ],
    timeSlots: ['09:00 AM', '11:30 AM', '02:00 PM', '04:30 PM']
  }
];

function getShopsData() {
  const saved = localStorage.getItem('urbantime_shops_v2');
  if (!saved) {
    localStorage.setItem('urbantime_shops_v2', JSON.stringify(DEFAULT_SHOPS));
    return DEFAULT_SHOPS;
  }
  return JSON.parse(saved);
}

function saveShopsData(shops) {
  localStorage.setItem('urbantime_shops_v2', JSON.stringify(shops));
}

function getAppointmentTiming(apt) {
  const startMin = slotToMinutes(apt.timeSlot);
  const duration = Number(apt.duration || 30);
  return { startMin, endMin: startMin + duration };
}

function isAppointmentActive(apt) {
  return apt && apt.status !== 'Cancelada' && apt.status !== 'Atendido';
}

function getAppointmentsData() {
  const raw = JSON.parse(localStorage.getItem('urbantime_appointments_db') || '[]');
  const now = new Date();
  const todayStr = formatDateISO(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const autoCleanupGraceMin = 15;
  let changed = false;

  const list = raw.filter(apt => {
    if (!apt || !apt.dateStr || !apt.timeSlot) return true;
    // Un cliente que el barbero ya llamó no se cancela ni se limpia por horario
    if (apt.status === 'En atención' && apt.dateStr >= todayStr) return true;
    const { endMin } = getAppointmentTiming(apt);

    // Elimina citas pasadas de días anteriores o ya finalizadas hace más de 15 min
    const isPastDay = apt.dateStr < todayStr;
    const isOldToday = apt.dateStr === todayStr && nowMin >= endMin + autoCleanupGraceMin;
    if (isPastDay || isOldToday) {
      changed = true;
      return false;
    }

    // Si acaba de terminar hoy y nadie la marcó como atendida, pasa a Cancelada brevemente antes de limpiarse
    if (isAppointmentActive(apt) && apt.dateStr === todayStr && nowMin >= endMin) {
      apt.status = 'Cancelada';
      apt.cancelReason = 'No asistió';
      changed = true;
    }
    return true;
  });

  if (changed) saveAppointmentsData(list);
  return list;
}

function saveAppointmentsData(list) {
  localStorage.setItem('urbantime_appointments_db', JSON.stringify(list));
}

const slidesData = [
  {
    tag: "Metrópolis en Tiempo Real",
    title: "Tu tiempo en tus manos para <br /><span class='text-transparent bg-clip-text bg-gradient-to-r from-gray-100 via-gray-300 to-gray-400'>reservar y crecer.</span>",
    desc: "Conecta clientes y locales en tiempo real. Pide turnos en 3 clics, evita esperas y organiza tu día con la máxima eficiencia urbana."
  },
  {
    tag: "Barberías & Negocios Urbanos",
    title: "El estilo urbano que mereces, <br /><span class='text-transparent bg-clip-text bg-gradient-to-r from-gray-100 via-gray-300 to-gray-400'>sin perder un minuto.</span>",
    desc: "Los mejores barberos y locales de tu ciudad listos para recibirte. Tu turno reservado y asegurado al instante desde tu teléfono."
  },
  {
    tag: "Eficiencia y Control Total",
    title: "Potencia tu comercio local <br /><span class='text-transparent bg-clip-text bg-gradient-to-r from-gray-100 via-gray-300 to-gray-400'>a escala metropolitana.</span>",
    desc: "Plataforma robusta con notificaciones automáticas, reportes en vivo y soporte multiplataforma garantizado para iOS y Android."
  }
];

document.addEventListener('DOMContentLoaded', () => {
  if (window.lucide) window.lucide.createIcons();
  startCarousel();
  initThemeToggle();
  checkExistingSession();
  setInterval(() => {
    if (!document.getElementById('client-view-reservar')?.classList.contains('d-none')) {
      renderBookingOptions();
    }
    if (!document.getElementById('cli-col-citas')?.classList.contains('d-none')) {
      renderClientAppointments();
    }
    if (!document.getElementById('owner-view-resumen')?.classList.contains('d-none')) {
      renderOwnerSummary();
    }
    if (!document.getElementById('owner-view-cola')?.classList.contains('d-none')) {
      renderOwnerQueue();
    }
    if (!document.getElementById('owner-view-agenda')?.classList.contains('d-none')) {
      renderOwnerAppointments();
    }
    if (!document.getElementById('owner-view-equipo')?.classList.contains('d-none')) {
      renderOwnerStaff();
    }
  }, 10000);
});

// ------------------------------------------
// MODO CLARO / OSCURO
// ------------------------------------------
function applyThemeUI(theme) {
  const html = document.documentElement;
  const btnDesk = document.getElementById('themeBtn');
  html.setAttribute('data-bs-theme', theme);
  if (btnDesk) {
    btnDesk.innerHTML = theme === 'dark'
      ? '<i class="bi bi-sun-fill" style="font-size: 0.85rem;"></i>'
      : '<i class="bi bi-moon-stars-fill" style="font-size: 0.85rem;"></i>';
  }
}

function initThemeToggle() {
  const savedTheme = localStorage.getItem('urbantime_theme') || 'light';
  applyThemeUI(savedTheme);
  const btnDesk = document.getElementById('themeBtn');
  if (!btnDesk) return;
  btnDesk.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-bs-theme') === 'dark' ? 'light' : 'dark';
    localStorage.setItem('urbantime_theme', next);
    applyThemeUI(next);
  });
}

// ------------------------------------------
// 1. CARRUSEL Y LOGIN
// ------------------------------------------
function startCarousel() {
  stopCarousel();
  carouselTimer = setInterval(() => {
    goToSlide((currentSlideIndex + 1) % slidesData.length);
  }, 4500);
}

function stopCarousel() {
  if (carouselTimer) {
    clearInterval(carouselTimer);
    carouselTimer = null;
  }
}

function goToSlide(index) {
  currentSlideIndex = index;
  document.querySelectorAll('.carousel-slide').forEach((slide, i) => slide.classList.toggle('active', i === index));
  const tagEl = document.getElementById('hero-slide-tag');
  const titleEl = document.getElementById('hero-slide-title');
  const descEl = document.getElementById('hero-slide-desc');
  if (tagEl && titleEl && descEl && slidesData[index]) {
    tagEl.textContent = slidesData[index].tag;
    titleEl.innerHTML = slidesData[index].title;
    descEl.textContent = slidesData[index].desc;
  }
  document.querySelectorAll('#carousel-dots button').forEach((dot, i) => dot.classList.toggle('active-dot', i === index));
  startCarousel();
}

function toggleAuthMode() {
  isRegisterMode = !isRegisterMode;
  const authHeading = document.getElementById('auth-heading');
  const authSubheading = document.getElementById('auth-subheading');
  const submitBtnText = document.getElementById('submit-btn-text');
  const fieldNameGroup = document.getElementById('field-name-group');
  const toggleAuthPrompt = document.getElementById('toggle-auth-prompt');
  const googleBtnText = document.getElementById('google-btn-text');

  if (isRegisterMode) {
    authHeading.textContent = "Crea tu cuenta";
    authSubheading.textContent = "Únete a UrbanTime y pide turnos al instante.";
    submitBtnText.textContent = "Crear mi cuenta";
    googleBtnText.textContent = "Registrarme con Google";
    fieldNameGroup.classList.remove('hidden');
    toggleAuthPrompt.innerHTML = `¿Ya tienes una cuenta? <button type="button" onclick="toggleAuthMode()" class="font-bold text-[#1F2937] hover:underline">Inicia sesión aquí</button>`;
  } else {
    authHeading.textContent = "Hola de nuevo";
    authSubheading.textContent = "Aquí estás de vuelta. Sigue donde lo dejaste.";
    submitBtnText.textContent = "Iniciar Sesión";
    googleBtnText.textContent = "Entrar con Google";
    fieldNameGroup.classList.add('hidden');
    toggleAuthPrompt.innerHTML = `¿No tienes cuenta? <button type="button" onclick="toggleAuthMode()" class="font-bold text-[#1F2937] hover:underline">Regístrate gratis aquí</button>`;
  }
  if (window.lucide) window.lucide.createIcons();
}

function handleEmailAuth(event) {
  event.preventDefault();
  const email = document.getElementById('input-email').value.trim();
  const password = document.getElementById('input-password').value;
  const nameInput = document.getElementById('input-name');
  const name = isRegisterMode && nameInput && nameInput.value.trim() ? nameInput.value.trim() : email.split('@')[0];

  if (!email || !password) {
    showToast("Por favor completa los campos requeridos", "error");
    return;
  }

  if (typeof isSupabaseConfigured === 'function' && isSupabaseConfigured() && typeof authRealEmail === 'function') {
    authRealEmail(email, password, isRegisterMode, currentRole, name);
    return;
  }

  saveSessionAndEnter({
    name: name.charAt(0).toUpperCase() + name.slice(1),
    email: email,
    role: currentRole,
    provider: 'email',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80',
    phone: '',
    notes: ''
  });
}

function handleOAuthLogin(provider) {
  if (typeof isSupabaseConfigured === 'function' && isSupabaseConfigured() && typeof loginRealOAuth === 'function') {
    loginRealOAuth(provider);
    return;
  }
  saveSessionAndEnter({
    name: provider === 'google' ? "Usuario Google" : provider === 'facebook' ? "Usuario Facebook" : "Usuario Apple",
    email: `usuario@${provider}.com`,
    role: currentRole,
    provider: provider,
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80',
    phone: '',
    notes: ''
  });
}

// ------------------------------------------
// 2. ENTRADA Y CAMBIO ENTRE CLIENTE / NEGOCIO
// ------------------------------------------
// Después de iniciar sesión se muestra el selector de modo (usuario / prestador).
// skipHub = true entra directo al último modo usado (ej. al recargar la página).
function saveSessionAndEnter(session, skipHub = false) {
  stopCarousel();
  localStorage.setItem('urbantime_user_session', JSON.stringify(session));
  document.getElementById('auth-main-container').classList.add('hidden');
  if (skipHub && (session.role === 'cliente' || session.role === 'negocio')) {
    const key = `${session.id || session.email}:${session.role}`;
    const dashboardVisible = !document.getElementById('dashboard-screen').classList.contains('hidden');
    if (dashboardVisible && window.__utActiveWorkspaceKey === key) return;
    window.__utActiveWorkspaceKey = key;
    applyMode(session);
  } else {
    window.__utActiveWorkspaceKey = null;
    showModeHub();
  }
}

function showModeHub() {
  const session = JSON.parse(localStorage.getItem('urbantime_user_session') || '{}');
  document.getElementById('dashboard-screen').classList.add('hidden');
  document.getElementById('auth-main-container').classList.add('hidden');
  document.getElementById('mode-user-name').textContent = (session.name || 'bienvenido').split(' ')[0];
  document.getElementById('mode-screen').classList.remove('hidden');
  window.scrollTo(0, 0);
}

function enterMode(mode) {
  const session = JSON.parse(localStorage.getItem('urbantime_user_session') || '{}');
  session.role = mode;
  localStorage.setItem('urbantime_user_session', JSON.stringify(session));
  if (typeof syncProfileReal === 'function') syncProfileReal({ role: mode });
  applyMode(session);
}

function applyMode(session) {
  const isOwner = session.role === 'negocio';
  document.getElementById('mode-screen').classList.add('hidden');
  document.getElementById('dashboard-screen').classList.remove('hidden');
  document.getElementById('topbar-user-name').textContent = session.name;
  document.getElementById('topbar-user-avatar').src = session.avatar;
  document.getElementById('topbar-user-role').textContent = isOwner ? 'Prestador de servicio' : 'Usuario';

  document.getElementById('client-workspace').classList.toggle('d-none', isOwner);
  document.getElementById('owner-workspace').classList.toggle('d-none', !isOwner);

    // Pestañas de escritorio: solo las del modo activo
    const cliTabs = document.getElementById('client-top-tabs');
    const ownTabs = document.getElementById('owner-top-tabs');
    const activeTabs = isOwner ? ownTabs : cliTabs;
    const inactiveTabs = isOwner ? cliTabs : ownTabs;
    activeTabs.classList.add('d-none', 'd-lg-flex');
    inactiveTabs.classList.remove('d-lg-flex');
    inactiveTabs.classList.add('d-none');

  // Pestañas móviles
  const mobCli = document.getElementById('mobile-client-pills');
  const mobOwn = document.getElementById('mobile-owner-pills');
  mobCli.classList.toggle('d-none', isOwner); mobCli.classList.toggle('d-flex', !isOwner);
  mobOwn.classList.toggle('d-none', !isOwner); mobOwn.classList.toggle('d-flex', isOwner);

  if (isOwner) initOwnerDashboard(); else initClientDashboard(session);
}

function goHomeWorkspace() {
  const session = JSON.parse(localStorage.getItem('urbantime_user_session') || '{}');
  if (session.role === 'negocio') switchOwnerView('resumen');
  else switchClientView('explorar');
}

function checkExistingSession() {
  const url = window.location.search + window.location.hash;
  if (/[?#&](code|access_token|error|type=recovery)=/i.test(url)) return;
  const saved = localStorage.getItem('urbantime_user_session');
  if (saved) {
    try {
      const session = JSON.parse(saved);
      if (session && session.email) saveSessionAndEnter(session, true);
    } catch (e) {}
  }
}

function handleLogout() {
  if (typeof logoutReal === 'function') logoutReal();
  window.__utActiveWorkspaceKey = null;
  localStorage.removeItem('urbantime_user_session');
  document.getElementById('dashboard-screen').classList.add('hidden');
  document.getElementById('mode-screen').classList.add('hidden');
  document.getElementById('auth-main-container').classList.remove('hidden');
  startCarousel();
  showToast("Sesión cerrada", "info");
}

// ------------------------------------------
// 3. NAVEGACIÓN INTERNA CLIENTE
// ------------------------------------------
function switchClientView(viewName) {
  // 'citas' y 'perfil' comparten contenedor pero muestran columnas distintas
  const container = (viewName === 'citas' || viewName === 'perfil') ? 'perfil' : viewName;

  ['explorar', 'reservar', 'perfil'].forEach(v => {
    document.getElementById(`client-view-${v}`)?.classList.toggle('d-none', v !== container);
  });
  document.getElementById('cli-col-citas')?.classList.toggle('d-none', viewName !== 'citas');
  document.getElementById('cli-col-perfil')?.classList.toggle('d-none', viewName !== 'perfil');

  // Pestañas de escritorio
  ['explorar', 'reservar', 'citas', 'perfil'].forEach(v => {
    const btn = document.getElementById(`tab-cli-${v}`);
    if (btn) {
      btn.className = (v === viewName)
        ? 'btn btn-sm btn-dark rounded-pill px-3 fw-semibold text-nowrap'
        : 'btn btn-sm btn-link text-decoration-none text-reset rounded-pill px-3 fw-semibold text-nowrap';
    }
  });

  // Pestañas móviles (ahora también marcan la activa)
  document.querySelectorAll('#mobile-client-pills button').forEach(b => {
    b.className = `btn btn-sm rounded-pill px-3 flex-shrink-0 ${b.dataset.view === viewName ? 'btn-dark' : 'btn-outline-secondary'}`;
  });

  if (viewName === 'explorar') {
    filterShops();
    setTimeout(() => {
      if (clientMap) {
        clientMap.invalidateSize();
      }
    }, 150);
  } else if (viewName === 'reservar') {
    renderBookingOptions();
    updateBookingSummary();
  } else if (viewName === 'citas') {
    renderClientAppointments();
  }
}


function initClientDashboard(session) {
  document.getElementById('owner-onboarding')?.classList.add('d-none');
  document.getElementById('edit-client-name').value = session.name;
  document.getElementById('edit-client-email').value = session.email;
  document.getElementById('edit-client-phone').value = session.phone || '';
  document.getElementById('edit-client-notes').value = session.notes || '';

  const pub = getPublicShops();
  if (pub.length) selectShopForBooking(pub[0].id, false);
  renderClientAppointments();
  switchClientView('explorar');
  setTimeout(() => {
    initClientMap();
    requestClientLocation(true);
  }, 200);
}

function getDistanceKm(lat1, lng1, lat2, lng2) {
  const toRad = deg => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistanceLabel(km) {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}

function requestClientLocation(silent = false) {
  const btn = document.getElementById('client-location-btn');
  if (!navigator.geolocation) {
    if (!silent) showToast('Tu navegador no permite geolocalización', 'error');
    return;
  }
  if (btn && !silent) {
    btn.innerHTML = '<i class="bi bi-hourglass-split me-1"></i> Ubicando...';
  }
  navigator.geolocation.getCurrentPosition(
    pos => {
      clientUserLocation = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude
      };
      if (btn) {
        btn.className = 'btn btn-dark btn-sm rounded-pill px-3 fw-semibold';
        btn.innerHTML = '<i class="bi bi-geo-alt-fill me-1"></i> Ubicación activa';
      }
      filterShops();
      if (!silent) showToast('Mostrando locales más cercanos y mejor recomendados', 'success');
    },
    () => {
      if (btn) {
        btn.className = 'btn btn-outline-secondary btn-sm rounded-pill px-3 fw-semibold';
        btn.innerHTML = '<i class="bi bi-crosshair me-1"></i> Usar mi ubicación';
      }
      if (!silent) showToast('Activa el permiso de ubicación en tu navegador para ver los más cercanos', 'info');
    },
    { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
  );
}


function initClientMap() {
  const mapContainer = document.getElementById('client-map');
  if (!mapContainer || typeof L === 'undefined') return;

  if (clientMap) {
    clientMap.invalidateSize();
    return;
  }

  clientMap = L.map('client-map').setView([4.6750, -74.0520], 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap'
  }).addTo(clientMap);

  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => clientMap && clientMap.invalidateSize()).observe(mapContainer);
  }

  updateMapMarkers(getPublicShops());
}

function updateMapMarkers(shops) {
  if (!clientMap) return;
  mapMarkers.forEach(m => clientMap.removeLayer(m));
  mapMarkers = [];
  if (userLocationMarker) {
    clientMap.removeLayer(userLocationMarker);
    userLocationMarker = null;
  }

  const boundsLayers = [];
  if (clientUserLocation) {
    userLocationMarker = L.circleMarker([clientUserLocation.lat, clientUserLocation.lng], {
      radius: 8,
      color: '#FFFFFF',
      weight: 3,
      fillColor: '#2563EB',
      fillOpacity: 1
    }).addTo(clientMap).bindPopup('<strong>Tu ubicación actual</strong>');
    boundsLayers.push(userLocationMarker);
  }

  shops.forEach(shop => {
    const distLine = typeof shop.distanceKm === 'number'
      ? `<div style="font-size: 11px; color: #2563EB; font-weight: 600; margin-bottom: 4px;">A ${formatDistanceLabel(shop.distanceKm)} de ti</div>`
      : '';
    const marker = L.marker([shop.lat, shop.lng]).addTo(clientMap);
    marker.bindPopup(`
      <div style="font-family: 'Plus Jakarta Sans', sans-serif; min-width: 175px;">
        <div style="font-weight: 700; font-size: 13px; color: #111827;">${esc(shop.name)}</div>
        <div style="font-size: 11px; color: #6B7280; margin: 2px 0;">${esc(shop.address)}</div>
        ${distLine}
        <div style="font-size: 11px; font-weight: 600; margin-bottom: 8px; color: #1F2937;">★ ${shop.rating} · Código: ${esc(shop.code)}</div>
        <button onclick="selectShopForBooking('${shop.id}', true)" style="width: 100%; background:#1F2937; color:#fff; border:none; border-radius:20px; padding:6px 12px; font-size:11px; font-weight:600; cursor:pointer;">Reservar cita</button>
      </div>
    `);
    mapMarkers.push(marker);
    boundsLayers.push(marker);
  });

    // Ajusta el zoom para que se vean todos los locales a la vez
    if (boundsLayers.length) {
      clientMap.fitBounds(L.featureGroup(boundsLayers).getBounds().pad(0.2), { maxZoom: 15 });
    }
}

function renderShopsList(shops) {
  const container = document.getElementById('shops-list-container');
  if (!shops.length) {
    container.innerHTML = `<div class="col-12"><div class="ut-card p-5 text-center text-body-secondary small">No encontramos establecimientos que coincidan con tu búsqueda.</div></div>`;
    return;
  }

  container.innerHTML = shops.map((shop, idx) => `
    <div class="col-md-6">
      <div class="ut-card ut-card-hover p-4 h-100 d-flex flex-column justify-content-between">
        <div>
          <div class="d-flex justify-content-between align-items-center gap-2 mb-3">
            <div class="d-flex align-items-center gap-2 min-w-0">
              <span class="ut-shop-icon">
                <i class="bi ${shop.category === 'barberia' ? 'bi-scissors' : 'bi-gem'}"></i>
              </span>
              <span class="ut-tag text-truncate">
                ${shop.category === 'barberia' ? 'Barbería' : 'Salón de Belleza'}
              </span>
            </div>
            <span class="ut-tag flex-shrink-0">
              <i class="bi bi-star-fill text-warning"></i> ${shop.rating} <span class="text-body-secondary fw-normal">(${shop.reviewsCount})</span>
            </span>
          </div>
          <h5 class="fw-bold mb-1" style="font-size: 1.05rem; letter-spacing: -0.01em;">${esc(shop.name)}</h5>
          <p class="text-body-secondary small mb-2"><i class="bi bi-pin-map me-1 opacity-75"></i>${esc(shop.address)}</p>
          ${typeof shop.distanceKm === 'number' ? `
            <div class="d-flex align-items-center gap-1 flex-wrap mb-3">
              <span class="ut-tag"><i class="bi bi-geo-alt-fill"></i>${formatDistanceLabel(shop.distanceKm)}</span>
              ${idx === 0 && clientUserLocation ? `<span class="badge text-bg-dark rounded-pill" style="font-size: 0.68rem;">Top cerca</span>` : ''}
            </div>
          ` : '<div class="mb-3"></div>'}
        </div>

        <div>
          <div class="d-flex justify-content-between align-items-center pt-3 mb-3 border-top small">
            <span class="text-body-secondary">Código de enlace</span>
            <span class="ut-tag fw-bold">${esc(shop.code)}</span>
          </div>
          <div class="d-flex align-items-center gap-2">
            <button onclick="selectShopForBooking('${shop.id}', true)" class="btn btn-ut-dark flex-grow-1 text-nowrap px-2">Reservar cita</button>
            <button onclick="openShopProfile('${shop.id}')" class="btn btn-outline-secondary rounded-pill px-2 fw-semibold flex-shrink-0 text-nowrap" style="font-size:0.85rem;">Ver perfil</button>
            <button onclick="openRatingModal('${shop.id}')" class="btn-ut-icon-circle" title="Calificar local">
              <i class="bi bi-star"></i>
            </button>
          </div>
        </div>
      </div>
    </div>
  `).join('');
}

function getSortedShops(shops) {
  const sortMode = document.getElementById('sort-shops-select')?.value || 'smart';
  const enriched = shops.map(s => ({
    ...s,
    distanceKm: clientUserLocation ? getDistanceKm(clientUserLocation.lat, clientUserLocation.lng, s.lat, s.lng) : null
  }));

  enriched.sort((a, b) => {
    if (sortMode === 'rating' || !clientUserLocation) {
      return (b.rating - a.rating) || (b.reviewsCount - a.reviewsCount);
    }
    if (sortMode === 'distance') {
      return a.distanceKm - b.distanceKm;
    }
    // 'smart': prioriza cercanía y mejor calificación combinadas
    const scoreA = a.distanceKm - (a.rating - 4.0) * 0.8;
    const scoreB = b.distanceKm - (b.rating - 4.0) * 0.8;
    return scoreA - scoreB || (b.rating - a.rating);
  });

  const summaryEl = document.getElementById('client-location-summary');
  if (summaryEl) {
    if (!clientUserLocation) {
      summaryEl.textContent = 'Activa tu ubicación para ver los más cercanos · Ordenados por calificación';
    } else if (sortMode === 'distance') {
      summaryEl.textContent = 'Ubicación activa · Ordenados del más cercano al más lejano';
    } else if (sortMode === 'rating') {
      summaryEl.textContent = 'Ubicación activa · Ordenados por mejor calificación';
    } else {
      summaryEl.textContent = 'Ubicación activa · Más cercanos y mejor recomendados primero';
    }
  }
  return enriched;
}

let filterDebounceTimer = null;
function debouncedFilterShops() {
  clearTimeout(filterDebounceTimer);
  filterDebounceTimer = setTimeout(filterShops, 180);
}

function filterShops() {
  const query = (document.getElementById('search-shop-input')?.value || '').toLowerCase();
  const cat = document.getElementById('filter-category-select')?.value || 'all';
  const filtered = getPublicShops().filter(s => {
    const matchesText = s.name.toLowerCase().includes(query) || s.address.toLowerCase().includes(query) || s.code.toLowerCase().includes(query);
    const matchesCat = cat === 'all' || s.category === cat;
    return matchesText && matchesCat;
  });
  const sorted = getSortedShops(filtered);
  renderShopsList(sorted);
  updateMapMarkers(sorted);
}

function enterShopByCode(inputId) {
  const codeInput = document.getElementById(inputId).value.trim().toUpperCase();
  if (!codeInput) {
    showToast("Ingresa el código del establecimiento", "error");
    return;
  }
  const shop = getPublicShops().find(s => s.code.toUpperCase() === codeInput);
  if (!shop) {
    showToast(`Código ${codeInput} no encontrado`, "error");
    return;
  }
  selectShopForBooking(shop.id, true);
}

// ------------------------------------------
// 4. RESERVA EN 3 PASOS + CALENDARIO
// ------------------------------------------
function selectShopForBooking(shopId, switchView = true) {
  const shop = getShopsData().find(s => s.id === shopId);
  if (!shop) return;

  selectedShop = shop;
  bookingState = {
    serviceId: shop.services[0]?.id || null,
    staffId: shop.staff[0]?.id || null,
    dateStr: formatDateISO(new Date()),
    timeSlot: shop.timeSlots[0] || null
  };

  document.getElementById('selected-shop-category-badge').textContent = shop.category === 'barberia' ? 'Barbería' : 'Salón de Belleza';
  document.getElementById('selected-shop-name').textContent = shop.name;
  document.getElementById('selected-shop-address').textContent = `${shop.address} · Código: ${shop.code}`;
  document.getElementById('selected-shop-rating').innerHTML = `<i class="bi bi-star-fill text-warning me-1"></i>${shop.rating} (${shop.reviewsCount})`;

  renderBookingOptions();
  renderCalendar();
  updateBookingSummary();

  if (switchView) {
    switchClientView('reservar');
  }
}

function renderBookingOptions() {
  if (!selectedShop) return;
  selectedShop = getShopsData().find(s => s.id === selectedShop.id) || selectedShop;

  document.getElementById('booking-services-list').innerHTML = selectedShop.services.map(sv => `
    <div class="col-md-6">
      <div onclick="selectBookingService('${sv.id}')" class="ut-select-box h-100 d-flex flex-column justify-content-between ${bookingState.serviceId === sv.id ? 'active' : ''}">
        <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
          <span class="fw-bold small">${esc(sv.name)}</span>
          <span class="ut-tag flex-shrink-0">$${Number(sv.price).toLocaleString()}</span>
        </div>
        <small class="text-body-secondary">Duración: ${sv.duration} min</small>
      </div>
    </div>
  `).join('');

  document.getElementById('booking-staff-list').innerHTML = selectedShop.staff.map(st => {
    const stMeta = getStaffLiveState(selectedShop, st);
    return `
    <div class="col-md-6">
      <div onclick="selectBookingStaff('${st.id}')" class="ut-select-box h-100 d-flex align-items-center gap-3 ${bookingState.staffId === st.id ? 'active' : ''}">
        <div class="rounded-circle bg-dark text-white d-flex align-items-center justify-content-center fw-bold flex-shrink-0" style="width: 38px; height: 38px; font-size: 0.85rem;">
          ${esc(st.name.charAt(0))}
        </div>
        <div class="min-w-0 flex-grow-1">
          <div class="d-flex align-items-center justify-content-between gap-1 mb-1">
            <span class="fw-bold small text-truncate">${esc(st.name)}</span>
            <span class="badge ${stMeta.badgeClass} rounded-pill flex-shrink-0" style="font-size: 0.65rem;">${stMeta.label}</span>
          </div>
          <small class="text-body-secondary d-block">${esc(st.role)}</small>
          ${stMeta.inService ? `<small class="text-warning-emphasis d-block mt-1 fw-medium" style="font-size: 0.72rem;">En corte (${esc(stMeta.serviceName)}) · ${formatRemainingMinutes(stMeta.remainingMin)} (libre ${stMeta.freeAtLabel})</small>` : ''}
        </div>
      </div>
    </div>
  `;
  }).join('');

  const activeService = selectedShop.services.find(s => s.id === bookingState.serviceId);
  const serviceDuration = Number(activeService?.duration || 30);

  const isSlotBlocked = slot =>
    isPastTimeToday(bookingState.dateStr, slot) ||
    hasAppointmentCollision(selectedShop.id, bookingState.staffId, bookingState.dateStr, slot, serviceDuration);

  if (!bookingState.timeSlot || isSlotBlocked(bookingState.timeSlot)) {
    const firstAvailable = selectedShop.timeSlots.find(s => !isSlotBlocked(s));
    bookingState.timeSlot = firstAvailable || null;
  }

  document.getElementById('booking-timeslots-list').innerHTML = selectedShop.timeSlots.map(slot => {
    const isTaken = isSlotBlocked(slot);
    if (isTaken) {
      return `<button disabled class="btn btn-sm btn-outline-secondary rounded-pill opacity-50 text-decoration-line-through">${slot}</button>`;
    }
    const activeClass = bookingState.timeSlot === slot ? 'btn-dark' : 'btn-outline-secondary';
    return `<button onclick="selectBookingTime('${slot}')" class="btn btn-sm ${activeClass} rounded-pill px-3 fw-semibold">${slot}</button>`;
  }).join('');

  const selectedStaff = selectedShop.staff.find(s => s.id === bookingState.staffId);
  renderStaffStatusNotice(selectedShop, selectedStaff);
  updateBookingConfirmButton();

  const customTimeInput = document.getElementById('booking-custom-time');
  if (customTimeInput) {
    customTimeInput.value = bookingState.timeSlot ? slotTo24h(bookingState.timeSlot) : '';
    const bounds = getShopWorkBounds(selectedShop);
    if (bounds) {
      const openH = String(Math.floor(bounds.openMin / 60)).padStart(2, '0');
      const openM = String(bounds.openMin % 60).padStart(2, '0');
      const closeH = String(Math.floor(bounds.closeMin / 60)).padStart(2, '0');
      const closeM = String(bounds.closeMin % 60).padStart(2, '0');
      customTimeInput.min = `${openH}:${openM}`;
      customTimeInput.max = `${closeH}:${closeM}`;
    }
  }
  const bounds = getShopWorkBounds(selectedShop);
  const hintEl = document.getElementById('booking-hours-hint');
  if (hintEl) {
    hintEl.textContent = bounds ? `Atención: ${bounds.openLabel} - ${bounds.closeLabel}` : '';
  }
}

function formatMinutesToSlot(totalMinutes) {
  const h24 = Math.floor(totalMinutes / 60) % 24;
  const min = totalMinutes % 60;
  return format24hToSlot(`${String(h24).padStart(2, '0')}:${String(min).padStart(2, '0')}`);
}

function formatRemainingMinutes(min) {
  return min === 1 ? 'falta 1 min' : `faltan ${min} min`;
}

function getStaffStatusMeta(status) {
  if (status === 'ocupado') return { code: 'ocupado', label: 'Ocupado', badgeClass: 'text-bg-warning' };
  if (status === 'ausente') return { code: 'ausente', label: 'No está en el local', badgeClass: 'text-bg-secondary' };
  return { code: 'disponible', label: 'Disponible', badgeClass: 'text-bg-success' };
}

function getStaffLiveState(shop, staff) {
  if (!staff) return getStaffStatusMeta('disponible');
  if (staff.status === 'ausente') return getStaffStatusMeta('ausente');

  if (shop) {
    const now = new Date();
    const todayStr = formatDateISO(now);
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const activeApt = getAppointmentsData().find(a => {
      if (!isAppointmentActive(a) || a.shopId !== shop.id || a.staffId !== staff.id || a.dateStr !== todayStr) return false;
      if (a.status === 'En atención') return true;
      const startMin = slotToMinutes(a.timeSlot);
      const endMin = startMin + Number(a.duration || 30);
      return nowMin >= startMin && nowMin < endMin;
    });
    if (activeApt) {
      const dur = Number(activeApt.duration || 30);
      const startMin = activeApt.status === 'En atención' && activeApt.calledAt
        ? Math.floor((new Date(activeApt.calledAt).getHours() * 60) + new Date(activeApt.calledAt).getMinutes())
        : slotToMinutes(activeApt.timeSlot);
      const endMin = startMin + dur;
      const remainingMin = Math.max(1, endMin - nowMin);
      return {
        code: 'ocupado',
        inService: true,
        remainingMin,
        freeAtLabel: formatMinutesToSlot(endMin),
        serviceName: activeApt.serviceName,
        duration: dur,
        label: `Ocupado · ${formatRemainingMinutes(remainingMin)}`,
        badgeClass: 'text-bg-warning'
      };
    }
  }

  return getStaffStatusMeta(staff.status);
}

function getShopWorkBounds(shop) {
  if (!shop) return null;
  if (shop.workHours?.open && shop.workHours?.close) {
    const [oh, om] = shop.workHours.open.split(':').map(Number);
    const [ch, cm] = shop.workHours.close.split(':').map(Number);
    return {
      openMin: oh * 60 + om,
      closeMin: ch * 60 + cm,
      openLabel: format24hToSlot(shop.workHours.open),
      closeLabel: format24hToSlot(shop.workHours.close)
    };
  }
  if (shop.timeSlots?.length) {
    const sorted = shop.timeSlots.slice().sort((a, b) => slotToMinutes(a) - slotToMinutes(b));
    return {
      openMin: slotToMinutes(sorted[0]),
      closeMin: slotToMinutes(sorted[sorted.length - 1]),
      openLabel: sorted[0],
      closeLabel: sorted[sorted.length - 1]
    };
  }
  return null;
}

function isOutsideWorkHours(shop, slot) {
  const bounds = getShopWorkBounds(shop);
  if (!bounds || !slot) return false;
  const mins = slotToMinutes(slot);
  return mins < bounds.openMin || mins > bounds.closeMin;
}

function setBookingTimeWarning(message) {
  const box = document.getElementById('booking-time-warning');
  if (!box) return;
  if (!message) {
    box.classList.add('d-none');
    box.textContent = '';
    return;
  }
  box.textContent = message;
  box.classList.remove('d-none');
}

function renderStaffStatusNotice(shop, staff) {
  const box = document.getElementById('booking-staff-notice');
  if (!box) return;
  const live = getStaffLiveState(shop, staff);
  if (!staff || live.code === 'disponible') {
    box.className = 'alert py-2 px-3 rounded-4 small d-none mt-3 mb-0';
    box.textContent = '';
    return;
  }
  if (live.inService) {
    box.className = 'alert alert-warning py-2 px-3 rounded-4 small mt-3 mb-0';
    box.textContent = `${staff.name} está ocupado en un corte (${live.serviceName} · ${live.duration} min). Le ${formatRemainingMinutes(live.remainingMin)} para terminar (libre aprox. ${live.freeAtLabel}); puedes agendar desde esa hora o con otro especialista.`;
    return;
  }
  if (live.code === 'ocupado') {
    box.className = 'alert alert-warning py-2 px-3 rounded-4 small mt-3 mb-0';
    box.textContent = `${staff.name} está ocupado en este momento. Puedes pedir tu cita para más tarde o para otro día.`;
    return;
  }
  box.className = 'alert alert-secondary py-2 px-3 rounded-4 small mt-3 mb-0';
  box.textContent = `${staff.name} no está en el local ahorita. Elige otro especialista disponible o reserva para otro día.`;
}

function getBookingBlockReason() {
  if (!selectedShop || !bookingState.serviceId || !bookingState.staffId || !bookingState.dateStr || !bookingState.timeSlot) {
    return 'Completa todos los pasos de tu reserva';
  }
  if (isOutsideWorkHours(selectedShop, bookingState.timeSlot)) {
    return 'A esa hora el local está cerrado';
  }
  if (isPastTimeToday(bookingState.dateStr, bookingState.timeSlot)) {
    return 'Esa hora ya pasó hoy';
  }
  const sv = selectedShop.services.find(s => s.id === bookingState.serviceId);
  const st = selectedShop.staff.find(s => s.id === bookingState.staffId);
  const live = getStaffLiveState(selectedShop, st);
  if (hasAppointmentCollision(selectedShop.id, bookingState.staffId, bookingState.dateStr, bookingState.timeSlot, sv?.duration || 30)) {
    return live.inService ? `En medio de un corte (libre en ${live.remainingMin} min)` : 'Ese horario se cruza con otra cita';
  }
  const now = new Date();
  const todayStr = formatDateISO(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();

  if (live.code === 'ausente' && bookingState.dateStr === todayStr) {
    return `${st.name} no está en el local hoy`;
  }
  if (live.code === 'ocupado' && !live.inService && bookingState.dateStr === todayStr && slotToMinutes(bookingState.timeSlot) <= nowMin + 30) {
    return `${st.name} está ocupado ahorita (elige más tarde)`;
  }
  return null;
}

function updateBookingConfirmButton() {
  const btn = document.getElementById('confirm-booking-btn');
  if (!btn) return;
  const reason = getBookingBlockReason();
  btn.disabled = Boolean(reason);
  btn.classList.toggle('opacity-50', Boolean(reason));
  btn.innerHTML = reason
    ? `${esc(reason)}`
    : 'Confirmar reserva <i class="bi bi-check2-circle ms-1"></i>';
}

function isPastTimeToday(dateStr, timeSlot) {
  if (!dateStr || !timeSlot) return false;
  const now = new Date();
  if (dateStr !== formatDateISO(now)) return false;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return slotToMinutes(timeSlot) < nowMin;
}

function hasAppointmentCollision(shopId, staffId, dateStr, timeSlot, durationMinutes = 30) {
  const startNew = slotToMinutes(timeSlot);
  const endNew = startNew + Number(durationMinutes || 30);
  return getAppointmentsData().some(a => {
    if (!isAppointmentActive(a) || a.shopId !== shopId || a.staffId !== staffId || a.dateStr !== dateStr) return false;
    const startExisting = slotToMinutes(a.timeSlot);
    const endExisting = startExisting + Number(a.duration || 30);
    return startNew < endExisting && startExisting < endNew;
  });
}

function format24hToSlot(hhmm) {
  const [hStr, mStr] = (hhmm || '').split(':');
  if (!hStr || !mStr) return '';
  let h = Number(hStr);
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${mStr} ${ampm}`;
}

function slotTo24h(slot) {
  const m = /(\d{1,2}):(\d{2})\s*(AM|PM)/i.exec(slot || '');
  if (!m) return '';
  let h = Number(m[1]) % 12;
  if (m[3].toUpperCase() === 'PM') h += 12;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

function selectCustomBookingTime(hhmm) {
  if (!hhmm || !selectedShop) return;
  const formatted = format24hToSlot(hhmm);
  if (!formatted) return;

  if (isOutsideWorkHours(selectedShop, formatted)) {
    const bounds = getShopWorkBounds(selectedShop);
    const msg = `A esa hora (${formatted}) el local está cerrado y no trabajan. Horario de atención: ${bounds.openLabel} a ${bounds.closeLabel}.`;
    setBookingTimeWarning(msg);
    showToast('A esa hora el local está cerrado', 'error');
    const customTimeInput = document.getElementById('booking-custom-time');
    if (customTimeInput) customTimeInput.value = bookingState.timeSlot ? slotTo24h(bookingState.timeSlot) : '';
    return;
  }

  if (isPastTimeToday(bookingState.dateStr, formatted)) {
    setBookingTimeWarning('Esa hora ya pasó hoy. Elige una hora más adelante.');
    showToast('Esa hora ya pasó hoy', 'error');
    const customTimeInput = document.getElementById('booking-custom-time');
    if (customTimeInput) customTimeInput.value = bookingState.timeSlot ? slotTo24h(bookingState.timeSlot) : '';
    return;
  }

  const sv = selectedShop.services.find(s => s.id === bookingState.serviceId);
  const st = selectedShop.staff.find(s => s.id === bookingState.staffId);
  const live = getStaffLiveState(selectedShop, st);
  const isTaken = hasAppointmentCollision(selectedShop.id, bookingState.staffId, bookingState.dateStr, formatted, sv?.duration || 30);
  if (isTaken) {
    const msg = live.inService
      ? `${st.name} está en medio de un corte (${live.serviceName} · termina en ${live.remainingMin} min, a las ${live.freeAtLabel}). Esa hora está bloqueada.`
      : 'Esa fecha y hora se cruza con otro turno ya reservado para este especialista.';
    setBookingTimeWarning(msg);
    showToast(live.inService ? 'Está en medio de un corte a esa hora' : 'Esa hora se cruza con otra cita reservada', 'error');
    const customTimeInput = document.getElementById('booking-custom-time');
    if (customTimeInput) customTimeInput.value = bookingState.timeSlot ? slotTo24h(bookingState.timeSlot) : '';
    return;
  }
  setBookingTimeWarning('');
  bookingState.timeSlot = formatted;
  renderBookingOptions();
  updateBookingSummary();
  updateBookingConfirmButton();
}

function selectBookingService(id) { bookingState.serviceId = id; renderBookingOptions(); updateBookingSummary(); }
function selectBookingStaff(id) {
  bookingState.staffId = id;
  const st = selectedShop?.staff.find(s => s.id === id);
  if (st?.status === 'ausente') {
    showToast(`${st.name} no está en el local ahorita`, 'info');
  }
  renderBookingOptions();
  updateBookingSummary();
}
function selectBookingTime(slot) {
  setBookingTimeWarning('');
  bookingState.timeSlot = slot;
  renderBookingOptions();
  updateBookingSummary();
}

function renderCalendar() {
  const year = calViewDate.getFullYear();
  const month = calViewDate.getMonth();
  const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  document.getElementById('calendar-month-label').textContent = `${monthNames[month]} ${year}`;

  const firstDay = new Date(year, month, 1).getDay();
  const startOffset = firstDay === 0 ? 6 : firstDay - 1;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayStr = formatDateISO(new Date());

  let html = '';
  for (let i = 0; i < startOffset; i++) html += `<div></div>`;
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = formatDateISO(new Date(year, month, d));
    const isPast = iso < todayStr;
    const isSelected = iso === bookingState.dateStr;
    html += `<div onclick="${isPast ? '' : `selectCalendarDay('${iso}')`}" class="cal-day ${isPast ? 'cal-disabled' : ''} ${isSelected ? 'cal-selected' : ''}">${d}</div>`;
  }
  document.getElementById('calendar-days-grid').innerHTML = html;
}

function changeCalendarMonth(delta) { calViewDate.setMonth(calViewDate.getMonth() + delta); renderCalendar(); }
function selectCalendarDay(iso) { bookingState.dateStr = iso; renderCalendar(); renderBookingOptions(); updateBookingSummary(); }
function formatDateISO(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function updateBookingSummary() {
  if (!selectedShop) return;
  const sv = selectedShop.services.find(s => s.id === bookingState.serviceId);
  const st = selectedShop.staff.find(s => s.id === bookingState.staffId);
  document.getElementById('summary-shop').textContent = selectedShop.name;
  document.getElementById('summary-service').textContent = sv ? `${sv.name} ($${Number(sv.price).toLocaleString()})` : '—';
  document.getElementById('summary-staff').textContent = st ? st.name : '—';
  const hasValidTime = bookingState.dateStr && bookingState.timeSlot && !isOutsideWorkHours(selectedShop, bookingState.timeSlot);
  document.getElementById('summary-datetime').textContent = hasValidTime ? `${bookingState.dateStr} · ${bookingState.timeSlot}` : '—';
  updateBookingConfirmButton();
}

function confirmBooking() {
  const blockReason = getBookingBlockReason();
  if (blockReason) {
    showToast(blockReason, "error");
    return;
  }
  const session = JSON.parse(localStorage.getItem('urbantime_user_session') || '{}');
  const sv = selectedShop.services.find(s => s.id === bookingState.serviceId);
  const st = selectedShop.staff.find(s => s.id === bookingState.staffId);

  const allApts = getAppointmentsData();
  allApts.unshift({
    id: 'apt-' + Date.now(),
    shopId: selectedShop.id,
    shopName: selectedShop.name,
    clientName: session.name || 'Cliente',
    clientEmail: session.email || '',
    serviceName: sv.name,
    duration: sv.duration,
    price: sv.price,
    staffId: st.id,
    staffName: st.name,
    dateStr: bookingState.dateStr,
    timeSlot: bookingState.timeSlot,
    status: 'Confirmada'
  });
  saveAppointmentsData(allApts);

  showToast("Cita confirmada con éxito", "success");
  switchClientView('citas');
}

// ------------------------------------------
// 5. PERFIL CLIENTE Y CALIFICACIONES
// ------------------------------------------
function saveClientProfile(event) {
  event.preventDefault();
  const session = JSON.parse(localStorage.getItem('urbantime_user_session') || '{}');
  session.name = document.getElementById('edit-client-name').value.trim();
  session.phone = document.getElementById('edit-client-phone').value.trim();
  session.notes = document.getElementById('edit-client-notes').value.trim();
  localStorage.setItem('urbantime_user_session', JSON.stringify(session));
  if (typeof syncProfileReal === 'function') {
    syncProfileReal({ name: session.name, phone: session.phone, notes: session.notes });
  }

  document.getElementById('topbar-user-name').textContent = session.name;
  showToast("Perfil actualizado correctamente", "success");
}

function renderClientAppointments() {
  const session = JSON.parse(localStorage.getItem('urbantime_user_session') || '{}');
  const myApts = getAppointmentsData().filter(a => a.clientEmail === session.email);
  const tbody = document.getElementById('client-appointments-table');

  if (!myApts.length) {
    tbody.innerHTML = `<tr><td colspan="4" class="text-center text-body-secondary py-4">Aún no tienes citas reservadas.</td></tr>`;
    return;
  }

  tbody.innerHTML = myApts.map(apt => {
    const isCancelled = apt.status === 'Cancelada';
    return `
    <tr>
      <td>
        <div class="fw-bold">${esc(apt.shopName)}</div>
        <small class="text-body-secondary">${esc(apt.serviceName)}</small>
      </td>
      <td>${esc(apt.staffName)}</td>
      <td>
        <span class="ut-tag">${apt.dateStr} · ${apt.timeSlot}</span>
        ${isCancelled ? `<span class="badge text-bg-danger rounded-pill ms-1" style="font-size: 0.68rem;">Cancelada</span>` : ''}
        ${apt.status === 'En atención' ? `<span class="badge text-bg-success rounded-pill ms-1" style="font-size: 0.68rem;">¡Es tu turno! Pasa a la silla</span>` : ''}
      </td>
      <td class="text-end">
        <button onclick="openRatingModal('${apt.shopId}')" class="btn btn-outline-secondary btn-sm rounded-pill px-3 me-1">Calificar</button>
        <button onclick="cancelClientAppointment('${apt.id}')" class="btn btn-outline-danger btn-sm rounded-pill px-3">${isCancelled ? 'Quitar' : 'Cancelar'}</button>
      </td>
    </tr>
  `;
  }).join('');
}

function cancelClientAppointment(aptId) {
  saveAppointmentsData(getAppointmentsData().filter(a => a.id !== aptId));
  renderClientAppointments();
  renderBookingOptions();
  showToast("Cita cancelada", "info");
}

function openRatingModal(shopId) {
  const shop = getShopsData().find(s => s.id === shopId);
  if (!shop) return;
  ratingTargetShopId = shopId;
  selectedStars = 5;
  document.getElementById('rating-shop-title').textContent = shop.name;
  document.getElementById('rating-comment-input').value = '';
  new bootstrap.Modal(document.getElementById('ratingModal')).show();
}

function setRatingStars(num) {
  selectedStars = num;
  document.querySelectorAll('#star-rating-selector button').forEach((b, idx) => {
    b.className = (idx + 1 === num) ? 'btn btn-dark rounded-pill px-3 fw-bold' : 'btn btn-outline-dark rounded-pill px-3 fw-bold';
  });
}

function submitShopRating() {
  const shops = getShopsData();
  const idx = shops.findIndex(s => s.id === ratingTargetShopId);
  if (idx !== -1) {
    const totalScore = (shops[idx].rating * shops[idx].reviewsCount) + selectedStars;
    shops[idx].reviewsCount += 1;
    shops[idx].rating = Number((totalScore / shops[idx].reviewsCount).toFixed(1));
    saveShopsData(shops);
    filterShops();
  }
  bootstrap.Modal.getInstance(document.getElementById('ratingModal')).hide();
  showToast("Calificación registrada", "success");
}

// ------------------------------------------
// 6. PANEL DEL DUEÑO DE NEGOCIO
// ------------------------------------------
function switchOwnerView(viewName) {
  ['resumen', 'cola', 'agenda', 'equipo', 'servicios', 'horarios'].forEach(v => {
    document.getElementById(`owner-view-${v}`)?.classList.toggle('d-none', v !== viewName);
    const btn = document.getElementById(`tab-own-${v}`);
    if (btn) {
      btn.className = (v === viewName)
        ? 'btn btn-sm btn-dark rounded-pill px-3 fw-semibold text-nowrap'
        : 'btn btn-sm btn-link text-decoration-none text-reset rounded-pill px-3 fw-semibold text-nowrap';
    }
  });
  document.querySelectorAll('#mobile-owner-pills button').forEach(b => {
    b.className = `btn btn-sm rounded-pill px-3 flex-shrink-0 ${b.dataset.view === viewName ? 'btn-dark' : 'btn-outline-secondary'}`;
  });
  if (viewName === 'resumen') renderOwnerSummary();
  if (viewName === 'cola') renderOwnerQueue();
  if (viewName === 'agenda') renderOwnerAppointments();
  if (viewName === 'equipo') renderOwnerStaff();
  if (viewName === 'horarios') setTimeout(initOwnerLocationMap, 100);
}

function getOwnerEmail() {
  const s = JSON.parse(localStorage.getItem('urbantime_user_session') || '{}');
  return (s.email || '').toLowerCase();
}

function getOwnerIndex(shops) {
  const email = getOwnerEmail();
  return shops.findIndex(s => (s.ownerEmail || '').toLowerCase() === email);
}

function getOwnerShop() {
  const shops = getShopsData();
  const i = getOwnerIndex(shops);
  return i === -1 ? null : shops[i];
}

// Solo los locales completos son visibles para los clientes
function getPublicShops() {
  return getShopsData().filter(s => s.located !== false && s.services.length && s.staff.length && s.timeSlots.length);
}

function generateShopCode(shops) {
  let code;
  do { code = 'URB-' + (100 + Math.floor(Math.random() * 900)); }
  while (shops.some(s => s.code === code));
  return code;
}

function registerBusiness(event) {
  event.preventDefault();
  const shops = getShopsData();
  shops.push({
    id: 'shop-' + Date.now(),
    code: generateShopCode(shops),
    ownerEmail: getOwnerEmail(),
    name: document.getElementById('reg-shop-name').value.trim(),
    category: document.getElementById('reg-shop-category').value,
    address: document.getElementById('reg-shop-address').value.trim(),
    phone: document.getElementById('reg-shop-phone').value.trim(),
    // Ubicación provisional cerca del centro de Bogotá (luego se cambia por geocodificación real)
    lat: 4.675 + (Math.random() - 0.5) * 0.04,
    lng: -74.052 + (Math.random() - 0.5) * 0.04,
    located: false,
    rating: 0,
    reviewsCount: 0,
    staff: [],
    services: [],
    timeSlots: ['09:00 AM', '10:00 AM', '11:00 AM', '02:00 PM', '03:00 PM', '04:00 PM', '05:00 PM']
  });
  saveShopsData(shops);
  showToast('Negocio creado. Ahora agrega tu equipo y servicios', 'success');
  initOwnerDashboard();
  switchOwnerView('horarios');
}


function initOwnerDashboard() {
  const shop = getOwnerShop();
  const onboarding = document.getElementById('owner-onboarding');
  const workspace = document.getElementById('owner-workspace');
  const tabs = ['owner-top-tabs', 'mobile-owner-pills'].map(id => document.getElementById(id));

  // Primera vez: mostrar el registro del negocio
  if (!shop) {
    workspace.classList.add('d-none');
    onboarding.classList.remove('d-none');
    tabs.forEach(t => t.classList.add('invisible'));
    return;
  }
  onboarding.classList.add('d-none');
  workspace.classList.remove('d-none');
  tabs.forEach(t => t.classList.remove('invisible'));

  document.getElementById('owner-shop-title').textContent = shop.name;
  document.getElementById('owner-shop-code-badge').textContent = `CÓDIGO: ${shop.code}`;
  document.getElementById('edit-owner-shop-name').value = shop.name;
  document.getElementById('edit-owner-shop-category').value = shop.category;
  document.getElementById('edit-owner-shop-address').value = shop.address;

  renderOwnerAppointments();
  renderOwnerQueue();
  renderOwnerStaff();
  renderOwnerServices();
  renderOwnerTimeSlots();
  renderOwnerSummary();
  switchOwnerView('resumen');
}


function saveOwnerBusinessInfo(event) {
  event.preventDefault();
  const shops = getShopsData();
  shops[getOwnerIndex(shops)].name = document.getElementById('edit-owner-shop-name').value.trim();
  shops[getOwnerIndex(shops)].category = document.getElementById('edit-owner-shop-category').value;
  shops[getOwnerIndex(shops)].address = document.getElementById('edit-owner-shop-address').value.trim();
  saveShopsData(shops);
  document.getElementById('owner-shop-title').textContent = shops[getOwnerIndex(shops)].name;
  showToast("Datos del negocio actualizados", "success");
}

function copyShopCode() {
  const shop = getOwnerShop();
  navigator.clipboard?.writeText(shop.code);
  showToast(`Código ${shop.code} copiado para compartir`, "success");
}

function renderOwnerAppointments() {
  const shop = getOwnerShop();
  if (!shop) return;
  const apts = getAppointmentsData().filter(a => a.shopId === shop.id);
  const activeCount = apts.filter(isAppointmentActive).length;
  document.getElementById('metric-total-citas').textContent = activeCount;
  document.getElementById('metric-shop-rating').textContent = `${shop.rating}`;

  const tbody = document.getElementById('owner-appointments-table');
  if (!apts.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="text-center text-body-secondary py-4">No hay turnos agendados aún. Comparte el código <strong>${esc(shop.code)}</strong> con tus clientes.</td></tr>`;
    return;
  }

  const now = new Date();
  const todayStr = formatDateISO(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();

  tbody.innerHTML = apts.map(apt => {
    const { startMin, endMin } = getAppointmentTiming(apt);
    const isInProgress = isAppointmentActive(apt) && apt.dateStr === todayStr && nowMin >= startMin && nowMin < endMin;
    let statusCell = '';
    if (apt.status === 'Cancelada') {
      statusCell = `
        <div class="d-inline-flex align-items-center gap-2">
          <span class="badge text-bg-danger rounded-pill px-3 py-2">Cancelada</span>
          <button onclick="removeOwnerAppointment('${apt.id}')" class="btn btn-outline-secondary btn-sm rounded-circle" title="Quitar de la lista"><i class="bi bi-x"></i></button>
        </div>
        <small class="d-block text-body-secondary mt-1" style="font-size: 0.7rem;">${esc(apt.cancelReason || 'No asistió')}</small>
      `;
    } else if (apt.status === 'Atendido') {
      statusCell = `<span class="badge text-bg-success rounded-pill px-3 py-2">Atendido</span>`;
    } else {
      const remMin = Math.max(1, endMin - nowMin);
      statusCell = `
        <div class="d-inline-flex align-items-center gap-2">
          ${isInProgress ? `<span class="badge text-bg-warning rounded-pill">En curso · ${formatRemainingMinutes(remMin)}</span>` : ''}
          <button onclick="completeOwnerAppointment('${apt.id}')" class="btn btn-ut-dark btn-sm">Atendido</button>
        </div>
      `;
    }
    return `
    <tr>
      <td class="fw-bold">${esc(apt.clientName)}</td>
      <td>${esc(apt.serviceName)}</td>
      <td>${esc(apt.staffName)}</td>
      <td><span class="ut-tag">${apt.dateStr} · ${apt.timeSlot}</span></td>
      <td>$${Number(apt.price).toLocaleString()}</td>
      <td class="text-end">${statusCell}</td>
    </tr>
  `;
  }).join('');
}

function removeOwnerAppointment(aptId) {
  saveAppointmentsData(getAppointmentsData().filter(a => a.id !== aptId));
  renderOwnerAppointments();
  renderOwnerSummary();
  renderOwnerStaff();
  showToast("Cita eliminada del historial", "info");
}

function completeOwnerAppointment(aptId) {
  saveAppointmentsData(getAppointmentsData().filter(a => a.id !== aptId));
  renderOwnerAppointments();
  renderOwnerSummary();
  renderOwnerStaff();
  showToast("Turno completado", "success");
}

function renderOwnerStaff() {
  const shop = getOwnerShop();
  if (!shop) return;
  document.getElementById('metric-total-staff').textContent = shop.staff.length;
  document.getElementById('owner-staff-list').innerHTML = shop.staff.map(st => {
    const current = st.status || 'disponible';
    const meta = getStaffLiveState(shop, st);
    return `
    <div class="col-md-6">
      <div class="ut-select-box h-100 d-flex flex-column justify-content-between gap-3">
        <div class="d-flex justify-content-between align-items-start gap-2">
          <div>
            <div class="d-flex align-items-center gap-2 mb-1">
              <span class="fw-bold small">${esc(st.name)}</span>
              <span class="badge ${meta.badgeClass} rounded-pill" style="font-size: 0.65rem;">${meta.label}</span>
            </div>
            <small class="text-body-secondary">${esc(st.role)}</small>
            ${meta.inService ? `<small class="text-warning-emphasis d-block mt-1" style="font-size: 0.72rem;">En corte: ${esc(meta.serviceName)} (${meta.duration} min) · ${formatRemainingMinutes(meta.remainingMin)} · libre ${meta.freeAtLabel}</small>` : ''}
          </div>
          <button onclick="removeStaffMember('${st.id}')" class="btn btn-outline-danger btn-sm rounded-circle flex-shrink-0" title="Eliminar"><i class="bi bi-x"></i></button>
        </div>
        <div class="d-flex flex-wrap gap-1 pt-2 border-top">
          <button type="button" onclick="setStaffStatus('${st.id}', 'disponible')" class="btn btn-sm rounded-pill px-2 py-1 ${current === 'disponible' ? 'btn-success' : 'btn-outline-secondary'}" style="font-size: 0.7rem;">Disponible</button>
          <button type="button" onclick="setStaffStatus('${st.id}', 'ocupado')" class="btn btn-sm rounded-pill px-2 py-1 ${current === 'ocupado' ? 'btn-warning' : 'btn-outline-secondary'}" style="font-size: 0.7rem;">Ocupado</button>
          <button type="button" onclick="setStaffStatus('${st.id}', 'ausente')" class="btn btn-sm rounded-pill px-2 py-1 ${current === 'ausente' ? 'btn-secondary' : 'btn-outline-secondary'}" style="font-size: 0.7rem;">No está</button>
        </div>
      </div>
    </div>
  `;
  }).join('');
}

function setStaffStatus(staffId, status) {
  const shops = getShopsData();
  const idx = getOwnerIndex(shops);
  if (idx === -1) return;
  const member = shops[idx].staff.find(s => s.id === staffId);
  if (!member) return;
  member.status = status;
  saveShopsData(shops);
  renderOwnerStaff();
  const meta = getStaffStatusMeta(status);
  showToast(`${member.name}: ${meta.label}`, 'success');
}

function addStaffMember(event) {
  event.preventDefault();
  const shops = getShopsData();
  shops[getOwnerIndex(shops)].staff.push({
    id: 'st-' + Date.now(),
    name: document.getElementById('new-staff-name').value.trim(),
    role: document.getElementById('new-staff-role').value.trim(),
    status: 'disponible'
  });
  saveShopsData(shops);
  event.target.reset();
  renderOwnerStaff();
  showToast("Especialista agregado al equipo", "success");
}

function removeStaffMember(staffId) {
  const shops = getShopsData();
  shops[getOwnerIndex(shops)].staff = shops[getOwnerIndex(shops)].staff.filter(s => s.id !== staffId);
  saveShopsData(shops);
  renderOwnerStaff();
  showToast("Especialista eliminado", "info");
}

function renderOwnerServices() {
  const shop = getOwnerShop();
  document.getElementById('metric-total-services').textContent = shop.services.length;
  document.getElementById('owner-services-table').innerHTML = shop.services.map(sv => `
    <tr>
      <td class="fw-semibold">${esc(sv.name)}</td>
      <td>${sv.duration} min</td>
      <td>$${Number(sv.price).toLocaleString()}</td>
      <td class="text-end">
        <button onclick="removeBusinessService('${sv.id}')" class="btn btn-outline-danger btn-sm rounded-circle"><i class="bi bi-trash"></i></button>
      </td>
    </tr>
  `).join('');
}

function addBusinessService(event) {
  event.preventDefault();
  const shops = getShopsData();
  shops[getOwnerIndex(shops)].services.push({
    id: 'sv-' + Date.now(),
    name: document.getElementById('new-service-name').value.trim(),
    duration: Number(document.getElementById('new-service-duration').value),
    price: Number(document.getElementById('new-service-price').value)
  });
  saveShopsData(shops);
  event.target.reset();
  renderOwnerServices();
  showToast("Servicio agregado al catálogo", "success");
}

function removeBusinessService(serviceId) {
  const shops = getShopsData();
  shops[getOwnerIndex(shops)].services = shops[getOwnerIndex(shops)].services.filter(s => s.id !== serviceId);
  saveShopsData(shops);
  renderOwnerServices();
  showToast("Servicio eliminado", "info");
}

function renderOwnerTimeSlots() {
  const shop = getOwnerShop();
  if (!shop) return;
  const openEl = document.getElementById('owner-open-time');
  const closeEl = document.getElementById('owner-close-time');
  const intervalEl = document.getElementById('owner-slot-interval');
  if (openEl && closeEl && intervalEl && shop.workHours) {
    openEl.value = shop.workHours.open || '09:00';
    closeEl.value = shop.workHours.close || '18:00';
    intervalEl.value = String(shop.workHours.interval || 60);
  }
  document.getElementById('owner-timeslots-grid').innerHTML = shop.timeSlots.map(slot => `
    <span class="badge text-bg-dark rounded-pill px-3 py-2 d-inline-flex align-items-center gap-2 fw-semibold">
      <span>${slot}</span>
      <button onclick="removeTimeSlot('${slot}')" class="btn-close btn-close-white" style="font-size: 0.55rem;" aria-label="Quitar"></button>
    </span>
  `).join('');
}

function applyOwnerWorkHours() {
  const open = document.getElementById('owner-open-time')?.value;
  const close = document.getElementById('owner-close-time')?.value;
  const interval = Number(document.getElementById('owner-slot-interval')?.value || 60);
  if (!open || !close) {
    showToast('Selecciona hora de apertura y cierre', 'error');
    return;
  }
  const [oh, om] = open.split(':').map(Number);
  const [ch, cm] = close.split(':').map(Number);
  const startMin = oh * 60 + om;
  const endMin = ch * 60 + cm;
  if (endMin <= startMin) {
    showToast('La hora de cierre debe ser mayor a la de apertura', 'error');
    return;
  }

  const generated = [];
  for (let m = startMin; m <= endMin; m += interval) {
    const h24 = Math.floor(m / 60);
    const min = m % 60;
    const hhmm = `${String(h24).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    generated.push(format24hToSlot(hhmm));
  }

  const shops = getShopsData();
  const idx = getOwnerIndex(shops);
  if (idx === -1) return;
  shops[idx].workHours = { open, close, interval };
  shops[idx].timeSlots = generated;
  saveShopsData(shops);
  renderOwnerTimeSlots();
  renderOwnerSummary();
  showToast(`Horario actualizado (${generated.length} franjas)`, 'success');
}

function addCustomTimeSlot() {
  const raw = prompt("Ingresa la nueva franja horaria (Ej. 07:00 PM):");
  if (!raw) return;
  const m = /^(\d{1,2}):([0-5]\d)\s*(AM|PM)$/i.exec(raw.trim());
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) {
    showToast("Formato inválido. Usa por ejemplo 07:00 PM", "error");
    return;
  }
  const slot = `${m[1].padStart(2, '0')}:${m[2]} ${m[3].toUpperCase()}`;
  const shops = getShopsData();
  const shop = shops[getOwnerIndex(shops)];
  if (shop.timeSlots.includes(slot)) {
    showToast("Ese horario ya existe", "info");
    return;
  }
  shop.timeSlots.push(slot);
  shop.timeSlots.sort((a, b) => slotToMinutes(a) - slotToMinutes(b));
  saveShopsData(shops);
  renderOwnerTimeSlots();
  showToast("Horario habilitado", "success");
}

function removeTimeSlot(slot) {
  const shops = getShopsData();
  shops[getOwnerIndex(shops)].timeSlots = shops[getOwnerIndex(shops)].timeSlots.filter(s => s !== slot);
  saveShopsData(shops);
  renderOwnerTimeSlots();
  showToast("Horario deshabilitado", "info");
}

// ------------------------------------------
// 7. MODALES LOGIN & TOAST
// ------------------------------------------
function togglePasswordVisibility(inputId, iconId) {
  const input = document.getElementById(inputId);
  const icon = document.getElementById(iconId);
  if (input.type === 'password') {
    input.type = 'text';
    icon.setAttribute('data-lucide', 'eye-off');
  } else {
    input.type = 'password';
    icon.setAttribute('data-lucide', 'eye');
  }
  if (window.lucide) window.lucide.createIcons();
}

function openForgotModal() { document.getElementById('forgot-modal').classList.remove('hidden'); }
function closeForgotModal() { document.getElementById('forgot-modal').classList.add('hidden'); }
async function handleForgotSubmit(event) {
  event.preventDefault();
  const email = document.getElementById('forgot-email-input').value.trim();
  closeForgotModal();
  if (typeof isSupabaseConfigured === 'function' && isSupabaseConfigured() && typeof resetPasswordReal === 'function') {
    await resetPasswordReal(email);
    return;
  }
  showToast(`Enlace enviado a ${email}`, "success");
}

function openTermsModal(event) {
  if (event) event.preventDefault();
  document.getElementById('terms-modal').classList.remove('hidden');
}
function closeTermsModal() { document.getElementById('terms-modal').classList.add('hidden'); }

function showToast(message, type = 'info') {
  const toast = document.getElementById('toast-notification');
  const messageEl = document.getElementById('toast-message');
  const iconEl = document.getElementById('toast-icon');
  if (!toast || !messageEl || !iconEl) return;

  if (toastTimer) clearTimeout(toastTimer);
  messageEl.textContent = message;

  if (type === 'success') {
    iconEl.className = 'bi bi-check-circle-fill text-success';
  } else if (type === 'error') {
    iconEl.className = 'bi bi-exclamation-circle-fill text-danger';
  } else {
    iconEl.className = 'bi bi-info-circle-fill text-secondary';
  }

  toast.classList.remove('opacity-0', 'translate-y-20', 'pointer-events-none');
  toast.classList.add('opacity-100', 'translate-y-0');

  toastTimer = setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-20', 'pointer-events-none');
    toast.classList.remove('opacity-100', 'translate-y-0');
  }, 2400);
}

// ------------------------------------------
// 8. RESUMEN DEL PRESTADOR
// ------------------------------------------
function slotToMinutes(slot) {
  const m = /(\d{1,2}):(\d{2})\s*(AM|PM)/i.exec(slot || '');
  if (!m) return 0;
  let h = Number(m[1]) % 12;
  if (m[3].toUpperCase() === 'PM') h += 12;
  return h * 60 + Number(m[2]);
}

function renderOwnerSummary() {
  if (!document.getElementById('kpi-today')) return;
  const shop = getOwnerShop();
  if (!shop) return;
  const session = JSON.parse(localStorage.getItem('urbantime_user_session') || '{}');
  const now = new Date();
  const todayStr = formatDateISO(now);
  const all = getAppointmentsData().filter(a => a.shopId === shop.id && isAppointmentActive(a));
  const today = all.filter(a => a.dateStr === todayStr);

  const hour = now.getHours();
  const greet = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';
  document.getElementById('sum-greeting').textContent = `${greet}, ${(session.name || '').split(' ')[0] || shop.name}`;
  document.getElementById('sum-date').textContent = now.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });

  document.getElementById('kpi-today').textContent = today.length;
  document.getElementById('kpi-income').textContent = '$' + today.reduce((s, a) => s + Number(a.price || 0), 0).toLocaleString('es-CO');
  document.getElementById('kpi-pending').textContent = all.length;
  document.getElementById('kpi-rating').textContent = shop.rating;
  document.getElementById('sum-code').textContent = shop.code;
  const missing = [];
  if (shop.located === false) missing.push('ubicar tu local en el mapa');
  if (!shop.services.length) missing.push('al menos 1 servicio');
  if (!shop.staff.length) missing.push('al menos 1 barbero o estilista');
  if (!shop.timeSlots.length) missing.push('al menos 1 horario');
  document.getElementById('sum-publish-alert').innerHTML = missing.length
    ? `<div class="alert alert-warning rounded-4 small d-flex gap-2 align-items-start"><i class="bi bi-eye-slash"></i><div><strong>Tu local aún no es visible para los clientes.</strong> Agrega ${missing.join(', ')} para publicarlo.</div></div>`
    : `<div class="alert alert-success rounded-4 small d-flex gap-2 align-items-center"><i class="bi bi-eye"></i><div><strong>Tu local está publicado.</strong> Ya aparece en el mapa y con el código <strong>${esc(shop.code)}</strong>.</div></div>`;

  const upcoming = all
    .slice()
    .sort((a, b) => a.dateStr.localeCompare(b.dateStr) || slotToMinutes(a.timeSlot) - slotToMinutes(b.timeSlot))
    .slice(0, 5);
  const box = document.getElementById('sum-upcoming');
  if (!upcoming.length) {
    box.innerHTML = `<div class="text-center text-body-secondary small py-4">Aún no tienes turnos. Comparte tu código <strong>${esc(shop.code)}</strong> para recibir reservas.</div>`;
    return;
  }
  box.innerHTML = upcoming.map((a, i) => `
    <div class="ut-select-box d-flex align-items-center gap-3 ${i === 0 ? 'active' : ''}">
      <div class="text-center flex-shrink-0" style="min-width:74px;">
        <div class="fw-bold small">${a.timeSlot}</div>
        <small class="text-body-secondary">${a.dateStr === todayStr ? 'Hoy' : a.dateStr}</small>
      </div>
      <div class="flex-grow-1">
        <div class="fw-bold small">${esc(a.clientName)}</div>
        <small class="text-body-secondary">${esc(a.serviceName)} · ${esc(a.staffName)}</small>
      </div>
      ${i === 0 ? '<span class="ut-tag">Siguiente</span>' : ''}
    </div>`).join('');
}


// ------------------------------------------
// 9. UBICACIÓN REAL DEL LOCAL
// ------------------------------------------
let ownerMap = null;
let ownerMarker = null;
let pendingLocation = null;

function setLocationStatus(text) {
  const el = document.getElementById('owner-location-status');
  if (el) el.textContent = text;
}

function placeOwnerMarker(lat, lng) {
  if (ownerMarker) {
    ownerMarker.setLatLng([lat, lng]);
    return;
  }
  ownerMarker = L.marker([lat, lng], { draggable: true }).addTo(ownerMap);
  ownerMarker.on('dragend', () => {
    const p = ownerMarker.getLatLng();
    setPendingLocation(p.lat, p.lng, false);
  });
}

function setPendingLocation(lat, lng, moveMarker = true) {
  pendingLocation = { lat, lng };
  if (moveMarker) placeOwnerMarker(lat, lng);
  setLocationStatus('Ubicación marcada. Pulsa "Guardar ubicación" para confirmarla.');
}

function initOwnerLocationMap() {
  const shop = getOwnerShop();
  const el = document.getElementById('owner-location-map');
  if (!shop || !el || typeof L === 'undefined') return;

  if (!ownerMap) {
    ownerMap = L.map('owner-location-map');
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(ownerMap);
    ownerMap.on('click', e => setPendingLocation(e.latlng.lat, e.latlng.lng));
  }

  pendingLocation = null;
  ownerMap.setView([shop.lat, shop.lng], shop.located === false ? 12 : 16);
  placeOwnerMarker(shop.lat, shop.lng);
  setLocationStatus(shop.located === false
    ? 'Aún no has ubicado tu local. Los clientes no lo verán hasta que lo hagas.'
    : 'Ubicación guardada.');
  setTimeout(() => ownerMap.invalidateSize(), 200);
}

async function geocodeOwnerAddress() {
  const address = document.getElementById('edit-owner-shop-address').value.trim();
  if (!address) { showToast('Escribe primero la dirección del local', 'error'); return; }
  setLocationStatus('Buscando dirección...');
  try {
    // Servicio gratuito de OpenStreetMap. Cambia "Bogotá" si tu ciudad es otra.
    const url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=co&q='
      + encodeURIComponent(address + ', Bogotá, Colombia');
    const res = await fetch(url, { headers: { 'Accept-Language': 'es' } });
    const data = await res.json();
    if (!data.length) {
      setLocationStatus('No encontré esa dirección. Toca el mapa para marcarla a mano.');
      return;
    }
    const lat = Number(data[0].lat), lng = Number(data[0].lon);
    ownerMap.setView([lat, lng], 17);
    setPendingLocation(lat, lng);
  } catch (e) {
    setLocationStatus('No pude buscar la dirección. Toca el mapa para marcarla a mano.');
  }
}

function useMyLocation() {
  if (!navigator.geolocation) { showToast('Tu navegador no permite geolocalización', 'error'); return; }
  setLocationStatus('Obteniendo tu ubicación...');
  navigator.geolocation.getCurrentPosition(
    pos => {
      ownerMap.setView([pos.coords.latitude, pos.coords.longitude], 17);
      setPendingLocation(pos.coords.latitude, pos.coords.longitude);
    },
    () => setLocationStatus('No tengo permiso para ver tu ubicación. Toca el mapa para marcarla.')
  );
}

function saveOwnerLocation() {
  if (!pendingLocation) { showToast('Marca primero tu local en el mapa', 'error'); return; }
  const shops = getShopsData();
  const shop = shops[getOwnerIndex(shops)];
  shop.lat = pendingLocation.lat;
  shop.lng = pendingLocation.lng;
  shop.located = true;
  saveShopsData(shops);
  pendingLocation = null;
  setLocationStatus('Ubicación guardada.');
  renderOwnerSummary();
  showToast('Ubicación del local guardada', 'success');
}

// ==========================================================
// 10. DIRECTORIO DE LOCALES: PERFIL DEL NEGOCIO  (Brayan)
// ==========================================================
const DEFAULT_SHOP_PHOTOS = {
  barberia: [
    'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=1000&q=80',
    'https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=1000&q=80',
    'https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=1000&q=80'
  ],
  salon: [
    'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1000&q=80',
    'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=1000&q=80',
    'https://images.unsplash.com/photo-1604654894610-df63bc536371?auto=format&fit=crop&w=1000&q=80'
  ]
};

function getShopPhotos(shop) {
  if (Array.isArray(shop.photos) && shop.photos.length) return shop.photos;
  return DEFAULT_SHOP_PHOTOS[shop.category] || DEFAULT_SHOP_PHOTOS.barberia;
}

function renderStarsHtml(rating) {
  const r = Math.max(0, Math.min(5, Number(rating) || 0));
  let html = '';
  for (let i = 1; i <= 5; i++) {
    const icon = r >= i - 0.25 ? 'bi-star-fill' : r >= i - 0.75 ? 'bi-star-half' : 'bi-star';
    html += `<i class="bi ${icon} text-warning"></i>`;
  }
  return html;
}

function getShopOpenState(shop) {
  const bounds = getShopWorkBounds(shop);
  if (!bounds) return { hoursLabel: 'Horario no definido', isOpen: null };
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return {
    hoursLabel: `${bounds.openLabel} – ${bounds.closeLabel}`,
    isOpen: nowMin >= bounds.openMin && nowMin <= bounds.closeMin
  };
}

function openShopProfile(shopId) {
  const shop = getShopsData().find(s => s.id === shopId);
  if (!shop) return;

  const photos = getShopPhotos(shop);
  const fallbackStyle = 'background:linear-gradient(135deg,#1f2937,#4b5563);height:260px;';
  document.getElementById('shop-profile-gallery').innerHTML = `
    <div class="carousel-inner rounded-4 overflow-hidden">
      ${photos.map((url, i) => `
        <div class="carousel-item ${i === 0 ? 'active' : ''}">
          <img src="${esc(url)}" class="d-block w-100 object-fit-cover" style="height:260px;" alt="Trabajo ${i + 1} de ${esc(shop.name)}"
               onerror="this.removeAttribute('src');this.style.cssText='${fallbackStyle}'">
        </div>`).join('')}
    </div>
    ${photos.length > 1 ? `
      <button class="carousel-control-prev" type="button" data-bs-target="#shop-profile-gallery" data-bs-slide="prev"><span class="carousel-control-prev-icon"></span></button>
      <button class="carousel-control-next" type="button" data-bs-target="#shop-profile-gallery" data-bs-slide="next"><span class="carousel-control-next-icon"></span></button>` : ''}
  `;

  document.getElementById('shop-profile-category').textContent = shop.category === 'barberia' ? 'Barbería' : 'Salón de Belleza';
  document.getElementById('shop-profile-name').textContent = shop.name;
  document.getElementById('shop-profile-stars').innerHTML =
    `${renderStarsHtml(shop.rating)} <span class="fw-bold ms-1">${esc(shop.rating)}</span> <span class="text-body-secondary">(${esc(shop.reviewsCount)} valoraciones)</span>`;
  document.getElementById('shop-profile-address').textContent = shop.address;
  document.getElementById('shop-profile-code').textContent = shop.code;

  const open = getShopOpenState(shop);
  document.getElementById('shop-profile-hours').innerHTML = `${esc(open.hoursLabel)} ` +
    (open.isOpen === null ? '' : open.isOpen
      ? '<span class="badge text-bg-success rounded-pill ms-1">Abierto ahora</span>'
      : '<span class="badge text-bg-secondary rounded-pill ms-1">Cerrado</span>');

  const staffBox = document.getElementById('shop-profile-staff');
  staffBox.innerHTML = shop.staff.length ? shop.staff.map(st => {
    const meta = getStaffLiveState(shop, st);
    return `
      <div class="ut-select-box d-flex justify-content-between align-items-center gap-2">
        <div class="min-w-0">
          <div class="fw-bold small text-truncate">${esc(st.name)}</div>
          <small class="text-body-secondary">${esc(st.role)}</small>
        </div>
        <span class="badge ${meta.badgeClass} rounded-pill flex-shrink-0" style="font-size:0.65rem;">${esc(meta.label)}</span>
      </div>`;
  }).join('') : '<small class="text-body-secondary">Este local aún no registra barberos.</small>';

  document.getElementById('shop-profile-services').innerHTML = shop.services.length ? shop.services.map(sv => `
    <div class="d-flex justify-content-between small py-1 border-bottom">
      <span>${esc(sv.name)} <span class="text-body-secondary">· ${esc(sv.duration)} min</span></span>
      <strong>$${Number(sv.price).toLocaleString('es-CO')}</strong>
    </div>`).join('') : '<small class="text-body-secondary">Sin servicios publicados.</small>';

  document.getElementById('shop-profile-book-btn').onclick = () => {
    bootstrap.Modal.getInstance(document.getElementById('shopProfileModal'))?.hide();
    selectShopForBooking(shop.id, true);
  };

  bootstrap.Modal.getOrCreateInstance(document.getElementById('shopProfileModal')).show();
}

// ==========================================================
// 11. DASHBOARD DEL BARBERO: COLA EN VIVO  (Brayan)
// ==========================================================
function getOwnerTodayQueue(shop) {
  const todayStr = formatDateISO(new Date());
  return getAppointmentsData()
    .filter(a => a.shopId === shop.id && a.dateStr === todayStr && isAppointmentActive(a))
    .sort((a, b) => slotToMinutes(a.timeSlot) - slotToMinutes(b.timeSlot));
}

function renderOwnerQueue() {
  const box = document.getElementById('queue-list');
  if (!box) return;
  const shop = getOwnerShop();
  if (!shop) return;

  const queue = getOwnerTodayQueue(shop);
  const current = queue.find(a => a.status === 'En atención');
  const waiting = queue.filter(a => a.status !== 'En atención');

  document.getElementById('queue-waiting-count').textContent = waiting.length;
  const callBtn = document.getElementById('queue-call-next-btn');
  callBtn.disabled = !waiting.length || !!current;
  callBtn.title = current ? 'Finaliza la atención actual para llamar al siguiente' : '';

  document.getElementById('queue-current').innerHTML = current ? `
    <div class="alert alert-success rounded-4 d-flex justify-content-between align-items-center gap-3 flex-wrap mb-0">
      <div>
        <small class="text-uppercase fw-semibold d-block" style="font-size:0.68rem;">Atendiendo ahora</small>
        <strong>${esc(current.clientName)}</strong>
        <small class="d-block">${esc(current.serviceName)} · ${esc(current.staffName)}</small>
      </div>
      <button onclick="finishCurrentTurn('${esc(current.id)}')" class="btn btn-dark btn-sm rounded-pill px-3">Finalizar atención</button>
    </div>` : '';

  if (!waiting.length) {
    box.innerHTML = `<div class="text-center text-body-secondary small py-4">${current ? 'No hay más clientes en espera.' : 'No hay clientes en espera para hoy.'}</div>`;
    return;
  }
  box.innerHTML = waiting.map((a, i) => `
    <div class="ut-select-box d-flex align-items-center gap-3 ${i === 0 && !current ? 'active' : ''}">
      <div class="text-center flex-shrink-0" style="min-width:56px;">
        <div class="fw-bold">#${String(i + 1).padStart(2, '0')}</div>
        <small class="text-body-secondary">${esc(a.timeSlot)}</small>
      </div>
      <div class="flex-grow-1 min-w-0">
        <div class="fw-bold small text-truncate">${esc(a.clientName)}</div>
        <small class="text-body-secondary">${esc(a.serviceName)} · ${esc(a.staffName)}</small>
      </div>
      ${i === 0 && !current ? '<span class="ut-tag">Siguiente</span>' : ''}
    </div>`).join('');
}

function callNextTurn() {
  const shop = getOwnerShop();
  if (!shop) return;
  const queue = getOwnerTodayQueue(shop);
  if (queue.some(a => a.status === 'En atención')) {
    showToast('Finaliza la atención actual antes de llamar al siguiente', 'error');
    return;
  }
  const next = queue[0];
  if (!next) {
    showToast('No hay clientes en espera', 'info');
    return;
  }
  const all = getAppointmentsData();
  const target = all.find(a => a.id === next.id);
  target.status = 'En atención';
  target.calledAt = new Date().toISOString();
  saveAppointmentsData(all);
  renderOwnerQueue();
  renderOwnerSummary();
  renderOwnerAppointments();
  showToast(`Llamaste a ${next.clientName}`, 'success');
}

function finishCurrentTurn(aptId) {
  completeOwnerAppointment(aptId);
  renderOwnerQueue();
}
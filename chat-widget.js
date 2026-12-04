/* ==========================================================
   UrbanTime - Frontend de Asistente IA, Analista y Recuperación
   Regla crítica: todo texto del servidor se pinta con textContent.
   ========================================================== */
(function () {
  const API_BASE = window.URBANTIME_AI_API || 'http://localhost:3001';

  const MOCK_BUSINESSES = [
    { id: 'biz-1', name: 'Urban Fade Barber Studio' },
    { id: 'biz-2', name: 'Aura Beauty & Nails Lounge' }
  ];

  const MOCK_USERS = [
    { id: 'user-1', label: 'Mateo Rojas (user-1)' },
    { id: 'user-2', label: 'Sebastián Díaz (user-2)' },
    { id: '', label: 'Sin sesión (solo consulta)' }
  ];

  const QUICK_CHIPS = [
    { id: 'precios', label: 'Precios del local', message: '¿Cuáles son los precios y servicios del local?' },
    { id: 'manana', label: 'Horarios para mañana', message: '¿Qué horarios tienes disponibles mañana?' },
    { id: 'citas', label: 'Mis citas', message: '¿Cuáles son mis citas activas?' }
  ];

  const DISCOVER_CHIPS = [
    { id: 'conviene', label: 'Cuál me conviene', message: '¿Cuál barbería o salón me conviene más según precio y servicios?' },
    { id: 'comparar', label: 'Comparar precios', message: 'Compárame los precios de los servicios de todos los locales.' },
    { id: 'equipo', label: 'Especialistas', message: '¿Qué especialistas tiene cada local?' }
  ];

  const discoverState = {
    messages: [
      {
        role: 'assistant',
        content: '¡Hola! Te ayudo a elegir barbería o salón en UrbanTime. Compara precios, servicios y especialistas, y dime qué buscas.'
      }
    ]
  };

  const chatState = {
    open: false,
    mode: 'reserve',
    loading: false,
    businessId: 'biz-1',
    userId: 'user-1',
    awaitingConfirmation: false,
    messages: [
      {
        role: 'assistant',
        content: '¡Hola! Soy el asistente de UrbanTime. Puedo contarte precios, revisar disponibilidad real o ayudarte a agendar, cancelar o reprogramar tu cita.'
      }
    ]
  };

  const ownerAiState = {
    businessId: 'biz-1',
    periodDays: 30,
    inactiveDays: 30,
    initialized: false
  };

  function injectWidgetStylesheet() {
    if (document.getElementById('ut-chat-widget-css')) return;
    const link = document.createElement('link');
    link.id = 'ut-chat-widget-css';
    link.rel = 'stylesheet';
    link.href = './chat-widget.css';
    document.head.appendChild(link);
  }

  function clearNode(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function formatCOP(amount) {
    return '$' + Number(amount || 0).toLocaleString('es-CO');
  }

  async function apiFetch(path, options = {}) {
    let res;
    try {
      res = await fetch(`${API_BASE}${path}`, options);
    } catch (_networkErr) {
      throw new Error(`No hay conexión con el asistente. Revisa que el servidor esté encendido en ${API_BASE} (en la carpeta server ejecuta: npm start).`);
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Error del servidor (${res.status})`);
    }
    return data;
  }

  // ==========================================================
  // 1. CHAT FLOTANTE DE RESERVAS
  // ==========================================================
  function buildChatWidget() {
    if (document.getElementById('ut-ai-fab')) return;

    const fab = document.createElement('button');
    fab.type = 'button';
    fab.id = 'ut-ai-fab';
    fab.className = 'ut-ai-fab d-none';
    fab.setAttribute('aria-label', 'Abrir asistente de reservas');
    fab.setAttribute('aria-expanded', 'false');

    const fabIcon = document.createElement('i');
    fabIcon.className = 'bi bi-chat-dots-fill';
    const fabLabel = document.createElement('span');
    fabLabel.textContent = 'Asistente IA';
    fab.append(fabIcon, fabLabel);

    const panel = document.createElement('section');
    panel.id = 'ut-ai-panel';
    panel.className = 'ut-ai-panel ut-ai-hidden';
    panel.setAttribute('aria-label', 'Asistente virtual de reservas UrbanTime');

    // Header
    const header = document.createElement('div');
    header.className = 'ut-ai-header';

    const titleWrap = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'fw-bold small';
    title.textContent = 'Asistente de Reservas';
    const subtitle = document.createElement('small');
    subtitle.className = 'text-body-secondary';
    subtitle.style.fontSize = '0.72rem';
    subtitle.textContent = 'Disponibilidad real con Gemini';
    titleWrap.append(title, subtitle);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn btn-sm btn-outline-secondary rounded-circle';
    closeBtn.setAttribute('aria-label', 'Cerrar chat');
    const closeIcon = document.createElement('i');
    closeIcon.className = 'bi bi-x-lg';
    closeBtn.appendChild(closeIcon);

    const avatar = document.createElement('div');
    avatar.className = 'ut-ai-avatar';
    const avatarIcon = document.createElement('i');
    avatarIcon.className = 'bi bi-robot';
    avatar.appendChild(avatarIcon);

    header.append(avatar, titleWrap, closeBtn);

    // Selector de local y usuario simulado (header X-User-Id)
    const contextBar = document.createElement('div');
    contextBar.className = 'ut-ai-context-bar';

    const bizSelect = document.createElement('select');
    bizSelect.id = 'ut-ai-biz-select';
    bizSelect.className = 'form-select form-select-sm ut-input-pill';
    bizSelect.setAttribute('aria-label', 'Local para consultar');
    MOCK_BUSINESSES.forEach(b => {
      const opt = document.createElement('option');
      opt.value = b.id;
      opt.textContent = b.name;
      bizSelect.appendChild(opt);
    });

    const userSelect = document.createElement('select');
    userSelect.id = 'ut-ai-user-select';
    userSelect.className = 'form-select form-select-sm ut-input-pill';
    userSelect.setAttribute('aria-label', 'Usuario simulado');
    MOCK_USERS.forEach(u => {
      const opt = document.createElement('option');
      opt.value = u.id;
      opt.textContent = u.label;
      userSelect.appendChild(opt);
    });

    contextBar.append(bizSelect, userSelect);
    enhanceSelect(bizSelect);
    enhanceSelect(userSelect);

    // Mensajes
    const messagesBox = document.createElement('div');
    messagesBox.id = 'ut-ai-messages';
    messagesBox.className = 'ut-ai-messages';
    messagesBox.setAttribute('aria-live', 'polite');

    // Formulario de envío
    const form = document.createElement('form');
    form.id = 'ut-ai-form';
    form.className = 'ut-ai-form';

    const input = document.createElement('input');
    input.type = 'text';
    input.id = 'ut-ai-input';
    input.className = 'form-control form-control-sm ut-input-pill';
    input.placeholder = 'Ej. ¿Cuánto cuesta el corte?';
    input.maxLength = 500;
    input.autocomplete = 'off';
    input.setAttribute('aria-label', 'Escribe tu mensaje para el asistente');

    const sendBtn = document.createElement('button');
    sendBtn.type = 'submit';
    sendBtn.id = 'ut-ai-send';
    sendBtn.className = 'btn btn-ut-dark btn-sm px-3';
    sendBtn.textContent = 'Enviar';

    form.append(input, sendBtn);
    const modeBar = document.createElement('div');
    modeBar.className = 'ut-ai-mode';
    modeBar.setAttribute('role', 'tablist');
    [
      { id: 'reserve', label: 'Reservar' },
      { id: 'discover', label: 'Modo cliente' }
    ].forEach(m => {
      const modeBtn = document.createElement('button');
      modeBtn.type = 'button';
      modeBtn.className = 'ut-ai-mode-btn';
      modeBtn.dataset.mode = m.id;
      modeBtn.setAttribute('role', 'tab');
      modeBtn.textContent = m.label;
      modeBtn.addEventListener('click', () => setChatMode(m.id));
      modeBar.appendChild(modeBtn);
    });

    const chipsRow = document.createElement('div');
    chipsRow.id = 'ut-ai-chips';
    chipsRow.className = 'ut-ai-chips';
    QUICK_CHIPS.forEach(chip => {
      const chipBtn = document.createElement('button');
      chipBtn.type = 'button';
      chipBtn.className = 'ut-ai-chip';
      chipBtn.dataset.chip = chip.id;
      chipBtn.textContent = chip.label;
      chipBtn.addEventListener('click', () => {
        if (!chatState.loading) sendChatMessage(chip.message);
      });
      chipsRow.appendChild(chipBtn);
    });

    panel.append(header, modeBar, contextBar, messagesBox, chipsRow, form);
    document.body.append(fab, panel);

    function toggleChat(forceOpen) {
      chatState.open = typeof forceOpen === 'boolean' ? forceOpen : !chatState.open;
      panel.classList.toggle('ut-ai-hidden', !chatState.open);
      fab.setAttribute('aria-expanded', String(chatState.open));
      if (chatState.open) {
        renderChatMessages();
        setTimeout(() => input.focus(), 50);
      }
    }

    fab.addEventListener('click', () => toggleChat());
    closeBtn.addEventListener('click', () => toggleChat(false));
    panel.addEventListener('keydown', e => {
      if (e.key === 'Escape') toggleChat(false);
    });

    bizSelect.addEventListener('change', e => {
      chatState.businessId = e.target.value;
    });
    userSelect.addEventListener('change', e => {
      chatState.userId = e.target.value;
    });

    form.addEventListener('submit', e => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text || chatState.loading) return;
      input.value = '';
      sendFromCurrentMode(text);
    });

    renderChatMessages();
    renderChips();
    setChatMode(chatState.mode);
    syncFabVisibility();
  }

  function syncFabVisibility() {
    const fab = document.getElementById('ut-ai-fab');
    const panel = document.getElementById('ut-ai-panel');
    const dashboard = document.getElementById('dashboard-screen');
    if (!fab || !dashboard) return;
    const visible = !dashboard.classList.contains('hidden');
    fab.classList.toggle('d-none', !visible);
    if (!visible && panel) {
      chatState.open = false;
      panel.classList.add('ut-ai-hidden');
      fab.setAttribute('aria-expanded', 'false');
    }
  }

  // ==========================================================
  // Formato seguro de respuestas del asistente (solo DOM, nunca innerHTML)
  // Soporta **negrita**, viñetas (-, •, *, ***) y párrafos.
  // ==========================================================
  function appendInlineText(parent, text) {
    String(text).split(/(\*\*[^*\n]+\*\*)/).forEach(part => {
      if (!part) return;
      const isBold = /^\*\*[^*\n]+\*\*$/.test(part);
      const clean = isBold ? part.slice(2, -2) : part.replace(/\*/g, '');
      if (!clean) return;
      if (isBold) {
        const strong = document.createElement('strong');
        strong.textContent = clean;
        parent.appendChild(strong);
      } else {
        parent.appendChild(document.createTextNode(clean));
      }
    });
  }

  function renderRichText(container, rawText, animate) {
    clearNode(container);
    let list = null;
    let paragraph = null;

    String(rawText || '').split('\n').forEach(rawLine => {
      const line = rawLine.trim();
      if (!line) {
        list = null;
        paragraph = null;
        return;
      }

      let itemText = null;
      if (line.startsWith('***')) {
        itemText = '**' + line.slice(3).trim();
      } else if (/^[*\-•]\s+/.test(line)) {
        itemText = line.replace(/^[*\-•]\s+/, '');
      }

      if (itemText !== null) {
        if (!list) {
          list = document.createElement('ul');
          list.className = 'ut-ai-rich-list';
          container.appendChild(list);
        }
        paragraph = null;
        const li = document.createElement('li');
        appendInlineText(li, itemText);
        list.appendChild(li);
        return;
      }

      list = null;
      if (!paragraph) {
        paragraph = document.createElement('p');
        paragraph.className = 'ut-ai-rich-p';
        container.appendChild(paragraph);
      } else {
        paragraph.appendChild(document.createTextNode(' '));
      }
      appendInlineText(paragraph, line);
    });

    if (animate) animateWords(container);
  }

  // Cada palabra aparece con un retardo corto y acumulado (máximo 1,4 s en total)
  function animateWords(root) {
    let index = 0;
    const walk = node => {
      Array.from(node.childNodes).forEach(child => {
        if (child.nodeType === Node.TEXT_NODE) {
          const frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach(piece => {
            if (!piece) return;
            if (/^\s+$/.test(piece)) {
              frag.appendChild(document.createTextNode(piece));
              return;
            }
            const span = document.createElement('span');
            span.className = 'ut-ai-word';
            span.style.animationDelay = `${Math.min(index * 18, 1400)}ms`;
            span.textContent = piece;
            index += 1;
            frag.appendChild(span);
          });
          child.replaceWith(frag);
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          walk(child);
        }
      });
    };
    walk(root);
  }

  // ==========================================================
  // Selectores con diseño propio. El <select> original queda oculto y sigue
  // siendo la fuente de datos: su valor y su evento 'change' no cambian.
  // ==========================================================
  function enhanceSelect(select) {
    if (!select || select.dataset.enhanced === '1') return;
    select.dataset.enhanced = '1';

    const wrap = document.createElement('div');
    wrap.className = 'ut-select';
    if (select.classList.contains('w-auto')) wrap.classList.add('ut-select-auto');
    if (select.id === 'ut-ai-user-select') wrap.classList.add('ut-select-end');

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'ut-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-label', select.getAttribute('aria-label') || 'Seleccionar');
    const triggerLabel = document.createElement('span');
    triggerLabel.className = 'ut-select-label';
    const caret = document.createElement('i');
    caret.className = 'bi bi-chevron-down';
    trigger.append(triggerLabel, caret);

    const menu = document.createElement('div');
    menu.className = 'ut-select-menu';
    menu.setAttribute('role', 'listbox');
    menu.hidden = true;

    const syncLabel = () => {
      const opt = select.options[select.selectedIndex];
      triggerLabel.textContent = opt ? opt.textContent : '';
      menu.querySelectorAll('.ut-select-item').forEach(item => {
        const active = item.dataset.value === select.value;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-selected', String(active));
      });
    };

    const closeMenu = () => {
      menu.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
    };
    const openMenu = () => {
      menu.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
    };

    Array.from(select.options).forEach(opt => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'ut-select-item';
      item.setAttribute('role', 'option');
      item.dataset.value = opt.value;
      item.textContent = opt.textContent;
      item.addEventListener('click', () => {
        select.value = opt.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        syncLabel();
        closeMenu();
        trigger.focus();
      });
      menu.appendChild(item);
    });

    trigger.addEventListener('click', () => {
      if (menu.hidden) openMenu();
      else closeMenu();
    });
    wrap.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeMenu();
    });
    document.addEventListener('click', e => {
      if (!wrap.contains(e.target)) closeMenu();
    });

    select.classList.add('ut-select-native');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    select.parentNode.insertBefore(wrap, select);
    wrap.append(trigger, menu, select);
    syncLabel();
    select.addEventListener('change', syncLabel);
  }

  function renderChatMessages() {
    const box = document.getElementById('ut-ai-messages');
    const sendBtn = document.getElementById('ut-ai-send');
    if (!box) return;
    clearNode(box);
    document.querySelectorAll('.ut-ai-chip').forEach(chipBtn => {
      chipBtn.disabled = chatState.loading;
    });

    activeMessages().forEach(msg => {
      const isUser = msg.role === 'user';
      const bubble = document.createElement('div');
      bubble.className = `ut-ai-bubble ${isUser ? 'ut-ai-bubble-user' : 'ut-ai-bubble-bot'}`;
      if (isUser) {
        bubble.textContent = msg.content;
      } else {
        const shouldAnimate = !msg.animated;
        msg.animated = true;
        renderRichText(bubble, msg.content, shouldAnimate);
      }
      box.appendChild(bubble);
    });

    if (chatState.mode === 'reserve' && chatState.awaitingConfirmation && !chatState.loading) {
      const confirmBar = document.createElement('div');
      confirmBar.className = 'ut-ai-confirm-bar';

      const btnConfirm = document.createElement('button');
      btnConfirm.type = 'button';
      btnConfirm.className = 'btn btn-ut-dark btn-sm rounded-pill px-3';
      btnConfirm.textContent = 'Confirmar';
      btnConfirm.addEventListener('click', () => sendChatMessage('Sí, confirmo'));

      const btnChange = document.createElement('button');
      btnChange.type = 'button';
      btnChange.className = 'btn btn-outline-secondary btn-sm rounded-pill px-3';
      btnChange.textContent = 'Cambiar';
      btnChange.addEventListener('click', () => sendChatMessage('Quiero cambiar la fecha, hora o servicio'));

      confirmBar.append(btnConfirm, btnChange);
      box.appendChild(confirmBar);
    }

    if (chatState.loading) {
      const typing = document.createElement('div');
      typing.className = 'ut-ai-typing';
      typing.setAttribute('aria-label', 'El asistente está escribiendo');
      for (let i = 0; i < 3; i += 1) {
        const dot = document.createElement('span');
        dot.className = 'ut-ai-dot';
        typing.appendChild(dot);
      }
      const label = document.createElement('span');
      label.className = 'ms-1';
      label.textContent = 'Escribiendo...';
      typing.appendChild(label);
      box.appendChild(typing);
    }

    if (sendBtn) sendBtn.disabled = chatState.loading;
    box.scrollTop = box.scrollHeight;
  }

  function activeMessages() {
    return chatState.mode === 'discover' ? discoverState.messages : chatState.messages;
  }

  function sendFromCurrentMode(text) {
    if (chatState.mode === 'discover') {
      sendDiscoverMessage(text);
    } else {
      sendChatMessage(text);
    }
  }

  function setChatMode(mode) {
    chatState.mode = mode;
    document.querySelectorAll('.ut-ai-mode-btn').forEach(btn => {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    const ctx = document.querySelector('.ut-ai-context-bar');
    if (ctx) ctx.classList.toggle('d-none', mode === 'discover');
    const input = document.getElementById('ut-ai-input');
    if (input) {
      input.placeholder = mode === 'discover'
        ? 'Ej. ¿Cuál me conviene por precio?'
        : 'Ej. ¿Cuánto cuesta el corte?';
    }
    renderChips();
    renderChatMessages();
  }

  function renderChips() {
    const row = document.getElementById('ut-ai-chips');
    if (!row) return;
    clearNode(row);
    const list = chatState.mode === 'discover' ? DISCOVER_CHIPS : QUICK_CHIPS;
    list.forEach(chip => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ut-ai-chip';
      btn.dataset.chip = chip.id;
      btn.textContent = chip.label;
      btn.addEventListener('click', () => {
        if (!chatState.loading) sendFromCurrentMode(chip.message);
      });
      row.appendChild(btn);
    });
  }

  async function sendDiscoverMessage(text) {
    discoverState.messages.push({ role: 'user', content: text });
    chatState.loading = true;
    renderChatMessages();

    try {
      const data = await apiFetch('/api/ai/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: discoverState.messages.slice(-20).map(m => ({ role: m.role, content: m.content }))
        })
      });
      discoverState.messages.push({ role: 'assistant', content: data.reply || 'Listo.' });
    } catch (err) {
      discoverState.messages.push({
        role: 'assistant',
        content: err.message || 'No pude conectarme con el asistente.'
      });
    } finally {
      chatState.loading = false;
      renderChatMessages();
    }
  }

  // Puente temporal: copia la cita creada por la IA a la agenda de la app (localStorage),
  // para que aparezca en "Mis citas" del cliente y en la agenda del dueño.
  function to12hSlot(hhmm) {
    const [h, m] = String(hhmm).split(':').map(Number);
    const suffix = h >= 12 ? 'PM' : 'AM';
    const hour12 = ((h + 11) % 12) + 1;
    return `${String(hour12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${suffix}`;
  }

  function syncAiBookingToAgenda(d) {
    if (!d || !d.businessName) return;
    const shop = (typeof getShopsData === 'function' ? getShopsData() : []).find(s => s.name === d.businessName);
    if (!shop) return;

    const staffList = Array.isArray(shop.staff) ? shop.staff : [];
    const staff = staffList.find(st => st.name === d.barberName) || staffList[0];
    if (!staff) return;

    const session = JSON.parse(localStorage.getItem('urbantime_user_session') || '{}');
    const apts = JSON.parse(localStorage.getItem('urbantime_appointments_db') || '[]');
    apts.unshift({
      id: 'ai-' + (d.appointmentId || Date.now()),
      shopId: shop.id,
      shopName: shop.name,
      clientName: session.name || 'Cliente',
      clientEmail: session.email || '',
      serviceName: d.serviceName,
      duration: d.duration,
      price: d.price,
      staffId: staff.id,
      staffName: staff.name,
      dateStr: d.date,
      timeSlot: to12hSlot(d.time),
      status: 'Confirmada',
      origen: 'asistente-ia'
    });
    localStorage.setItem('urbantime_appointments_db', JSON.stringify(apts));

    if (typeof renderClientAppointments === 'function') renderClientAppointments();
    if (typeof renderOwnerAppointments === 'function') renderOwnerAppointments();
  }

  async function sendChatMessage(text) {
    chatState.messages.push({ role: 'user', content: text });
    chatState.awaitingConfirmation = false;
    chatState.loading = true;
    renderChatMessages();

    const headers = { 'Content-Type': 'application/json' };
    if (chatState.userId) headers['X-User-Id'] = chatState.userId;

    try {
      const data = await apiFetch('/api/ai/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          businessId: chatState.businessId,
          // Solo los últimos mensajes: menos tokens por llamada y el historial nunca supera el límite del servidor
          messages: chatState.messages.slice(-20)
        })
      });
      chatState.messages.push({ role: 'assistant', content: data.reply || 'Listo.' });
      (data.actions || []).forEach(action => {
        if (action.type === 'crear_cita') syncAiBookingToAgenda({ ...action.detalles, appointmentId: action.appointmentId });
      });
      chatState.awaitingConfirmation = Boolean(data.awaitingConfirmation);
    } catch (err) {
      chatState.messages.push({
        role: 'assistant',
        content: err.message || 'No pude conectarme con el servidor de IA en http://localhost:3001.'
      });
    } finally {
      chatState.loading = false;
      renderChatMessages();
    }
  }

  // ==========================================================
  // 2. PESTAÑA "ANALISTA" Y RECUPERACIÓN DE CLIENTES (DUEÑO)
  // ==========================================================
  function mountOwnerAnalystSection() {
    if (ownerAiState.initialized) return;
    const topTabs = document.getElementById('owner-top-tabs');
    const mobilePills = document.getElementById('mobile-owner-pills');
    const container = document.querySelector('#owner-workspace > .container-xxl');
    if (!topTabs || !mobilePills || !container) return;

    ownerAiState.initialized = true;

    // Botón pestaña escritorio
    const deskBtn = document.createElement('button');
    deskBtn.id = 'tab-own-analista';
    deskBtn.type = 'button';
    deskBtn.className = 'btn btn-sm btn-link text-decoration-none text-reset rounded-pill px-3 fw-semibold text-nowrap';
    const deskIcon = document.createElement('i');
    deskIcon.className = 'bi bi-graph-up-arrow me-1';
    deskBtn.append(deskIcon, document.createTextNode('Analista'));
    deskBtn.addEventListener('click', () => window.switchOwnerView('analista'));
    topTabs.appendChild(deskBtn);

    // Botón pill móvil
    const mobBtn = document.createElement('button');
    mobBtn.type = 'button';
    mobBtn.dataset.view = 'analista';
    mobBtn.className = 'btn btn-sm btn-outline-secondary rounded-pill px-3 flex-shrink-0';
    mobBtn.textContent = 'Analista';
    mobBtn.addEventListener('click', () => window.switchOwnerView('analista'));
    mobilePills.appendChild(mobBtn);

    // Contenedor de la vista Analista + Recuperación
    const view = document.createElement('div');
    view.id = 'owner-view-analista';
    view.className = 'd-none';

    // Encabezado y controles
    const controlsCard = document.createElement('div');
    controlsCard.className = 'ut-card p-4 mb-4';
    const controlsRow = document.createElement('div');
    controlsRow.className = 'd-flex flex-wrap align-items-center justify-content-between gap-3';

    const headText = document.createElement('div');
    const h5 = document.createElement('h5');
    h5.className = 'fw-bold fs-6 mb-0';
    h5.textContent = 'Analista de Negocios con IA';
    const sub = document.createElement('small');
    sub.className = 'text-body-secondary';
    sub.textContent = 'Métricas exactas del período e interpretación de Gemini.';
    headText.append(h5, sub);

    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'd-flex flex-wrap align-items-center gap-2';

    const bizSelect = document.createElement('select');
    bizSelect.id = 'ai-owner-biz-select';
    bizSelect.className = 'form-select form-select-sm ut-input-pill w-auto';
    bizSelect.setAttribute('aria-label', 'Negocio a analizar');
    MOCK_BUSINESSES.forEach(b => {
      const opt = document.createElement('option');
      opt.value = b.id;
      opt.textContent = b.name;
      bizSelect.appendChild(opt);
    });

    const periodSelect = document.createElement('select');
    periodSelect.id = 'ai-owner-period-select';
    periodSelect.className = 'form-select form-select-sm ut-input-pill w-auto';
    periodSelect.setAttribute('aria-label', 'Período de análisis');
    [
      { val: '7', label: 'Últimos 7 días' },
      { val: '30', label: 'Últimos 30 días' }
    ].forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.val;
      opt.textContent = p.label;
      if (p.val === '30') opt.selected = true;
      periodSelect.appendChild(opt);
    });

    const refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.id = 'ai-owner-refresh-btn';
    refreshBtn.className = 'btn btn-ut-dark btn-sm';
    refreshBtn.textContent = 'Actualizar análisis';

    actionsWrap.append(bizSelect, periodSelect, refreshBtn);
    enhanceSelect(bizSelect);
    enhanceSelect(periodSelect);
    controlsRow.append(headText, actionsWrap);
    controlsCard.appendChild(controlsRow);

    // Tarjetas KPI exactas
    const kpiRow = document.createElement('div');
    kpiRow.className = 'row g-3 mb-4';
    const kpis = [
      { id: 'ai-kpi-revenue', label: 'Ingresos exactos', icon: 'bi-cash-coin' },
      { id: 'ai-kpi-count', label: 'Número de citas', icon: 'bi-calendar2-check' },
      { id: 'ai-kpi-top-service', label: 'Servicio más solicitado', icon: 'bi-scissors' },
      { id: 'ai-kpi-peak-hour', label: 'Hora pico', icon: 'bi-clock-history' }
    ];
    kpis.forEach(k => {
      const col = document.createElement('div');
      col.className = 'col-6 col-lg-3';
      const card = document.createElement('div');
      card.className = 'ut-card kpi-card h-100';
      const ic = document.createElement('i');
      ic.className = `bi ${k.icon}`;
      const num = document.createElement('div');
      num.id = k.id;
      num.className = 'kpi-num fs-5';
      num.textContent = '—';
      const lbl = document.createElement('small');
      lbl.className = 'text-body-secondary';
      lbl.textContent = k.label;
      card.append(ic, num, lbl);
      col.appendChild(card);
      kpiRow.appendChild(col);
    });

    // Fila detalle: rendimiento por barbero + resumen Gemini
    const mainRow = document.createElement('div');
    mainRow.className = 'row g-4 mb-4';

    const barberCol = document.createElement('div');
    barberCol.className = 'col-lg-5';
    const barberCard = document.createElement('div');
    barberCard.className = 'ut-card p-4 h-100';
    const barberTitle = document.createElement('h6');
    barberTitle.className = 'fw-bold mb-3';
    barberTitle.textContent = 'Rendimiento por barbero';
    const barberList = document.createElement('div');
    barberList.id = 'ai-barber-performance';
    barberList.className = 'vstack gap-2';
    barberCard.append(barberTitle, barberList);
    barberCol.appendChild(barberCard);

    const summaryCol = document.createElement('div');
    summaryCol.className = 'col-lg-7';
    const summaryCard = document.createElement('div');
    summaryCard.className = 'ut-card p-4 h-100';
    const summaryTitle = document.createElement('h6');
    summaryTitle.className = 'fw-bold mb-3';
    summaryTitle.textContent = 'Resumen e interpretación de Gemini';
    const summaryBody = document.createElement('div');
    summaryBody.id = 'ai-insights-summary';
    summaryBody.className = 'text-body-secondary small';
    summaryBody.textContent = 'Pulsa "Actualizar análisis" o abre esta pestaña para consultar el resumen.';
    summaryCard.append(summaryTitle, summaryBody);
    summaryCol.appendChild(summaryCard);

    mainRow.append(barberCol, summaryCol);

    // Sección de Recuperación de Clientes Inactivos
    const recoveryCard = document.createElement('div');
    recoveryCard.className = 'ut-card p-4';

    const recHead = document.createElement('div');
    recHead.className = 'd-flex flex-wrap align-items-center justify-content-between gap-2 mb-3';
    const recTitles = document.createElement('div');
    const recH5 = document.createElement('h5');
    recH5.className = 'fw-bold fs-6 mb-0';
    recH5.textContent = 'Recuperación de clientes inactivos';
    const recSub = document.createElement('small');
    recSub.className = 'text-body-secondary';
    recSub.textContent = 'Genera borradores de WhatsApp para copiar (no envía mensajes automáticos).';
    recTitles.append(recH5, recSub);

    const daysSelect = document.createElement('select');
    daysSelect.id = 'ai-inactive-days-select';
    daysSelect.className = 'form-select form-select-sm ut-input-pill w-auto';
    daysSelect.setAttribute('aria-label', 'Días de inactividad');
    [
      { val: '30', label: 'Sin cita en 30+ días' },
      { val: '60', label: 'Sin cita en 60+ días' }
    ].forEach(d => {
      const opt = document.createElement('option');
      opt.value = d.val;
      opt.textContent = d.label;
      daysSelect.appendChild(opt);
    });

    recHead.append(recTitles, daysSelect);
    enhanceSelect(daysSelect);

    const recGrid = document.createElement('div');
    recGrid.className = 'row g-4';

    const recListCol = document.createElement('div');
    recListCol.className = 'col-12';
    const recList = document.createElement('div');
    recList.id = 'ai-inactive-clients-list';
    recList.className = 'vstack gap-2';
    recListCol.appendChild(recList);

    const recDraftCol = document.createElement('div');
    recDraftCol.className = 'col-12';
    const draftLabel = document.createElement('label');
    draftLabel.htmlFor = 'ai-recovery-draft';
    draftLabel.className = 'form-label small fw-semibold';
    draftLabel.textContent = 'Borrador editable de mensaje';
    const draftTextarea = document.createElement('textarea');
    draftTextarea.id = 'ai-recovery-draft';
    draftTextarea.className = 'form-control rounded-4 mb-2';
    draftTextarea.rows = 5;
    draftTextarea.placeholder = 'Selecciona un cliente inactivo y pulsa "Generar mensaje"...';
    const draftActions = document.createElement('div');
    draftActions.className = 'd-flex align-items-center justify-content-between gap-2';
    const draftStatus = document.createElement('small');
    draftStatus.id = 'ai-recovery-status';
    draftStatus.className = 'text-body-secondary';
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.id = 'ai-copy-draft-btn';
    copyBtn.className = 'btn btn-ut-dark btn-sm';
    copyBtn.textContent = 'Copiar';
    draftActions.append(draftStatus, copyBtn);
    recDraftCol.append(draftLabel, draftTextarea, draftActions);

    recGrid.append(recListCol, recDraftCol);
    recoveryCard.append(recHead, recGrid);

    // Bloque 1: Métricas exactas + Resumen de Gemini
    const block1 = document.createElement('section');
    block1.className = 'mb-4';
    summaryCol.className = 'mt-4';
    block1.append(kpiRow, summaryCol);

    // Bloque 2: Rendimiento del equipo + Alerta de cancelaciones + Horas con menos demanda
    const block2 = document.createElement('section');
    block2.className = 'row g-4 mb-4';
    barberCol.className = 'col-12 col-lg-6';
    const alertCol = document.createElement('div');
    alertCol.className = 'col-12 col-lg-6';
    const alertStack = document.createElement('div');
    alertStack.className = 'vstack gap-4 h-100';

    const cancelCard = document.createElement('div');
    cancelCard.className = 'ut-card p-4';
    const cancelTitle = document.createElement('h6');
    cancelTitle.className = 'fw-bold mb-3';
    cancelTitle.textContent = 'Alerta de cancelaciones';
    const cancelList = document.createElement('div');
    cancelList.id = 'ai-cancellations-list';
    cancelList.className = 'vstack gap-2';
    cancelCard.append(cancelTitle, cancelList);

    const slowCard = document.createElement('div');
    slowCard.className = 'ut-card p-4';
    const slowTitle = document.createElement('h6');
    slowTitle.className = 'fw-bold mb-1';
    slowTitle.textContent = 'Horas con menos demanda';
    const slowSub = document.createElement('small');
    slowSub.className = 'text-body-secondary d-block mb-3';
    slowSub.textContent = 'Franjas con menos citas en el período: útiles para promociones.';
    const slowList = document.createElement('div');
    slowList.id = 'ai-slow-hours';
    slowList.className = 'vstack gap-2';
    slowCard.append(slowTitle, slowSub, slowList);

    alertStack.append(cancelCard, slowCard);
    alertCol.appendChild(alertStack);
    block2.append(barberCol, alertCol);

    // Bloque 3: Recuperación de clientes + Borrador para horas bajas (con Copiar)
    const promoCard = document.createElement('div');
    promoCard.className = 'ut-card p-4 h-100';
    const promoTitle = document.createElement('h6');
    promoTitle.className = 'fw-bold mb-1';
    promoTitle.textContent = 'Borrador para horas bajas';
    const promoSub = document.createElement('small');
    promoSub.className = 'text-body-secondary d-block mb-2';
    promoSub.textContent = 'Invita a reservar en las franjas reales con menos demanda. No envía nada.';
    const promoSlots = document.createElement('div');
    promoSlots.id = 'ai-promo-slots';
    promoSlots.className = 'small text-body-secondary mb-2';
    const promoBtn = document.createElement('button');
    promoBtn.type = 'button';
    promoBtn.id = 'ai-promo-generate-btn';
    promoBtn.className = 'btn btn-outline-secondary btn-sm rounded-pill px-3 mb-3';
    promoBtn.textContent = 'Generar borrador';
    const promoText = document.createElement('textarea');
    promoText.id = 'ai-promo-draft';
    promoText.className = 'form-control rounded-4 mb-2';
    promoText.rows = 6;
    promoText.placeholder = 'Pulsa "Generar borrador" para crear el mensaje.';
    const promoActions = document.createElement('div');
    promoActions.className = 'd-flex align-items-center justify-content-between gap-2';
    const promoStatus = document.createElement('small');
    promoStatus.id = 'ai-promo-status';
    promoStatus.className = 'text-body-secondary';
    const copyPromoBtn = document.createElement('button');
    copyPromoBtn.type = 'button';
    copyPromoBtn.id = 'ai-copy-promo-btn';
    copyPromoBtn.className = 'btn btn-ut-dark btn-sm';
    copyPromoBtn.textContent = 'Copiar';
    promoActions.append(promoStatus, copyPromoBtn);
    promoCard.append(promoTitle, promoSub, promoSlots, promoBtn, promoText, promoActions);

    const recoveryCol = document.createElement('div');
    recoveryCol.className = 'col-12 col-lg-7';
    recoveryCol.appendChild(recoveryCard);
    const promoCol = document.createElement('div');
    promoCol.className = 'col-12 col-lg-5';
    promoCol.appendChild(promoCard);
    const block3 = document.createElement('section');
    block3.className = 'row g-4';
    block3.append(recoveryCol, promoCol);

    view.append(controlsCard, block1, block2, block3);
    container.appendChild(view);

    bizSelect.addEventListener('change', e => {
      ownerAiState.businessId = e.target.value;
      loadAnalystInsights();
      loadInactiveClients();
    });
    periodSelect.addEventListener('change', e => {
      ownerAiState.periodDays = Number(e.target.value);
      loadAnalystInsights();
    });
    refreshBtn.addEventListener('click', () => {
      loadAnalystInsights();
      loadInactiveClients();
    });
    daysSelect.addEventListener('change', e => {
      ownerAiState.inactiveDays = Number(e.target.value);
      loadInactiveClients();
    });
    copyBtn.addEventListener('click', async () => {
      const txt = draftTextarea.value.trim();
      if (!txt) {
        draftStatus.textContent = 'No hay borrador para copiar.';
        return;
      }
      try {
        await navigator.clipboard.writeText(txt);
        draftStatus.textContent = 'Borrador copiado al portapapeles.';
      } catch (_err) {
        draftTextarea.select();
        draftStatus.textContent = 'Selecciona el texto y cópialo manualmente.';
      }
    });

    promoBtn.addEventListener('click', () => generatePromoDraft(promoBtn));
    copyPromoBtn.addEventListener('click', async () => {
      const txt = promoText.value.trim();
      if (!txt) {
        promoStatus.textContent = 'No hay borrador para copiar.';
        return;
      }
      try {
        await navigator.clipboard.writeText(txt);
        promoStatus.textContent = 'Borrador copiado al portapapeles.';
      } catch (_err) {
        promoText.select();
        promoStatus.textContent = 'Selecciona el texto y cópialo manualmente.';
      }
    });

    // Enganchar switchOwnerView sin modificar app.js
    const originalSwitchOwnerView = window.switchOwnerView;
    window.switchOwnerView = function (viewName) {
      if (typeof originalSwitchOwnerView === 'function') {
        originalSwitchOwnerView(viewName);
      }
      const isAnalyst = viewName === 'analista';
      ['resumen', 'agenda', 'equipo', 'servicios', 'horarios'].forEach(v => {
        if (isAnalyst) {
          document.getElementById(`owner-view-${v}`)?.classList.add('d-none');
          const oldBtn = document.getElementById(`tab-own-${v}`);
          if (oldBtn) {
            oldBtn.className = 'btn btn-sm btn-link text-decoration-none text-reset rounded-pill px-3 fw-semibold text-nowrap';
          }
        }
      });

      view.classList.toggle('d-none', !isAnalyst);
      deskBtn.className = isAnalyst
        ? 'btn btn-sm btn-dark rounded-pill px-3 fw-semibold text-nowrap'
        : 'btn btn-sm btn-link text-decoration-none text-reset rounded-pill px-3 fw-semibold text-nowrap';
      mobBtn.className = `btn btn-sm rounded-pill px-3 flex-shrink-0 ${isAnalyst ? 'btn-dark' : 'btn-outline-secondary'}`;

      if (isAnalyst) {
        loadAnalystInsights();
        loadInactiveClients();
      }
    };
  }

  async function loadAnalystInsights() {
    const revEl = document.getElementById('ai-kpi-revenue');
    const countEl = document.getElementById('ai-kpi-count');
    const topEl = document.getElementById('ai-kpi-top-service');
    const peakEl = document.getElementById('ai-kpi-peak-hour');
    const barberList = document.getElementById('ai-barber-performance');
    const summaryEl = document.getElementById('ai-insights-summary');
    const refreshBtn = document.getElementById('ai-owner-refresh-btn');
    if (!revEl || !summaryEl) return;

    clearNode(summaryEl);
    summaryEl.textContent = 'Analizando métricas con Gemini...';
    if (refreshBtn) refreshBtn.disabled = true;

    try {
      const data = await apiFetch('/api/ai/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessId: ownerAiState.businessId,
          periodDays: ownerAiState.periodDays
        })
      });

      const m = data.metrics || {};
      revEl.textContent = formatCOP(m.totalRevenue);
      countEl.textContent = String(m.totalAppointments ?? 0);
      topEl.textContent = m.topService ? `${m.topService.name} (${m.topService.count})` : 'Sin datos';
      peakEl.textContent = m.peakHour ? `${m.peakHour.hour} (${m.peakHour.count})` : 'Sin datos';

      clearNode(barberList);
      const perf = Array.isArray(m.barberPerformance) ? m.barberPerformance : [];
      if (!perf.length) {
        const empty = document.createElement('div');
        empty.className = 'text-body-secondary small';
        empty.textContent = 'Sin citas en este período.';
        barberList.appendChild(empty);
      } else {
        perf.forEach(b => {
          const row = document.createElement('div');
          row.className = 'ut-ai-barber-row';

          const left = document.createElement('div');
          const bName = document.createElement('div');
          bName.className = 'fw-bold small';
          bName.textContent = b.name;
          const bCitas = document.createElement('small');
          bCitas.className = 'text-body-secondary';
          bCitas.textContent = `${b.appointments} citas · ticket prom. ${formatCOP(b.averageTicket ?? 0)}`;
          left.append(bName, bCitas);

          const right = document.createElement('span');
          right.className = 'ut-tag fw-bold';
          right.textContent = formatCOP(b.revenue);

          row.append(left, right);
          barberList.appendChild(row);
        });
      }

      // Alerta de cancelaciones y horas con menos demanda (datos reales del período)
      const cancelEl = document.getElementById('ai-cancellations-list');
      const slowEl = document.getElementById('ai-slow-hours');
      const cStats = m.cancellationStats || { totalCancelled: 0, topCancellers: [] };
      if (cancelEl) {
        clearNode(cancelEl);
        if (!cStats.totalCancelled) {
          const okMsg = document.createElement('div');
          okMsg.className = 'text-body-secondary small';
          okMsg.textContent = 'Sin cancelaciones registradas en este período.';
          cancelEl.appendChild(okMsg);
        } else {
          const totalLine = document.createElement('div');
          totalLine.className = 'fw-bold small';
          totalLine.textContent = `${cStats.totalCancelled} ${cStats.totalCancelled === 1 ? 'cancelación' : 'cancelaciones'} en el período`;
          cancelEl.appendChild(totalLine);
          (cStats.topCancellers || []).forEach(c => {
            const row = document.createElement('div');
            row.className = 'ut-ai-barber-row';
            const nm = document.createElement('div');
            nm.className = 'small';
            nm.textContent = c.name;
            const cnt = document.createElement('span');
            cnt.className = 'ut-tag fw-bold';
            cnt.textContent = String(c.cancellations);
            row.append(nm, cnt);
            cancelEl.appendChild(row);
          });
        }
      }
      if (slowEl) {
        clearNode(slowEl);
        const slots = Array.isArray(m.slowHours) ? m.slowHours : [];
        if (!slots.length) {
          const emptySlots = document.createElement('div');
          emptySlots.className = 'text-body-secondary small';
          emptySlots.textContent = 'Sin datos de horarios en este período.';
          slowEl.appendChild(emptySlots);
        }
        slots.forEach(s => {
          const row = document.createElement('div');
          row.className = 'ut-ai-barber-row';
          const hr = document.createElement('div');
          hr.className = 'small fw-bold';
          const endHour = String(Number(s.hour.slice(0, 2)) + 1).padStart(2, '0');
          hr.textContent = `${s.hour} a ${endHour}:00`;
          const cnt = document.createElement('span');
          cnt.className = 'ut-tag fw-bold';
          cnt.textContent = `${s.count} ${s.count === 1 ? 'cita' : 'citas'}`;
          row.append(hr, cnt);
          slowEl.appendChild(row);
        });
      }

      // Pintar resumen de Gemini usando exclusivamente textContent
      clearNode(summaryEl);
      const lines = String(data.summary || '').split('\n').map(l => l.trim()).filter(Boolean);
      const ul = document.createElement('ul');
      ul.className = 'ut-ai-summary-list';
      lines.forEach(line => {
        const li = document.createElement('li');
        li.textContent = line.replace(/^[-*•]\s*/, '');
        ul.appendChild(li);
      });
      summaryEl.appendChild(ul);
    } catch (err) {
      clearNode(summaryEl);
      summaryEl.textContent = err.message || 'No se pudo cargar el análisis.';
    } finally {
      if (refreshBtn) refreshBtn.disabled = false;
    }
  }

  async function generatePromoDraft(button) {
    const textarea = document.getElementById('ai-promo-draft');
    const status = document.getElementById('ai-promo-status');
    const slotsEl = document.getElementById('ai-promo-slots');
    if (!textarea || !status) return;

    button.disabled = true;
    status.textContent = 'Generando borrador con Gemini...';
    try {
      const data = await apiFetch('/api/ai/promo-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ businessId: ownerAiState.businessId })
      });
      const slots = Array.isArray(data.slowHours) ? data.slowHours : [];
      if (slotsEl) {
        slotsEl.textContent = slots.length ? `Horas consideradas: ${slots.join(' · ')}` : '';
      }
      if (!data.draft) {
        textarea.value = '';
        status.textContent = 'No hay horas bajas registradas en este período.';
        return;
      }
      textarea.value = data.draft;
      status.textContent = data.withinLimit === false
        ? 'Borrador listo (más largo de lo recomendado). Revísalo antes de usarlo.'
        : 'Borrador listo (sin envío automático).';
    } catch (err) {
      status.textContent = err.message || 'No se pudo generar el borrador.';
    } finally {
      button.disabled = false;
    }
  }

  async function loadInactiveClients() {
    const listEl = document.getElementById('ai-inactive-clients-list');
    if (!listEl) return;
    clearNode(listEl);
    const loadingMsg = document.createElement('div');
    loadingMsg.className = 'text-body-secondary small';
    loadingMsg.textContent = 'Cargando clientes inactivos...';
    listEl.appendChild(loadingMsg);

    try {
      const params = new URLSearchParams({
        businessId: ownerAiState.businessId,
        days: String(ownerAiState.inactiveDays)
      });
      const data = await apiFetch(`/api/owner/inactive-clients?${params.toString()}`);
      clearNode(listEl);
      const clients = Array.isArray(data.clients) ? data.clients : [];

      if (!clients.length) {
        const empty = document.createElement('div');
        empty.className = 'text-body-secondary small';
        empty.textContent = 'No hay clientes inactivos en este rango.';
        listEl.appendChild(empty);
        return;
      }

      clients.forEach(c => {
        const item = document.createElement('div');
        item.className = 'ut-ai-client-item';

        const info = document.createElement('div');
        const name = document.createElement('div');
        name.className = 'fw-bold small';
        name.textContent = c.name;
        const detail = document.createElement('small');
        detail.className = 'text-body-secondary d-block';
        detail.textContent = `Último: ${c.lastService} · ${c.lastAppointmentDate} (${c.daysSinceLastVisit} días)`;
        info.append(name, detail);

        const genBtn = document.createElement('button');
        genBtn.type = 'button';
        genBtn.className = 'btn btn-outline-secondary btn-sm rounded-pill px-3';
        genBtn.textContent = 'Generar mensaje';
        genBtn.addEventListener('click', () => generateRecoveryDraft(c.clientId, genBtn));

        item.append(info, genBtn);
        listEl.appendChild(item);
      });
    } catch (err) {
      clearNode(listEl);
      const errEl = document.createElement('div');
      errEl.className = 'text-danger small';
      errEl.textContent = err.message || 'Error al cargar clientes inactivos.';
      listEl.appendChild(errEl);
    }
  }

  async function generateRecoveryDraft(clientId, button) {
    const textarea = document.getElementById('ai-recovery-draft');
    const status = document.getElementById('ai-recovery-status');
    if (!textarea || !status) return;

    button.disabled = true;
    status.textContent = 'Generando borrador con Gemini...';
    try {
      const data = await apiFetch('/api/ai/recovery-message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessId: ownerAiState.businessId,
          clientId
        })
      });
      textarea.value = data.draft || '';
      status.textContent = `Borrador listo para ${data.client?.name || 'el cliente'} (sin envío automático).`;
    } catch (err) {
      status.textContent = err.message || 'No se pudo generar el borrador.';
    } finally {
      button.disabled = false;
    }
  }

  // ==========================================================
  // INICIALIZACIÓN SEGURA
  // ==========================================================
  function init() {
    injectWidgetStylesheet();
    buildChatWidget();
    mountOwnerAnalystSection();

    const dashboard = document.getElementById('dashboard-screen');
    if (dashboard) {
      const observer = new MutationObserver(syncFabVisibility);
      observer.observe(dashboard, { attributes: true, attributeFilter: ['class'] });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
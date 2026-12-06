// =======================================================================
// UrbanTime - Conexión Real de Autenticación con Supabase
// Proyecto conectado: https://fuwfldubylrpdqsreihs.supabase.co
// Habilita Login con Google, Facebook, Apple ID, Correo y Recuperación
// =======================================================================

// 1. URL DE TU PROYECTO SUPABASE (Ya configurada con tu proyecto real):
const SUPABASE_URL = 'https://fuwfldubylrpdqsreihs.supabase.co';

// 2. PEGA AQUÍ TU "anon public" / "Publishable" KEY desde Supabase:
//    Project Settings -> API -> Project API keys -> anon / public
const SUPABASE_ANON_KEY = 'sb_publishable_xVjw2Uobyu1ZVmTVTUZYbQ_4dgIQuA1';

const DEFAULT_AVATAR_URL = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80';

function isSupabaseConfigured() {
  return Boolean(
    window.supabase &&
    SUPABASE_URL &&
    !SUPABASE_URL.includes('TU-PROYECTO') &&
    SUPABASE_ANON_KEY &&
    !SUPABASE_ANON_KEY.includes('TU-ANON-KEY') &&
    SUPABASE_ANON_KEY.trim().length > 20
  );
}

// Inicializar cliente oficial de Supabase solo cuando la Anon Key ya esté pegada
const supabaseClient = isSupabaseConfigured()
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY.trim())
  : null;

function getRedirectUrl() {
  return window.location.origin + window.location.pathname;
}

function translateAuthError(message, provider = '') {
  const msg = String(message || '');
  const lower = msg.toLowerCase();
  if (lower.includes('invalid login credentials')) return 'Correo o contraseña incorrectos.';
  if (lower.includes('email not confirmed')) return 'Debes confirmar tu correo antes de iniciar sesión.';
  if (lower.includes('user already registered')) return 'Este correo ya está registrado. Intenta iniciar sesión.';
  if (lower.includes('password should be at least')) return 'La contraseña debe tener al menos 6 caracteres.';
  if (lower.includes('provider is not enabled') || lower.includes('unsupported provider')) {
    return provider
      ? `El inicio con ${provider} aún no está activado en Supabase (Authentication → Providers).`
      : 'Este proveedor aún no está activado en Supabase.';
  }
  return msg || 'Ocurrió un error al autenticar.';
}

async function buildSessionFromSupabaseUser(user, accessToken, fallbackRole = 'cliente') {
  const existing = (() => {
    try { return JSON.parse(localStorage.getItem('urbantime_user_session') || '{}'); }
    catch (_e) { return {}; }
  })();

  let profile = null;
  if (supabaseClient && user?.id) {
    try {
      const { data } = await supabaseClient
        .from('profiles')
        .select('full_name, phone, notes, role, avatar_url')
        .eq('id', user.id)
        .maybeSingle();
      profile = data || null;
    } catch (_e) {
      profile = null;
    }
  }

  const meta = user.user_metadata || {};
  const email = user.email || '';
  const name = profile?.full_name || meta.full_name || meta.name || (email ? email.split('@')[0] : 'Usuario');
  const avatar = profile?.avatar_url || meta.avatar_url || meta.picture || DEFAULT_AVATAR_URL;
  const role = (existing.id === user.id && existing.role) || profile?.role || meta.role || fallbackRole;

  return {
    id: user.id,
    name: name.charAt(0).toUpperCase() + name.slice(1),
    email,
    role,
    provider: user.app_metadata?.provider || 'email',
    avatar,
    phone: profile?.phone || existing.phone || '',
    notes: profile?.notes || existing.notes || '',
    token: accessToken
  };
}

/**
 * Iniciar sesión real con Google, Facebook o Apple
 * @param {'google' | 'facebook' | 'apple'} provider
 */
async function loginRealOAuth(provider) {
  if (!supabaseClient) {
    console.warn("Supabase no está configurado aún. Ejecutando modo simulación...");
    return;
  }

  if (window.location.protocol === 'file:') {
    showToast("Abre la app con Live Server (http://127.0.0.1:5500) para usar Google/Facebook/Apple", "error");
    return;
  }

  const options = {
    redirectTo: getRedirectUrl()
  };

  if (provider === 'google') {
    options.queryParams = {
      access_type: 'offline',
      prompt: 'consent'
    };
  } else if (provider === 'facebook') {
    options.scopes = 'email,public_profile';
  }

  const { error } = await supabaseClient.auth.signInWithOAuth({
    provider,
    options
  });

  if (error) {
    showToast(translateAuthError(error.message, provider), 'error');
  }
}

/**
 * Iniciar sesión o registrarse con Correo y Contraseña
 */
async function authRealEmail(email, password, isRegister, role, fullName) {
  if (!supabaseClient) return null;

  const submitBtn = document.getElementById('submit-auth-btn');
  const originalHTML = submitBtn ? submitBtn.innerHTML : '';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span>${isRegister ? 'Creando cuenta...' : 'Ingresando...'}</span>`;
  }

  try {
    if (isRegister) {
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: getRedirectUrl(),
          data: {
            full_name: fullName,
            role: role || 'cliente'
          }
        }
      });

      if (error) {
        showToast(translateAuthError(error.message), 'error');
        return null;
      }

      if (data?.session && data?.user) {
        showToast("¡Cuenta creada! Bienvenido a UrbanTime", "success");
        const sessionPayload = await buildSessionFromSupabaseUser(data.user, data.session.access_token, role);
        saveSessionAndEnter(sessionPayload, false);
      } else {
        showToast("¡Cuenta creada! Revisa tu correo para confirmar tu acceso.", "success");
      }
      return data;
    }

    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      showToast(translateAuthError(error.message), 'error');
      return null;
    }

    showToast("¡Bienvenido a UrbanTime!", "success");
    const sessionPayload = await buildSessionFromSupabaseUser(data.user, data.session.access_token, role);
    saveSessionAndEnter(sessionPayload, false);
    return data;
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalHTML;
    }
  }
}

/**
 * Enviar correo real de recuperación de contraseña
 */
async function resetPasswordReal(email) {
  if (!supabaseClient) return false;
  const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
    redirectTo: getRedirectUrl()
  });
  if (error) {
    showToast(translateAuthError(error.message), 'error');
    return false;
  }
  showToast(`Enlace de recuperación enviado a ${email}`, "success");
  return true;
}

function closeResetPasswordModal() {
  document.getElementById('reset-password-modal')?.classList.add('hidden');
}

async function handleUpdatePasswordSubmit(event) {
  event.preventDefault();
  if (!supabaseClient) return;
  const newPassword = document.getElementById('new-password-input')?.value || '';
  const { error } = await supabaseClient.auth.updateUser({ password: newPassword });
  if (error) {
    showToast(translateAuthError(error.message), 'error');
    return;
  }
  closeResetPasswordModal();
  showToast("¡Contraseña actualizada con éxito!", "success");
}

/**
 * Guardar cambios de perfil o rol en public.profiles
 */
async function syncProfileReal(updates) {
  if (!supabaseClient) return;
  try {
    const { data: userData } = await supabaseClient.auth.getUser();
    const userId = userData?.user?.id;
    if (!userId) return;

    const payload = { updated_at: new Date().toISOString() };
    if (updates.name !== undefined) payload.full_name = updates.name;
    if (updates.phone !== undefined) payload.phone = updates.phone;
    if (updates.notes !== undefined) payload.notes = updates.notes;
    if (updates.role !== undefined) payload.role = updates.role;

    await supabaseClient.from('profiles').update(payload).eq('id', userId);
  } catch (err) {
    console.warn("No se pudo sincronizar el perfil en Supabase:", err?.message || err);
  }
}

/**
 * Cerrar sesión real en Supabase
 */
async function logoutReal() {
  if (!supabaseClient) return;
  try {
    await supabaseClient.auth.signOut();
  } catch (err) {
    console.warn("Error cerrando sesión en Supabase:", err?.message || err);
  }
}

function cleanAuthUrlParams() {
  if (!window.history?.replaceState) return;
  const cleanUrl = window.location.pathname;
  window.history.replaceState({}, document.title, cleanUrl);
}

/**
 * Escuchar cambios de sesión después de que el DOM y app.js hayan cargado
 */
window.addEventListener('DOMContentLoaded', () => {
  // Mostrar errores si el usuario canceló o falló la redirección OAuth
  const searchParams = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const oauthError = searchParams.get('error') || hashParams.get('error');
  const oauthDesc = searchParams.get('error_description') || hashParams.get('error_description');
  if (oauthError || oauthDesc) {
    const isCancel = String(oauthError).toLowerCase() === 'access_denied';
    showToast(isCancel ? 'Inicio de sesión cancelado.' : (oauthDesc || 'No se pudo completar el inicio de sesión.'), 'error');
    cleanAuthUrlParams();
  }

  if (!supabaseClient) return;

  let handlingAuthEvent = false;

  supabaseClient.auth.onAuthStateChange(async (event, session) => {
    if (event === 'PASSWORD_RECOVERY') {
      document.getElementById('reset-password-modal')?.classList.remove('hidden');
      if (window.lucide) window.lucide.createIcons();
      return;
    }

    if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && session?.user && !handlingAuthEvent) {
      handlingAuthEvent = true;
      try {
        const existing = (() => {
          try { return JSON.parse(localStorage.getItem('urbantime_user_session') || '{}'); }
          catch (_e) { return {}; }
        })();
        const alreadyInWorkspace = Boolean(
          existing.id === session.user.id &&
          (existing.role === 'cliente' || existing.role === 'negocio')
        );

        const sessionPayload = await buildSessionFromSupabaseUser(
          session.user,
          session.access_token,
          existing.role || 'cliente'
        );
        saveSessionAndEnter(sessionPayload, alreadyInWorkspace);

        if (/[?#&](code|access_token|refresh_token)=/i.test(window.location.search + window.location.hash)) {
          cleanAuthUrlParams();
        }
      } finally {
        setTimeout(() => { handlingAuthEvent = false; }, 1000);
      }
    }
  });
});

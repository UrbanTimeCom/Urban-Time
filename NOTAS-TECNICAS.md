# Notas Técnicas — Hallazgos en Código Existente (Fuera de Alcance)

Este documento registra aspectos detectados en los archivos preexistentes de UrbanTime durante la integración del módulo de IA. No fueron modificados por regla de alcance.

1. **Tailwind Play CDN en producción ([index.html](file:///c:/Users/juanc/OneDrive/Documentos/Urban-Time/index.html#L9))**:
   - El login usa `https://cdn.tailwindcss.com` en tiempo de ejecución, lo que observa mutaciones del DOM y compila clases en el navegador. Conviene migrarlo a un build estático de Tailwind en una fase posterior.

2. **Accesibilidad de zoom en viewport ([index.html](file:///c:/Users/juanc/OneDrive/Documentos/Urban-Time/index.html#L5))**:
   - El meta tag incluye `maximum-scale=1.0, user-scalable=no`, lo cual restringe el zoom manual en dispositivos móviles para accesibilidad WCAG.

3. **Persistencia local y autenticación simulada ([supabase-auth.js](file:///c:/Users/juanc/OneDrive/Documentos/Urban-Time/supabase-auth.js), [app.js](file:///c:/Users/juanc/OneDrive/Documentos/Urban-Time/app.js))**:
   - Las credenciales de Supabase siguen como placeholders y los datos principales de locales/citas en el frontend usan `localStorage`.
   - En el backend nuevo (`server/`), el header `X-User-Id` es temporal para esta fase de pruebas; al integrar autenticación real (Supabase/JWT) debe reemplazarse por verificación de token en middleware.

4. **Renderizado HTML en funciones legacy ([app.js](file:///c:/Users/juanc/OneDrive/Documentos/Urban-Time/app.js))**:
   - Aunque las vistas existentes usan `esc(...)`, siguen construyendo plantillas vía `innerHTML`. En una refactorización futura conviene migrarlas a nodos DOM con `textContent`, como ya hace `chat-widget.js`.

# ⚡ UrbanTime - Reserva. Organiza. Crece.
### Plataforma de Turnos Inteligentes para Locales y Servicios

UrbanTime es un sistema de gestión y reserva de turnos en tiempo real, diseñado con una experiencia visual minimalista y de alto impacto, compatible con **Web**, **Android** e **iOS**.

---

## 🎨 Especificaciones de Diseño del Mockup
- **Hero Izquierdo**: Paisaje alpino crepuscular entre nubes, atmósfera envolvente con degradados sutiles, métricas en vivo (*24/7 Disponible*, *100% Privado*, *Tiempo Real*) y carrusel de indicadores.
- **Card de Autenticación**:
  - Fondo ambiental suave con iluminación radial lavanda/hielo.
  - Botón principal de **Google Sign-In** con branding oficial.
  - Inputs con iconos minimalistas (*correo* y *contraseña* con revelador de clave).
  - Botón de acción **"Iniciar Sesión →"** con el degradado azul-índigo del mockup.
  - Botones secundarios de **Facebook** y **Apple ID**.
  - Enlaces de recuperación y registro.
- **100% Responsivo Nativo**: Sin barras de emulación ni selectores manuales; la interfaz detecta la pantalla y se adapta fluidamente tanto a pantallas gigantes como a teléfonos móviles.

---

## 📁 Archivos del Proyecto
- 📄 `index.html`: Aplicación lista para producción.
- 🎨 `styles.css`: Estilos, degradados exactos y efectos visuales.
- ⚙️ `app.js`: Manejo de autenticación, roles, formulario y persistencia de sesión.
- 📱 `Mobile-Expo-Template.tsx`: Código fuente nativo en React Native / Expo.
- 🔌 `supabase-firebase-config.js`: Integración de base de datos y OAuth backend.
- 📖 `CAPACITOR-GUIDE.md`: Guía para compilar a APK de Android y Xcode de iOS.

---

## 🤖 Módulo de Inteligencia Artificial (Google Gemini)

### 1. Requisitos e instalación
- Node.js **20+**
- Instalar dependencias del backend:
```bash
cd server
npm install
```

### 2. Clave de Gemini y variables de entorno
1. Copia `server/.env.example` a `server/.env`:
   ```env
   PORT=3001
   GEMINI_MODEL=gemini-3.6-flash
   GEMINI_API_KEY=TU_CLAVE_AQUI
   ALLOWED_ORIGIN=http://localhost:5500,http://127.0.0.1:5500,http://localhost:3000,http://127.0.0.1:3000,http://localhost:8080,http://127.0.0.1:8080
   ```
2. **Nunca** coloques `GEMINI_API_KEY` en el frontend ni la subas al repositorio (`.gitignore` excluye `server/.env`).

### 3. Ejecución en local
1. Inicia el backend:
   ```bash
   cd server
   npm start
   ```
   El servidor queda escuchando en `http://localhost:3001`.
2. Sirve el frontend estático en un puerto local (por ejemplo con Live Server en `http://127.0.0.1:5500` o `npx serve .`) y abre `index.html`.
3. Corre las pruebas unitarias y de integración del backend:
   ```bash
   cd server
   npm test
   ```

### 4. Cómo cambiar de modelo Gemini
El nombre del modelo está centralizado en una única constante (`GEMINI_MODEL`) en `server/src/config.js` y puede sobreescribirse desde `server/.env`:
```env
GEMINI_MODEL=gemini-3.6-flash
```

### 5. Reemplazar `MockDataProvider` por `PostgresDataProvider`
Toda la lógica de disponibilidad, citas, métricas y clientes inactivos pasa por la interfaz `DataProvider` (`server/src/data/DataProvider.js`):
1. Crea `server/src/data/PostgresDataProvider.js` extendiendo `DataProvider` e implementando los 8 métodos (`getBusinessInfo`, `getAvailability`, `createAppointment`, `listAppointments`, `cancelAppointment`, `rescheduleAppointment`, `getBusinessMetrics`, `getInactiveClients`).
2. En `server/src/app.js` (o `server/src/index.js`), pasa `dataProvider: new PostgresDataProvider(pool)` a `createApp({ dataProvider })`. Las rutas y herramientas de Gemini no requieren cambios.
3. **Autenticación futura:** En esta fase el backend usa el header simulado `X-User-Id` para identificar al cliente. Al conectar autenticación real (JWT/Supabase), reemplaza la lectura de `req.header('X-User-Id')` por un middleware que verifique el token y asigne `req.user.id`.

### 6. Lista de pruebas manuales
1. **Precio e información del local:** Abre el botón flotante **Asistente IA**, escribe `"¿cuánto cuesta el corte?"` y verifica que responda usando `info_negocio` con precio en COP.
2. **Disponibilidad real por duración:** Pregunta por horarios para un servicio largo (ej. `"Combo Full"` de 60 min) mañana con `"Carlos"` y confirma que bloquea franjas que se crucen con citas existentes.
3. **Confirmación obligatoria antes de crear/cancelar/reprogramar:** Pide agendar una cita; verifica que muestre resumen (servicio, barbero, fecha, hora, precio) junto a los botones **Confirmar** y **Cambiar**, y que no cree la cita hasta confirmar.
4. **Aislamiento entre usuarios:** Con `user-2` seleccionado, intenta cancelar una cita de `user-1` (ej. `apt-119`); el backend rechaza con error de permiso y no la cancela.
5. **Modo sin sesión:** Selecciona `Sin sesión (solo consulta)` (`X-User-Id` vacío); confirma que responde preguntas de precios y disponibilidad, pero rechaza crear/listar/cancelar/reprogramar citas.
6. **Analista de negocios:** Entra como prestador de servicio → pestaña **Analista**, cambia entre 7 y 30 días y verifica que las cifras exactas de las tarjetas coincidan con el resumen de Gemini sin datos inventados.
7. **Recuperación de clientes:** En la misma pestaña **Analista**, alterna entre `30+ días` y `60+ días`, pulsa **Generar mensaje**, edita el borrador y usa **Copiar** (confirmando que no envía ningún mensaje automáticamente).
8. **Seguridad y diseño responsive/oscuro:** Verifica que la clave de Gemini no aparezca en ningún `.js`/`.html`/`.css` del frontend, prueba en anchos `375px`, `768px` y `1440px` sin scroll horizontal y alterna entre modo claro y oscuro.


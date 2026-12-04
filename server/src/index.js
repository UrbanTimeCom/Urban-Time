import { PORT, GEMINI_MODEL } from './config.js';
import { createApp } from './app.js';

const app = createApp();

app.listen(PORT, () => {
  console.log(`UrbanTime AI Server escuchando en http://localhost:${PORT} (modelo: ${GEMINI_MODEL})`);
});

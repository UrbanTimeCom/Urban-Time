import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { ALLOWED_ORIGINS } from './config.js';
import { MockDataProvider } from './data/MockDataProvider.js';
import { createGeminiClient } from './ai/geminiClient.js';
import { createAiRouter } from './routes/ai.js';
import { createOwnerRouter } from './routes/owner.js';

function isLocalOrigin(origin) {
  if (!origin) return true; // Peticiones server-to-server o curl local sin header Origin
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
}

export function createApp({
  dataProvider = new MockDataProvider(),
  geminiClient = createGeminiClient(),
  nowProvider = () => new Date()
} = {}) {
  const app = express();

  app.use(helmet());
  app.use(cors({
    origin(origin, callback) {
      if (isLocalOrigin(origin)) return callback(null, true);
      const err = new Error('Origen no permitido por CORS');
      err.statusCode = 403;
      return callback(err);
    }
  }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, model: geminiClient.model });
  });

  app.use('/api/ai', createAiRouter({ dataProvider, geminiClient, nowProvider }));
  app.use('/api/owner', createOwnerRouter({ dataProvider }));

  app.use((err, _req, res, _next) => {
    const status = err.statusCode || 500;
    const message = status >= 500
      ? (err.message || 'Error interno del servidor')
      : err.message;
    res.status(status).json({ error: message });
  });

  return app;
}

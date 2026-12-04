import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

// Modelo vigente verificado en ai.google.dev compatible con function calling
export const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.6-flash';

export const PORT = Number(process.env.PORT || 3001);
export const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
export const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGIN || '')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);

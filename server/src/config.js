/**
 * 后端运行配置（集中管理，对应前端 src/env/config.js）
 */
import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '..');

function resolveDbFile(dbFile) {
  if (!dbFile) return path.join(serverRoot, 'data', 'pet_adoption.db');
  return path.isAbsolute(dbFile) ? dbFile : path.resolve(serverRoot, dbFile);
}

const config = {
  PORT: Number(process.env.PORT || 3000),
  JWT_SECRET: process.env.JWT_SECRET || 'lucky-koi-local-secret',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  DB_FILE: resolveDbFile(process.env.DB_FILE),
  SEED_DEMO_DATA: process.env.SEED_DEMO_DATA !== 'false',
  SMS_MOCK_CODE: process.env.SMS_MOCK_CODE || '000000',
  AI_DAILY_QUOTA: Number(process.env.AI_DAILY_QUOTA || 20),
  MAX_CONTEXT_TURNS: Number(process.env.MAX_CONTEXT_TURNS || 10),
  MAX_CONTEXT_TOKENS: Number(process.env.MAX_CONTEXT_TOKENS || 4000),
  DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY || '',
  DEEPSEEK_BASE_URL: process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1',
  DEEPSEEK_MODEL: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
  UPLOAD_DIR: path.join(serverRoot, 'uploads'),
  SERVER_ROOT: serverRoot,
};

export default config;

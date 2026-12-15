/**
 * SQLite 数据库层（基于 Node 内置 node:sqlite，零原生依赖）
 * 负责连接、建表、以及各集合的增删改查辅助方法。
 * 嵌套字段（location / photos / aiTags / tags / healthStatus / turns）以 JSON 文本存储。
 */
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import config from './config.js';

fs.mkdirSync(path.dirname(config.DB_FILE), { recursive: true });

const db = new DatabaseSync(config.DB_FILE);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

/** 建表 DDL */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  _id          TEXT PRIMARY KEY,
  openidMP     TEXT,
  openidH5     TEXT,
  openidAPP    TEXT,
  unionid      TEXT,
  mobile       TEXT UNIQUE,
  nickname     TEXT,
  avatar       TEXT DEFAULT '',
  birthday     TEXT DEFAULT '',
  role         TEXT DEFAULT 'user',
  isMinor      INTEGER DEFAULT 0,
  ageVerified  INTEGER DEFAULT 0,
  status       TEXT DEFAULT 'active',
  province     TEXT DEFAULT '',
  city         TEXT DEFAULT '',
  district     TEXT DEFAULT '',
  address      TEXT DEFAULT '',
  bio          TEXT DEFAULT '',
  profile      TEXT DEFAULT '',
  loginCount   INTEGER DEFAULT 0,
  lastLoginAt  INTEGER DEFAULT 0,
  createdAt    INTEGER,
  updatedAt    INTEGER
);
CREATE INDEX IF NOT EXISTS idx_users_openidMP ON users(openidMP);
CREATE INDEX IF NOT EXISTS idx_users_openidH5 ON users(openidH5);
CREATE INDEX IF NOT EXISTS idx_users_openidAPP ON users(openidAPP);

CREATE TABLE IF NOT EXISTS pet_posts (
  _id            TEXT PRIMARY KEY,
  authorId       TEXT,
  species        TEXT,
  breed          TEXT,
  age            REAL,
  gender         TEXT,
  healthStatus   TEXT,
  location       TEXT,
  personality    TEXT DEFAULT '',
  reason         TEXT,
  photos         TEXT,
  status         TEXT,
  aiReviewStatus TEXT,
  aiTags         TEXT,
  summary        TEXT DEFAULT '',
  viewCount      INTEGER DEFAULT 0,
  favoriteCount  INTEGER DEFAULT 0,
  createdAt      INTEGER,
  updatedAt      INTEGER
);
CREATE INDEX IF NOT EXISTS idx_posts_status ON pet_posts(status);
CREATE INDEX IF NOT EXISTS idx_posts_species ON pet_posts(species);
CREATE INDEX IF NOT EXISTS idx_posts_author ON pet_posts(authorId);

CREATE TABLE IF NOT EXISTS science_posts (
  _id        TEXT PRIMARY KEY,
  authorId   TEXT,
  title      TEXT,
  category   TEXT,
  cover      TEXT DEFAULT '',
  content    TEXT,
  summary    TEXT DEFAULT '',
  tags       TEXT,
  views      INTEGER DEFAULT 0,
  status     TEXT,
  createdAt  INTEGER
);
CREATE INDEX IF NOT EXISTS idx_science_status ON science_posts(status);

CREATE TABLE IF NOT EXISTS conversations (
  _id         TEXT PRIMARY KEY,
  postId      TEXT,
  adopterId   TEXT,
  publisherId TEXT,
  status      TEXT,
  createdAt   INTEGER,
  updatedAt   INTEGER
);
CREATE INDEX IF NOT EXISTS idx_conv_post ON conversations(postId);
CREATE INDEX IF NOT EXISTS idx_conv_adopter ON conversations(adopterId);
CREATE INDEX IF NOT EXISTS idx_conv_publisher ON conversations(publisherId);

CREATE TABLE IF NOT EXISTS messages (
  _id             TEXT PRIMARY KEY,
  conversationId  TEXT,
  senderId        TEXT,
  type            TEXT,
  content         TEXT DEFAULT '',
  contactEnc      TEXT DEFAULT '',
  contactType     TEXT DEFAULT '',
  isContactShared INTEGER DEFAULT 0,
  aiFlag          TEXT DEFAULT '',
  createdAt       INTEGER
);
CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(conversationId, createdAt);

CREATE TABLE IF NOT EXISTS notifications (
  _id       TEXT PRIMARY KEY,
  userId    TEXT,
  type      TEXT,
  content   TEXT,
  relatedId TEXT DEFAULT '',
  read      INTEGER DEFAULT 0,
  createdAt INTEGER
);
CREATE INDEX IF NOT EXISTS idx_ntf_user ON notifications(userId);

CREATE TABLE IF NOT EXISTS reports (
  _id        TEXT PRIMARY KEY,
  reporterId TEXT,
  targetType TEXT,
  targetId   TEXT,
  reason     TEXT,
  detail     TEXT DEFAULT '',
  status     TEXT DEFAULT 'pending',
  aiResult   TEXT DEFAULT '',
  handlerId  TEXT DEFAULT '',
  priority   TEXT DEFAULT 'normal',
  createdAt  INTEGER
);
CREATE INDEX IF NOT EXISTS idx_reports_target ON reports(targetType, targetId);

CREATE TABLE IF NOT EXISTS review_records (
  _id        TEXT PRIMARY KEY,
  targetType TEXT,
  targetId   TEXT,
  aiResult   TEXT,
  riskLevel  TEXT,
  reason     TEXT DEFAULT '',
  confidence REAL,
  handlerId  TEXT DEFAULT '',
  decision   TEXT DEFAULT '',
  createdAt  INTEGER
);
CREATE INDEX IF NOT EXISTS idx_review_target ON review_records(targetType, targetId);

CREATE TABLE IF NOT EXISTS favorites (
  _id        TEXT PRIMARY KEY,
  userId     TEXT,
  targetType TEXT,
  targetId   TEXT,
  createdAt  INTEGER
);
CREATE INDEX IF NOT EXISTS idx_fav_user ON favorites(userId);

CREATE TABLE IF NOT EXISTS appeals (
  _id            TEXT PRIMARY KEY,
  userId         TEXT,
  reviewRecordId TEXT DEFAULT '',
  postId         TEXT DEFAULT '',
  reason         TEXT,
  detail         TEXT,
  status         TEXT DEFAULT 'pending',
  handlerId      TEXT DEFAULT '',
  handlerNote    TEXT DEFAULT '',
  createdAt      INTEGER,
  reviewedAt     INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_appeals_user ON appeals(userId);

CREATE TABLE IF NOT EXISTS ai_usage (
  userId TEXT,
  date   TEXT,
  count  INTEGER DEFAULT 0,
  PRIMARY KEY (userId, date)
);

CREATE TABLE IF NOT EXISTS ai_chat_sessions (
  _id       TEXT PRIMARY KEY,
  userId    TEXT,
  turns     TEXT,
  date      TEXT,
  createdAt INTEGER
);
CREATE INDEX IF NOT EXISTS idx_ai_session_user ON ai_chat_sessions(userId);
`;

db.exec(SCHEMA);

/** 存量库迁移：补齐后新增的列（幂等） */
function ensureColumn(table, column, ddl) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
  }
}
ensureColumn('messages', 'contactType', "contactType TEXT DEFAULT ''");

/** 通用行映射：1/0 -> true/false（isMinor/isContactShared/read/ageVerified/isContactShared） */
function mapRow(row) {
  if (!row) return row;
  const r = { ...row };
  if ('isMinor' in r) r.isMinor = !!r.isMinor;
  if ('ageVerified' in r) r.ageVerified = !!r.ageVerified;
  if ('isContactShared' in r) r.isContactShared = !!r.isContactShared;
  if ('read' in r) r.read = !!r.read;
  return r;
}

/** 各集合的简易访问器 */
function makeCollection(table) {
  return {
    all() {
      return db.prepare(`SELECT * FROM ${table}`).all().map(mapRow);
    },
    getById(id) {
      return mapRow(db.prepare(`SELECT * FROM ${table} WHERE _id = ?`).get(id));
    },
    find(predicate) {
      return this.all().filter(predicate);
    },
    findOne(predicate) {
      return this.all().find(predicate) || null;
    },
    insert(doc) {
      const keys = Object.keys(doc);
      const cols = keys.join(', ');
      const placeholders = keys.map(() => '?').join(', ');
      db.prepare(`INSERT INTO ${table} (${cols}) VALUES (${placeholders})`).run(...keys.map((k) => doc[k]));
      return doc;
    },
    update(id, patch) {
      const keys = Object.keys(patch);
      if (!keys.length) return this.getById(id);
      const setClause = keys.map((k) => `${k} = ?`).join(', ');
      db.prepare(`UPDATE ${table} SET ${setClause} WHERE _id = ?`).run(...keys.map((k) => patch[k]), id);
      return this.getById(id);
    },
    remove(id) {
      db.prepare(`DELETE FROM ${table} WHERE _id = ?`).run(id);
    },
  };
}

export const users = makeCollection('users');
export const posts = makeCollection('pet_posts');
export const science = makeCollection('science_posts');
export const conversations = makeCollection('conversations');
export const messages = makeCollection('messages');
export const notifications = makeCollection('notifications');
export const reports = makeCollection('reports');
export const reviewRecords = makeCollection('review_records');
export const favorites = makeCollection('favorites');
export const appeals = makeCollection('appeals');
export const aiSessions = makeCollection('ai_chat_sessions');

export { db };
export default db;

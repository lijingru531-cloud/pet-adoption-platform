/**
 * 后端入口：Express 应用装配与启动
 */
import express from 'express';
import cors from 'cors';
import config from './config.js';
import { errorHandler } from './middleware.js';
import { seedDemoData } from './seed.js';
import routes from './routes.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '4mb' }));
app.use(express.urlencoded({ extended: true }));

// 静态托管上传的图片
app.use('/uploads', express.static(config.UPLOAD_DIR));

// 健康检查
app.get('/', (req, res) => res.json({ code: 0, data: { name: 'pet-adoption-server', status: 'ok' }, message: 'ok' }));

// 业务接口（POST /{functionName}）
app.use('/', routes);

// 统一错误兜底
app.use(errorHandler);

// 幂等种子数据
if (config.SEED_DEMO_DATA) seedDemoData();

app.listen(config.PORT, () => {
  console.log(`[server] 幸运锦鲤后端已启动：http://localhost:${config.PORT}`);
  console.log(`[server] SQLite 数据库：${config.DB_FILE}`);
  console.log(`[server] DeepSeek：${config.DEEPSEEK_API_KEY ? '已配置（AI 走真实模型）' : '未配置（AI 走规则兜底）'}`);
});

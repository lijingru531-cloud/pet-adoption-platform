# 幸运锦鲤 · 宠物领养与互助平台 — 工程说明（SETUP）

> 技术栈：**uniapp（Vue3 + Vite）+ Pinia + uView Plus** ｜ 后端 **Node.js 22 + Express + SQLite（node:sqlite）**
> 当前范围：领养主链路、科普与 AI 问答、会话与联系方式、举报/复核/申诉、个人中心、全局搜索均已实现；地图寻宠（P2）仅占位。

---

## 1. 目录结构（实际）

```
01_宠物领养与互助平台/
├── index.html                  # H5 入口
├── package.json                # 前端脚本与依赖
├── vite.config.js              # Vite + uni 插件；@ -> src
├── vitest.config.js            # 单元测试配置（tests/**/*.test.js）
├── jsconfig.json
├── .env.example                # 前端环境变量模板
├── SETUP.md
├── design/                     # 静态设计原型（prototype-v2.html + assets）
├── docs/                       # PRD、架构设计、时序/类图、演示账号说明
├── src/
│   ├── main.js / App.vue
│   ├── pages.json              # 页面路由 + TabBar + easycom
│   ├── manifest.json
│   ├── env/                    # 运行配置（USE_MOCK / 端点 / 配额）
│   ├── constants/              # 错误码、枚举、物种与品种、演示账号
│   ├── utils/                  # request、auth、crypto、minor、region、upload、format
│   ├── prompts/                # AI 提示词（review / qa / summary）
│   ├── services/               # 后端抽象层：mock.js / cloud.js / index.js / ai.js / deepseek.js
│   ├── api/                    # 业务门面（页面与 store 统一入口）
│   ├── store/                  # Pinia：user / post / conversation / science
│   ├── components/             # post-card、filter-bar、chat-bubble、report-modal 等
│   ├── pages/                  # home / adopt / publish / science / message / mine / search / admin / login
│   ├── styles/ + uni.scss
│   └── static/                 # tabbar 图标、宠物与科普图片
├── server/                     # 本地后端（可选）
│   ├── package.json
│   ├── .env.example
│   ├── src/                    # index.js / routes.js / db.js / seed.js / ai.js / config.js …
│   ├── data/                   # SQLite 数据库（运行时生成）
│   └── uploads/                # 上传图片（运行时生成）
└── tests/                      # Vitest 用例（16 个文件 / 222 个用例）
```

---

## 2. 环境要求

- Node.js **≥ 22.5**（后端使用内置 `node:sqlite`，低版本无法启动）。
- npm（随 Node 安装）。
- 微信小程序调试需微信开发者工具；App 端需 HBuilderX 或云打包。

---

## 3. 安装与启动

### 3.1 前端

```bash
npm install
npm run dev:h5          # http://localhost:5173
```

其他端：

```bash
npm run dev:mp-weixin   # 微信小程序（需在 manifest.json 配置 appid）
npm run dev:app         # App
```

### 3.2 后端（可选，用于真实接口联调）

```bash
cd server
npm install
npm start               # http://localhost:3000
# 开发热重载：npm run dev
```

后端启动时会自动建表并幂等注入演示数据（可通过 `SEED_DEMO_DATA=false` 关闭）。数据库文件默认 `server/data/pet_adoption.db`。

### 3.3 前端切换到本地后端

在项目根目录 `.env.local`（或 `.env`）中设置：

```ini
VITE_USE_MOCK=false
VITE_CLOUD_BASE_URL=http://localhost:3000
```

`src/utils/request.js` 会把接口名拼成 `${CLOUD_BASE_URL}/${函数名}` 发起 `POST`（如 `POST http://localhost:3000/post-list`）。

> 默认（未配置或 `VITE_USE_MOCK=true`）使用 `src/services/mock.js`，数据存浏览器本地存储，无需后端即可完整演示。

---

## 4. 运行模式与优先级

`src/services/index.js` 的选择逻辑：

| 配置 | 数据来源 | AI 来源 |
| --- | --- | --- |
| `USE_MOCK=true`（默认） | Mock（浏览器存储） | 本地规则；若配置了 `VITE_DEEPSEEK_API_KEY` 则优先直连 DeepSeek |
| `USE_MOCK=false` + `CLOUD_BASE_URL` 非空 | 该地址的真实后端 | 后端 `/ai-chat`（后端再决定 DeepSeek 或规则） |
| `USE_MOCK=false` + 无 `CLOUD_BASE_URL` + 有 `VITE_DEEPSEEK_API_KEY` | Mock（本地存储） | 前端直连 DeepSeek |

⚠️ 前端直连会把 API Key 打包进产物，**仅限本地调试**；生产请只配置后端 `DEEPSEEK_API_KEY`。

---

## 5. 环境变量

### 5.1 前端（`.env.local` / `.env`）

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `VITE_USE_MOCK` | `true` | `true`=本地 Mock；`false`=走真实后端或直连 |
| `VITE_CLOUD_BASE_URL` | 空 | 后端统一入口，如 `http://localhost:3000` |
| `VITE_DEEPSEEK_API_KEY` | 空 | 仅本地调试用的前端直连密钥 |
| `VITE_DEEPSEEK_BASE_URL` | `https://api.deepseek.com/v1` | 直连地址 |
| `VITE_DEEPSEEK_MODEL` | `deepseek-chat` | 模型名 |

前端另有固定配置：`AI_DAILY_QUOTA=20`、`MAX_CONTEXT_TURNS=10`、`MAX_CONTEXT_TOKENS=4000`、`MAX_PHOTOS=6`、`MINOR_RESTRICT=true`、`ENABLE_MAP=false`（见 `src/env/config.js`）。

### 5.2 后端（`server/.env`）

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `PORT` | `3000` | 监听端口 |
| `JWT_SECRET` | 本地默认值 | 生产必须替换 |
| `JWT_EXPIRES_IN` | `7d` | Token 有效期 |
| `DB_FILE` | `./data/pet_adoption.db` | SQLite 路径 |
| `SEED_DEMO_DATA` | `true` | 启动时注入演示数据（幂等） |
| `SMS_MOCK_CODE` | `000000` | 演示短信验证码 |
| `AI_DAILY_QUOTA` | `20` | 单用户每日 AI 调用上限 |
| `MAX_CONTEXT_TURNS` / `MAX_CONTEXT_TOKENS` | `10` / `4000` | 问答上下文限制 |
| `DEEPSEEK_API_KEY` | 空 | 留空则 AI 摘要/问答走规则兜底 |
| `DEEPSEEK_BASE_URL` / `DEEPSEEK_MODEL` | DeepSeek 官方 / `deepseek-chat` | 模型配置 |

---

## 6. 演示账号

| 手机号 | 验证码 | 昵称 | 用途 |
| --- | --- | --- | --- |
| 13800001001 | 000000 | 演示·领养人小李 | 浏览筛选、收藏、发起领养、聊天 |
| 13800001002 | 000000 | 演示·送养人小王 | 我的发布、接受/拒绝意向、通知 |

- Mock 环境：登录页「课堂演示账号」一键登录。
- 本地后端环境：登录后绑定上述手机号（验证码 `000000`），后端种子已预置同号账号与业务数据。
- 详见 [docs/演示账号配置说明.md](./docs/演示账号配置说明.md)。

---

## 7. 测试与构建

```bash
npm test                # Vitest：16 个文件、222 个用例
npm run build:h5        # H5 生产构建（输出 dist/build/h5）
npm run build:mp-weixin # 微信小程序构建
npm run build:app       # App 构建
```

测试覆盖：常量、格式化、登录与加密、未成年判断、上传存储、Mock 服务主流程、API 门面、科普、演示账号、边界场景。
后端接口可通过启动 `server` 后直接 `POST` 验证（见第 9 节）。

---

## 8. 已实现 / 未实现边界

**已实现**
- 领养：发布（4 步表单）、列表筛选（物种/品种/年龄/疫苗/绝育）、关键词、详情、收藏、状态管理（待领养/已预定/已领养/已撤下）、举报。
- 会话：发起意向、文字/图片/联系方式消息、接受/拒绝、接受时自动发送加密联系方式、会话列表分「全部/我发起的/我收到的」。
- 科普：发布（自动分类）、分类/标签/搜索、详情、收藏（本地）、AI 问答（配额 20/日、免责声明）。
- 治理：AI 三态文本审核、审核记录、举报复核、申诉处理、通知中心。
- 账号：登录、手机号绑定与合并、资料编辑、未成年按生日拦截。

**未实现（占位）**
- 地图寻宠：`pages/lostpet/index.vue` 未注册路由，`api/lostpet.js` 返回占位；`components/map-picker.vue` 无引用。
- 图片内容审核：`/image-review` 固定返回「待接入」。
- 实时推送、订阅消息、运营报表、真实实名认证、HTTPS/限流/签名防刷。

---

## 9. 常用后端接口（POST）

`auth-login`、`auth-bindMobile`、`auth-profile`、`auth-update`、
`post-create`、`post-list`、`post-detail`、`post-update-status`、`post-favorite`、`post-mine`、`post-favorites`、
`science-create`、`science-list`、`science-detail`、`science-tags`、
`conversation-create`、`conversation-list`、`conversation-detail`、`message-list`、`message-send`、`conversation-decide`、
`notification-list`、`notification-unread`、`notification-read`、
`report-create`、`report-list`、`human-review`、`review-records`、
`appeal-create`、`appeal-list`、`appeal-mine`、`appeal-decide`、
`ai-chat`、`image-review`、`upload`。

统一响应：`{ code, data, msg }`；除登录/列表/详情等公开接口外需 `Authorization: Bearer <token>`。

---

## 10. 常见问题

| 问题 | 处理 |
| --- | --- |
| 端口被占用 | 前端改 `vite.config.js` 的 `server.port`；后端改 `PORT` |
| 想重置后端数据 | 停止服务，删除 `server/data/pet_adoption.db` 后重启，自动重新建表与注入种子 |
| 想重置 Mock 数据 | 清除浏览器站点数据后刷新，演示账号与种子数据自动重建 |
| 页面提示「需先绑定手机号」 | 发布/领养/聊天前需在登录页绑定手机号（验证码 `000000`） |
| 未满 18 岁无法发布 | 资料中填写成年生日，或在后端关闭 `MINOR_RESTRICT` 验证流程 |
| H5 页面空白/一直 loading | 检查 `VITE_CLOUD_BASE_URL` 是否可达；Mock 模式下确认未被误设为 `USE_MOCK=false` |

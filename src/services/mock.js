/**
 * 本地 Mock 后端（离线演示 / 无云端连接时使用）
 *
 * 通过 uni 本地存储模拟云端数据库与函数，接口契约与 cloud.js 完全一致。
 * 切换真实云端：services/index.js 根据 ENV.USE_MOCK 选择 cloudBackend。
 *
 * 所有方法统一返回 { code, data, message }（架构设计 8.2）。
 */
import { collection, storage } from './storage';
import { genId, reviewText, reviewImages, generateSummary } from './ai';
import { ERROR_CODE, ERROR_MESSAGE, ok, fail } from '@/constants/errorCode';
import {
  POST_STATUS,
  AI_REVIEW_STATUS,
  CONVERSATION_STATUS,
  MESSAGE_TYPE,
  NOTIFICATION_TYPE,
  REPORT_REASON,
  TARGET_TYPE,
  SCIENCE_REVIEW_STATUS,
  SCIENCE_CATEGORY,
} from '@/constants/enum';
import { PLACEHOLDER_COVER } from '@/constants/appInfo';
import { DEMO_ACCOUNTS, getDemoAccount } from '@/constants/demoAccounts';
import { encryptContact } from '@/utils/crypto';

const users = collection('users');
const posts = collection('pet_posts');
const conversations = collection('conversations');
const messages = collection('messages');
const notifications = collection('notifications');
const reports = collection('reports');
const reviewRecords = collection('review_records');
const favorites = collection('favorites');
const appeals = collection('appeals');
const science = collection('science_posts');

/**
 * 科普经验贴主题关键词表（用于按内容自动归类到科普标签）
 */
const SCIENCE_TOPIC_KEYWORDS = {
  [SCIENCE_CATEGORY.FEEDING]: [
    '喂养', '喂食', '猫粮', '狗粮', '换粮', '零食', '罐头', '饮水', '喝水',
    '幼猫', '幼犬', '奶粉', '营养', '挑食', '食欲', '主食', '辅食',
  ],
  [SCIENCE_CATEGORY.HEALTH]: [
    '疫苗', '驱虫', '绝育', '生病', '呕吐', '腹泻', '拉稀', '便秘', '软便',
    '发烧', '感冒', '咳嗽', '皮肤', '耳螨', '口臭', '结石', '手术', '伤口',
    '兽医', '医院', '用药', '真菌', '结石',
  ],
  [SCIENCE_CATEGORY.BEHAVIOR]: [
    '训练', '定点', '排便训练', '咬人', '乱叫', '应激', '社交', '习惯',
    '服从', '牵引', '乱尿', '拆家', '焦虑', '打闹', '适应',
  ],
  [SCIENCE_CATEGORY.ADOPTION]: [
    '领养', '收养', '送养', '救助', '回访', '协议', '接回家', '新家', '磨合期',
  ],
};

/**
 * 按标题+正文的主题关键词推断科普分类
 * @param {string} text 标题与正文拼接文本
 * @returns {{ category: string, confident: boolean }} confident=false 表示分类不明确
 */
export function classifyScienceTopic(text = '') {
  const t = String(text);
  let best = SCIENCE_CATEGORY.OTHER;
  let bestScore = 0;
  let tied = false;

  Object.keys(SCIENCE_TOPIC_KEYWORDS).forEach((cat) => {
    const score = SCIENCE_TOPIC_KEYWORDS[cat].reduce(
      (n, w) => n + (t.includes(w) ? 1 : 0),
      0,
    );
    if (score > bestScore) {
      bestScore = score;
      best = cat;
      tied = false;
    } else if (score === bestScore && score > 0) {
      tied = true;
    }
  });

  // 无任何主题词命中视为分类不明确
  if (bestScore === 0) return { category: SCIENCE_CATEGORY.OTHER, confident: false };
  return { category: best, confident: !tied };
}

/** 当前登录用户（token 即 userId，Mock 简化） */
function currentUser() {
  const uid = storage.get('token', '');
  if (!uid) return null;
  return users.getById(uid);
}

/** 通知：写入并默认未读 */
function pushNotification({ userId, type, content, relatedId = '' }) {
  if (!userId) return;
  notifications.insert({
    _id: genId('ntf'),
    userId,
    type,
    content,
    relatedId,
    read: false,
    createdAt: Date.now(),
  });
}

/** 写入审核记录（可审计，US-08 AC2） */
function writeReviewRecord({ targetType, targetId, aiResult, riskLevel, reason, confidence, handlerId = 'ai', decision = '' }) {
  return reviewRecords.insert({
    _id: genId('rev'),
    targetType,
    targetId,
    aiResult,
    riskLevel,
    reason,
    confidence,
    handlerId,
    decision,
    createdAt: Date.now(),
  });
}

const mockBackend = {
  // ===================== 账号与登录 =====================
  auth: {
    /**
     * 微信三端登录 + 建号（手机号合并逻辑占位）
     * @param {{platform:string, code:string, userInfo?:object}} param0
     */
    async login({ platform = 'MP', code = '', userInfo = {} }) {
      // Mock：code 视为 openid 来源；首次用平台 openid 字段建号，否则复用
      const openidField = platform === 'MP' ? 'openidMP' : platform === 'H5' ? 'openidH5' : 'openidAPP';
      const openid = code || `mock_${platform}_${Date.now()}`;
      let user = users.findOne((u) => u[openidField] === openid);
      if (!user) {
        user = {
          _id: genId('u'),
          [openidField]: openid,
          nickname: userInfo.nickName || `用户${openid.slice(-4)}`,
          avatar: userInfo.avatarUrl || '',
          mobile: '',
          birthday: '',
          role: 'user',
          isMinor: false,
          ageVerified: false,
          status: 'active',
          loginCount: 0,
          lastLoginAt: 0,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        users.insert(user);
      } else {
        // 老用户：如果本次传了更完整的昵称/头像，自动更新
        const patch = {};
        if (userInfo.nickName && userInfo.nickName !== '微信用户' && user.nickname === '微信用户') {
          patch.nickname = userInfo.nickName;
        }
        if (userInfo.avatarUrl && !user.avatar) {
          patch.avatar = userInfo.avatarUrl;
        }
        patch.loginCount = (user.loginCount || 0) + 1;
        patch.lastLoginAt = Date.now();
        patch.updatedAt = Date.now();
        user = users.update(user._id, patch);
      }

      // 自动根据 birthday 计算 isMinor
      if (user.birthday) {
        const b = new Date(user.birthday);
        if (!Number.isNaN(b.getTime())) {
          const now = new Date();
          let age = now.getFullYear() - b.getFullYear();
          const m = now.getMonth() - b.getMonth();
          if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age -= 1;
          if (user.isMinor !== age < 18) {
            user = users.update(user._id, { isMinor: age < 18, updatedAt: Date.now() });
          }
        }
      }

      storage.set('token', user._id);
      storage.set('user', user);
      return ok({ token: user._id, user, needBindMobile: !user.mobile });
    },

    /** 手机号绑定兜底（账号主键打通三端，Q4） */
    async bindMobile({ mobile, smsCode = '000000' }) {
      const user = currentUser();
      if (!user) return fail(ERROR_CODE.UNAUTHORIZED);
      // Mock：验证码固定 000000 通过；真实由短信服务校验
      if (!/^1\d{10}$/.test(mobile)) return fail(ERROR_CODE.INVALID_PARAM, '手机号格式不正确');
      const sameMobile = users.findOne((u) => u.mobile === mobile && u._id !== user._id);
      if (sameMobile) {
        // 合并账号（以手机号为主键）
        user.mobile = mobile;
        user.unionid = sameMobile.unionid || user.unionid;
        users.update(user._id, { mobile, unionid: user.unionid, updatedAt: Date.now() });
        // 简单合并：将另一账号的帖子归属到本账号（演示）
        posts.find((p) => p.authorId === sameMobile._id).forEach((p) => posts.update(p._id, { authorId: user._id }));
        users.remove(sameMobile._id);
      } else {
        users.update(user._id, { mobile, updatedAt: Date.now() });
      }
      const updated = users.getById(user._id);
      storage.set('user', updated);
      return ok({ user: updated });
    },

    async getProfile() {
      const user = currentUser();
      if (!user) return fail(ERROR_CODE.UNAUTHORIZED);
      return ok(user);
    },

    async updateProfile(patch = {}) {
      const user = currentUser();
      if (!user) return fail(ERROR_CODE.UNAUTHORIZED);
      const allowed = ['nickname', 'avatar', 'birthday', 'province', 'city', 'district', 'address', 'bio'];
      const next = {};
      allowed.forEach((k) => {
        if (patch[k] !== undefined) next[k] = patch[k];
      });
      // 保存 birthday 后自动计算 isMinor
      if (next.birthday !== undefined) {
        const b = new Date(next.birthday);
        if (!Number.isNaN(b.getTime())) {
          const now = new Date();
          let age = now.getFullYear() - b.getFullYear();
          const m = now.getMonth() - b.getMonth();
          if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age -= 1;
          next.isMinor = age < 18;
        } else if (!next.birthday) {
          // 清空 birthday 时重置为未成年（保守策略）
          next.isMinor = true;
        }
      }
      next.updatedAt = Date.now();
      const updated = users.update(user._id, next);
      storage.set('user', updated);
      return ok(updated);
    },
  },

  // ===================== 领养帖 =====================
  post: {
    /**
     * 发布待领养帖（触发 AI 实时审核，D1）
     */
    async create(payload = {}) {
      const user = currentUser();
      if (!user) return fail(ERROR_CODE.UNAUTHORIZED);
      if (!user.mobile) return fail(ERROR_CODE.FORBIDDEN, '请先绑定手机号后再发布');
      // 必填校验
      const required = ['species', 'breed', 'age', 'gender', 'healthStatus', 'location', 'reason'];
      for (const k of required) {
        if (payload[k] === undefined || payload[k] === null || payload[k] === '') {
          return fail(ERROR_CODE.INVALID_PARAM, `缺少必填项：${k}`);
        }
      }
      if (!Array.isArray(payload.photos) || payload.photos.length === 0) {
        return fail(ERROR_CODE.INVALID_PARAM, '请至少上传 1 张宠物照片');
      }

      const post = {
        _id: genId('post'),
        authorId: user._id,
        species: payload.species,
        breed: payload.breed,
        age: Number(payload.age),
        gender: payload.gender,
        healthStatus: payload.healthStatus,
        location: payload.location,
        personality: payload.personality || '',
        reason: payload.reason,
        photos: payload.photos,
        status: POST_STATUS.PENDING,
        aiReviewStatus: AI_REVIEW_STATUS.PENDING,
        aiTags: [],
        summary: '',
        viewCount: 0,
        favoriteCount: 0,
        createdAt: Date.now(),
      };
      posts.insert(post);

      // 触发 AI 文本审核（D1）
      const text = `${post.breed} ${post.personality} ${post.reason}`;
      const review = await reviewText({ targetType: TARGET_TYPE.POST, targetId: post._id, text });
      const r = review.data;
      writeReviewRecord({ targetType: TARGET_TYPE.POST, targetId: post._id, ...r });

      if (r.aiResult === 'block') {
        const updated = posts.update(post._id, {
          aiReviewStatus: AI_REVIEW_STATUS.BLOCKED,
          status: POST_STATUS.TAKEN_DOWN,
        });
        pushNotification({
          userId: user._id,
          type: NOTIFICATION_TYPE.SYSTEM,
          content: `您的帖子因「${r.reason}」未通过审核已被拦截，可修改后重新发布或申诉。`,
          relatedId: post._id,
        });
        return ok({ postId: post._id, aiReviewStatus: AI_REVIEW_STATUS.BLOCKED, post: updated });
      }
      if (r.aiResult === 'review') {
        const updated = posts.update(post._id, { aiReviewStatus: AI_REVIEW_STATUS.REVIEW });
        return ok({ postId: post._id, aiReviewStatus: AI_REVIEW_STATUS.REVIEW, post: updated });
      }
      // 通过：生成摘要/标签（D3），帖子转为待领养
      const sum = await generateSummary(text);
      const updated = posts.update(post._id, {
        aiReviewStatus: AI_REVIEW_STATUS.PASS,
        status: POST_STATUS.ADOPTABLE,
        summary: sum.data.summary,
        aiTags: sum.data.tags,
      });
      return ok({ postId: post._id, aiReviewStatus: AI_REVIEW_STATUS.PASS, post: updated });
    },

    /**
     * 列表（游客可见：仅 status=adoptable 且 aiReviewStatus=pass）
     * @param {{filter?:object, keyword?:string, page?:number}} param0
     */
    async list({ filter = {}, keyword = '', page = 1 } = {}) {
      let list = posts.all().filter(
        (p) => p.status === POST_STATUS.ADOPTABLE && p.aiReviewStatus === AI_REVIEW_STATUS.PASS
      );
      // 筛选
      if (filter.species) list = list.filter((p) => p.species === filter.species);
      if (filter.breed) list = list.filter((p) => p.breed === filter.breed);
      if (filter.gender) list = list.filter((p) => p.gender === filter.gender);
      // 疫苗 / 绝育筛选：现有数据只记录正向标签，缺失标签时否与未知均可命中。
      const hasTag = (p, tag) => (p.healthStatus || []).includes(tag);
      if (filter.vaccination === 'yes') list = list.filter((p) => hasTag(p, 'vaccinated'));
      else if (['no', 'unknown'].includes(filter.vaccination)) list = list.filter((p) => !hasTag(p, 'vaccinated'));
      if (filter.neutering === 'yes') list = list.filter((p) => hasTag(p, 'neutered'));
      else if (['no', 'unknown'].includes(filter.neutering)) list = list.filter((p) => !hasTag(p, 'neutered'));
      if (filter.city) list = list.filter((p) => (p.location || {}).city === filter.city);
      if (filter.ageMax != null) list = list.filter((p) => Number(p.age) <= Number(filter.ageMax));
      if (filter.ageMin != null) list = list.filter((p) => Number(p.age) >= Number(filter.ageMin));
      // 关键词（品种/城市/性格/摘要）
      if (keyword) {
        const kw = keyword.toLowerCase();
        list = list.filter((p) =>
          [p.breed, p.summary, p.personality, (p.location || {}).city]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(kw)
        );
      }
      list.sort((a, b) => b.createdAt - a.createdAt);
      const pageSize = 10;
      const total = list.length;
      const paged = list.slice((page - 1) * pageSize, page * pageSize);
      return ok({ list: paged, total, page, pageSize });
    },

    /** 详情（联系方式不返回，隐私合规） */
    async detail(postId) {
      const post = posts.getById(postId);
      if (!post) return fail(ERROR_CODE.NOT_FOUND);
      posts.update(postId, { viewCount: (post.viewCount || 0) + 1 });
      const author = users.getById(post.authorId);
      const { ...safePost } = post;
      delete safePost.contactEnc;
      return ok({ ...safePost, author: author ? { _id: author._id, nickname: author.nickname, avatar: author.avatar } : null });
    },

    /** 帖子状态管理（撤下/重新上架/预定/领养，A6） */
    async changeStatus(postId, status) {
      const user = currentUser();
      const post = posts.getById(postId);
      if (!post) return fail(ERROR_CODE.NOT_FOUND);
      if (user && post.authorId !== user._id) return fail(ERROR_CODE.FORBIDDEN, '仅发帖人可管理状态');
      const allowed = [POST_STATUS.ADOPTABLE, POST_STATUS.RESERVED, POST_STATUS.ADOPTED, POST_STATUS.TAKEN_DOWN];
      if (!allowed.includes(status)) return fail(ERROR_CODE.INVALID_PARAM, '非法状态');
      // 已领养仅可标记一次
      if (status === POST_STATUS.ADOPTED && post.status === POST_STATUS.ADOPTED) {
        return fail(ERROR_CODE.INVALID_PARAM, '该帖子已标记为领养，不可重复标记');
      }
      const updated = posts.update(postId, { status, updatedAt: Date.now() });
      return ok(updated);
    },

    /** 收藏/取消（A7） */
    async toggleFavorite(postId) {
      const user = currentUser();
      if (!user) return fail(ERROR_CODE.UNAUTHORIZED);
      const exist = favorites.findOne((f) => f.userId === user._id && f.targetId === postId);
      let favorited;
      if (exist) {
        favorites.remove(exist._id);
        favorited = false;
      } else {
        favorites.insert({ _id: genId('fav'), userId: user._id, targetType: 'post', targetId: postId, createdAt: Date.now() });
        favorited = true;
      }
      const post = posts.getById(postId);
      if (post) posts.update(postId, { favoriteCount: Math.max(0, (post.favoriteCount || 0) + (favorited ? 1 : -1)) });
      return ok({ favorited });
    },

    /** 我的发布 */
    async myPosts() {
      const user = currentUser();
      if (!user) return fail(ERROR_CODE.UNAUTHORIZED);
      const list = posts.all().filter((p) => p.authorId === user._id).sort((a, b) => b.createdAt - a.createdAt);
      return ok(list);
    },

    /** 我的收藏 */
    async myFavorites() {
      const user = currentUser();
      if (!user) return fail(ERROR_CODE.UNAUTHORIZED);
      const ids = favorites.find((f) => f.userId === user._id).map((f) => f.targetId);
      const list = posts.all().filter((p) => ids.includes(p._id));
      return ok(list);
    },
  },

  // ===================== 科普帖（B1/B2/B3/D3） =====================
  science: {
    /**
     * 发布科普帖（触发 AI 实时文本审核，D1/D2）
     * 合规通过：生成摘要/标签（D3），状态置 pass（公开可见）；
     * 疑似：转人工（review）；违规：拦截（blocked）+ 通知作者。
     */
    async create(payload = {}) {
      const user = currentUser();
      if (!user) return fail(ERROR_CODE.UNAUTHORIZED);
      if (!user.mobile) return fail(ERROR_CODE.FORBIDDEN, '请先绑定手机号后再发布');
      // 必填校验
      const required = ['title', 'content'];
      for (const k of required) {
        if (!payload[k]) return fail(ERROR_CODE.INVALID_PARAM, `缺少必填项：${k}`);
      }
      // 分类：优先采用显式指定且合法的分类，否则按内容主题自动归类
      let category = payload.category;
      let classified = true;
      if (category) {
        if (!Object.values(SCIENCE_CATEGORY).includes(category)) {
          return fail(ERROR_CODE.INVALID_PARAM, '科普分类不合法');
        }
      } else {
        const inferred = classifyScienceTopic(`${payload.title}\n${payload.content}`);
        category = inferred.category;
        classified = inferred.confident;
      }
      const meta = { category, classified };

      const post = {
        _id: genId('sci'),
        authorId: user._id,
        title: payload.title,
        category,
        cover: payload.cover || PLACEHOLDER_COVER,
        content: payload.content,
        summary: '',
        tags: [],
        views: 0,
        status: SCIENCE_REVIEW_STATUS.PENDING,
        createdAt: Date.now(),
      };
      science.insert(post);

      // 触发 AI 文本审核（D1/D2）
      const text = `${payload.title}\n${payload.content}`;
      const review = await reviewText({ targetType: TARGET_TYPE.SCIENCE, targetId: post._id, text });
      const r = review.data;
      writeReviewRecord({ targetType: TARGET_TYPE.SCIENCE, targetId: post._id, ...r });

      if (r.aiResult === 'block') {
        const updated = science.update(post._id, { status: SCIENCE_REVIEW_STATUS.BLOCKED });
        pushNotification({
          userId: user._id,
          type: NOTIFICATION_TYPE.SYSTEM,
          content: `您的科普帖因「${r.reason}」未通过审核已被拦截，可修改后重新发布或申诉。`,
          relatedId: post._id,
        });
        return ok({ postId: post._id, status: SCIENCE_REVIEW_STATUS.BLOCKED, ...meta, post: updated });
      }
      if (r.aiResult === 'review') {
        const updated = science.update(post._id, { status: SCIENCE_REVIEW_STATUS.REVIEW });
        return ok({ postId: post._id, status: SCIENCE_REVIEW_STATUS.REVIEW, ...meta, post: updated });
      }
      // 通过：生成摘要/标签（D3）
      const sum = await generateSummary(text);
      const updated = science.update(post._id, {
        status: SCIENCE_REVIEW_STATUS.PASS,
        summary: sum.data.summary,
        tags: sum.data.tags,
      });
      return ok({ postId: post._id, status: SCIENCE_REVIEW_STATUS.PASS, ...meta, post: updated });
    },

    /**
     * 公开列表（仅 status=pass 可见）
     * @param {{filter?:object, keyword?:string, tag?:string, page?:number}} param0
     */
    async list({ filter = {}, keyword = '', tag = '', page = 1 } = {}) {
      let list = science.all().filter((p) => p.status === SCIENCE_REVIEW_STATUS.PASS);
      if (filter.category) list = list.filter((p) => p.category === filter.category);
      if (tag) list = list.filter((p) => (p.tags || []).includes(tag));
      if (keyword) {
        const kw = keyword.toLowerCase();
        list = list.filter((p) =>
          [p.title, p.summary, p.content, (p.tags || []).join(' ')]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(kw)
        );
      }
      list.sort((a, b) => b.createdAt - a.createdAt);
      const pageSize = 10;
      const total = list.length;
      const paged = list
        .slice((page - 1) * pageSize, page * pageSize)
        .map((p) => {
          const a = users.getById(p.authorId);
          return {
            ...p,
            author: a ? { _id: a._id, nickname: a.nickname, avatar: a.avatar } : null,
          };
        });
      return ok({ list: paged, total, page, pageSize });
    },

    /** 热门标签聚合（供列表筛选，最多 12 个） */
    async tags() {
      const list = science.all().filter((p) => p.status === SCIENCE_REVIEW_STATUS.PASS);
      const map = {};
      list.forEach((p) => (p.tags || []).forEach((t) => { map[t] = (map[t] || 0) + 1; }));
      const arr = Object.keys(map)
        .map((t) => ({ tag: t, count: map[t] }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 12);
      return ok(arr);
    },

    /** 详情（浏览量 +1，返回作者信息） */
    async detail(id) {
      const post = science.getById(id);
      if (!post) return fail(ERROR_CODE.NOT_FOUND);
      const updated = science.update(id, { views: (post.views || 0) + 1 });
      const author = users.getById(updated.authorId);
      const { ...safePost } = updated;
      return ok({
        ...safePost,
        author: author ? { _id: author._id, nickname: author.nickname, avatar: author.avatar } : null,
      });
    },
  },

  // ===================== 会话 / 消息 =====================
  conversation: {
    /** 发起领养意向，创建会话（A4） */
    async create({ postId }) {
      const user = currentUser();
      if (!user) return fail(ERROR_CODE.UNAUTHORIZED);
      const post = posts.getById(postId);
      if (!post) return fail(ERROR_CODE.NOT_FOUND);
      if (post.authorId === user._id) return fail(ERROR_CODE.FORBIDDEN, '不能对自己发布的帖子发起领养');
      // 已存在则复用
      const exist = conversations.findOne(
        (c) => c.postId === postId && c.adopterId === user._id && c.publisherId === post.authorId
      );
      if (exist) return ok({ conversationId: exist._id, existed: true });

      const conv = conversations.insert({
        _id: genId('conv'),
        postId,
        adopterId: user._id,
        publisherId: post.authorId,
        status: CONVERSATION_STATUS.ACTIVE,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      // 自动追加「领养意向卡」消息
      messages.insert({
        _id: genId('msg'),
        conversationId: conv._id,
        senderId: user._id,
        type: MESSAGE_TYPE.INTENT,
        content: '我对该宠物有领养意向，希望能进一步了解～',
        contactEnc: '',
        isContactShared: false,
        aiFlag: '',
        createdAt: Date.now(),
      });
      // 通知发帖人
      pushNotification({
        userId: post.authorId,
        type: NOTIFICATION_TYPE.INTENT,
        content: `有人对您的帖子「${post.breed}」发起领养意向`,
        relatedId: conv._id,
      });
      return ok({ conversationId: conv._id, existed: false });
    },

    /** 会话列表（当前用户相关的） */
    async list() {
      const user = currentUser();
      if (!user) return fail(ERROR_CODE.UNAUTHORIZED);
      const list = conversations
        .all()
        .filter((c) => c.adopterId === user._id || c.publisherId === user._id)
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((c) => {
          const post = posts.getById(c.postId);
          const peerId = c.adopterId === user._id ? c.publisherId : c.adopterId;
          const peer = users.getById(peerId);
          const last = messages.all().filter((m) => m.conversationId === c._id).sort((a, b) => b.createdAt - a.createdAt)[0];
          return { ...c, post: post ? { _id: post._id, breed: post.breed, photos: post.photos } : null, peer: peer ? { _id: peer._id, nickname: peer.nickname, avatar: peer.avatar } : null, lastMessage: last || null };
        });
      return ok(list);
    },

    async detail(conversationId) {
      const user = currentUser();
      const conv = conversations.getById(conversationId);
      if (!conv) return fail(ERROR_CODE.NOT_FOUND);
      if (user && conv.adopterId !== user._id && conv.publisherId !== user._id) {
        return fail(ERROR_CODE.FORBIDDEN);
      }
      const post = posts.getById(conv.postId);
      return ok({ ...conv, post, isPublisher: user && conv.publisherId === user._id });
    },

    /** 消息列表（仅会话双方可见，含联系方式解密由前端按需触发） */
    async messages(conversationId) {
      const user = currentUser();
      const conv = conversations.getById(conversationId);
      if (!conv) return fail(ERROR_CODE.NOT_FOUND);
      if (user && conv.adopterId !== user._id && conv.publisherId !== user._id) {
        return fail(ERROR_CODE.FORBIDDEN);
      }
      const list = messages.all().filter((m) => m.conversationId === conversationId).sort((a, b) => a.createdAt - b.createdAt);
      return ok(list);
    },

    /**
     * 发送消息（文字/图片/联系方式卡）
     * 联系方式经加密字段 contactEnc 存储，仅双方可见（隐私合规 7.5）
     */
    async sendMessage({ conversationId, type, content = '', contactEnc = '', contactType = '' }) {
      const user = currentUser();
      const conv = conversations.getById(conversationId);
      if (!conv) return fail(ERROR_CODE.NOT_FOUND);
      if (conv.adopterId !== user._id && conv.publisherId !== user._id) return fail(ERROR_CODE.FORBIDDEN);

      const msg = messages.insert({
        _id: genId('msg'),
        conversationId,
        senderId: user._id,
        type,
        content,
        contactEnc,
        contactType,
        isContactShared: type === MESSAGE_TYPE.CONTACT,
        aiFlag: '',
        createdAt: Date.now(),
      });
      conversations.update(conversationId, { updatedAt: Date.now() });
      // 通知对方
      const peerId = conv.adopterId === user._id ? conv.publisherId : conv.adopterId;
      pushNotification({
        userId: peerId,
        type: NOTIFICATION_TYPE.SYSTEM,
        content: type === MESSAGE_TYPE.CONTACT ? '对方已发送联系方式' : '您收到一条新消息',
        relatedId: conversationId,
      });
      return ok({ messageId: msg._id, message: msg });
    },

    /** 发帖人接受 / 拒绝（A5，US-04） */
    async decide({ conversationId, action }) {
      const user = currentUser();
      const conv = conversations.getById(conversationId);
      if (!conv) return fail(ERROR_CODE.NOT_FOUND);
      if (conv.publisherId !== user._id) return fail(ERROR_CODE.FORBIDDEN, '仅发帖人可决定接受/拒绝');
      if (!['accept', 'reject'].includes(action)) return fail(ERROR_CODE.INVALID_PARAM);

      if (action === 'accept') {
        conversations.update(conversationId, { status: CONVERSATION_STATUS.ACCEPTED, updatedAt: Date.now() });
        // 已领养状态仅可标记一次
        const post = posts.getById(conv.postId);
        if (post && post.status !== POST_STATUS.ADOPTED) {
          posts.update(conv.postId, { status: POST_STATUS.ADOPTED });
        }
        messages.insert({
          _id: genId('msg'),
          conversationId,
          senderId: user._id,
          type: MESSAGE_TYPE.SYSTEM,
          content: '发帖人已接受您的领养意向 🎉',
          contactEnc: '',
          isContactShared: false,
          aiFlag: '',
          createdAt: Date.now(),
        });
        // 接受后自动共享发帖人手机号，便于双方沟通（加密存储，仅双方可见）
        if (user.mobile) {
          messages.insert({
            _id: genId('msg'),
            conversationId,
            senderId: user._id,
            type: MESSAGE_TYPE.CONTACT,
            content: user.mobile,
            contactEnc: encryptContact(user.mobile),
            contactType: 'mobile',
            isContactShared: true,
            aiFlag: '',
            createdAt: Date.now(),
          });
          pushNotification({
            userId: conv.adopterId,
            type: NOTIFICATION_TYPE.ACCEPT,
            content: '您的领养意向已被接受！对方已发送联系方式，请进入会话查看。',
            relatedId: conversationId,
          });
        } else {
          pushNotification({
            userId: conv.adopterId,
            type: NOTIFICATION_TYPE.ACCEPT,
            content: '您的领养意向已被接受！',
            relatedId: conversationId,
          });
        }
      } else {
        conversations.update(conversationId, { status: CONVERSATION_STATUS.REJECTED, updatedAt: Date.now() });
        messages.insert({
          _id: genId('msg'),
          conversationId,
          senderId: user._id,
          type: MESSAGE_TYPE.SYSTEM,
          content: '发帖人暂未接受本次领养意向，感谢理解。',
          contactEnc: '',
          isContactShared: false,
          aiFlag: '',
          createdAt: Date.now(),
        });
        pushNotification({
          userId: conv.adopterId,
          type: NOTIFICATION_TYPE.REJECT,
          content: '您的领养意向未被接受',
          relatedId: conversationId,
        });
      }
      return ok({ status: action === 'accept' ? CONVERSATION_STATUS.ACCEPTED : CONVERSATION_STATUS.REJECTED });
    },
  },

  // ===================== 消息中心 =====================
  notification: {
    async list() {
      const user = currentUser();
      if (!user) return fail(ERROR_CODE.UNAUTHORIZED);
      const list = notifications.all().filter((n) => n.userId === user._id).sort((a, b) => b.createdAt - a.createdAt);
      return ok(list);
    },
    async unreadCount() {
      const user = currentUser();
      if (!user) return ok({ count: 0 });
      const count = notifications.all().filter((n) => n.userId === user._id && !n.read).length;
      return ok({ count });
    },
    async markRead(id) {
      const user = currentUser();
      if (!user) return fail(ERROR_CODE.UNAUTHORIZED);
      if (id) {
        const n = notifications.getById(id);
        if (n && n.userId === user._id) notifications.update(id, { read: true });
      } else {
        notifications.all().filter((n) => n.userId === user._id).forEach((n) => notifications.update(n._id, { read: true }));
      }
      return ok({});
    },
  },

  // ===================== 举报 / 复核 =====================
  report: {
    /**
     * 创建举报（A8/E6），进入 AI + 人工复核队列占位
     * E6 科普举报专项：targetType='science' 的举报标记 priority='high' 进入优先队列
     */
    async create({ targetType, targetId, reason, detail = '' }) {
      const user = currentUser();
      if (!user) return fail(ERROR_CODE.UNAUTHORIZED);
      if (!Object.values(REPORT_REASON).includes(reason)) return fail(ERROR_CODE.INVALID_PARAM, '请选择举报原因');
      // E6：科普举报进入优先队列（priority='high'）
      const priority = targetType === 'science' ? 'high' : 'normal';
      const report = reports.insert({
        _id: genId('rep'),
        reporterId: user._id,
        targetType,
        targetId,
        reason,
        detail,
        status: 'pending',
        aiResult: '',
        handlerId: '',
        priority,
        createdAt: Date.now(),
      });
      // AI 复核目标内容（示例：帖子）
      let text = '';
      if (targetType === TARGET_TYPE.POST) {
        const p = posts.getById(targetId);
        if (p) text = `${p.breed} ${p.personality} ${p.reason}`;
      }
      const review = await reviewText({ targetType: 'report', targetId: report._id, text });
      const r = review.data;
      reports.update(report._id, { aiResult: r.aiResult });
      writeReviewRecord({ targetType: 'report', targetId: report._id, ...r });
      // 多次举报自动降权（US-07 AC3）
      const sameCount = reports.all().filter((x) => x.targetType === targetType && x.targetId === targetId).length;
      if ((r.aiResult === 'block' && r.riskLevel === 'high') || sameCount >= 3) {
        if (targetType === TARGET_TYPE.POST) posts.update(targetId, { status: POST_STATUS.TAKEN_DOWN });
      }
      // 通知举报人（已受理，待复核）
      pushNotification({
        userId: user._id,
        type: NOTIFICATION_TYPE.REPORT,
        content: '您的举报已提交，平台将尽快复核（AI + 人工）',
        relatedId: report._id,
      });
      return ok({ reportId: report._id, aiResult: r.aiResult });
    },

    /** 复核队列（运营端，SLA 24h；Mock 返回全部 pending，high 优先） */
    async list() {
      const list = reports.all().filter((r) => r.status === 'pending');
      list.sort((a, b) => {
        if (a.priority === 'high' && b.priority !== 'high') return -1;
        if (b.priority === 'high' && a.priority !== 'high') return 1;
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
      return ok(list);
    },

    /** 人工复核决策（human-review 占位） */
    async decide({ reportId, decision }) {
      const report = reports.getById(reportId);
      if (!report) return fail(ERROR_CODE.NOT_FOUND);
      reports.update(reportId, { status: 'handled', handlerId: 'operator', aiResult: decision });
      writeReviewRecord({ targetType: 'report', targetId: reportId, aiResult: decision, riskLevel: 'medium', reason: '人工复核', handlerId: 'operator', decision });
      // 通知举报人结果
      pushNotification({
        userId: report.reporterId,
        type: NOTIFICATION_TYPE.REPORT,
        content: decision === 'block' ? '您举报的内容经复核已被处理' : '您举报的内容经复核未发现违规',
        relatedId: reportId,
      });
      return ok({ ok: true });
    },
  },

  // ===================== 审核记录查询 =====================
  review: {
    async records(targetType, targetId) {
      const list = reviewRecords.all().filter((r) => r.targetType === targetType && r.targetId === targetId);
      return ok(list);
    },
  },

  // ===================== 误判申诉（S4-F3 / D2） =====================
  appeal: {
    /**
     * 发起申诉
     * @param {{reviewRecordId?:string, postId?:string, reason:string, detail:string}} params
     */
    async create({ reviewRecordId = '', postId = '', reason = '', detail = '' }) {
      const user = currentUser();
      if (!user) return fail(ERROR_CODE.UNAUTHORIZED);
      if (!reason.trim()) return fail(ERROR_CODE.INVALID_PARAM, '请说明申诉原因');
      if (!detail.trim()) return fail(ERROR_CODE.INVALID_PARAM, '请提供详细说明');
      const appeal = appeals.insert({
        _id: genId('apl'),
        userId: user._id,
        reviewRecordId,
        postId,
        reason: reason.trim(),
        detail: detail.trim(),
        status: 'pending', // pending → reviewed → approved / rejected
        handlerId: '',
        handlerNote: '',
        createdAt: Date.now(),
        reviewedAt: 0,
      });
      // 通知运营 & 通知用户已受理
      pushNotification({
        userId: user._id,
        type: 'appeal',
        content: '您的申诉已提交，平台将在 24h 内复核',
        relatedId: appeal._id,
      });
      return ok({ appealId: appeal._id });
    },

    /** 运营端查询全部待处理申诉 */
    async list() {
      const list = appeals.all().sort((a, b) => b.createdAt - a.createdAt);
      return ok(list);
    },

    /** 查询当前用户的申诉列表 */
    async listMine() {
      const user = currentUser();
      if (!user) return fail(ERROR_CODE.UNAUTHORIZED);
      const list = appeals.all().filter((a) => a.userId === user._id).sort((a, b) => b.createdAt - a.createdAt);
      return ok(list);
    },

    /** 运营端决策申诉 */
    async decide({ appealId, decision, note = '' }) {
      const appeal = appeals.getById(appealId);
      if (!appeal) return fail(ERROR_CODE.NOT_FOUND, '申诉不存在');
      if (!['approved', 'rejected'].includes(decision)) return fail(ERROR_CODE.INVALID_PARAM);
      appeals.update(appealId, {
        status: decision,
        handlerId: 'operator',
        handlerNote: note,
        reviewedAt: Date.now(),
      });
      // 通知用户
      pushNotification({
        userId: appeal.userId,
        type: 'appeal',
        content: decision === 'approved' ? '您的申诉已通过，内容已恢复' : `您的申诉未通过：${note || '经复核，内容符合拦截规则'}`,
        relatedId: appealId,
      });
      // 通过时恢复对应帖子状态
      if (decision === 'approved' && appeal.postId) {
        posts.update(appeal.postId, { status: 'adoptable' });
      }
      return ok({ ok: true });
    },
  },

  // ===================== 图片审核（占位） =====================
  imageReview: async (images = []) => reviewImages(images),
};

/** 首次运行注入演示数据（种子帖子 + 演示发帖人），便于离线浏览 */
/** 种子数据本地图片（随包体一起发布，避免外链失效） */
const SEED_ADOPT_IMAGES = {
  post_seed_0: '/static/pets/cat-bsh.jpg',
  post_seed_1: '/static/pets/dog-corgi.jpg',
  post_seed_2: '/static/pets/cat-tabby.jpg',
};
const SEED_SCIENCE_IMAGES = {
  sci_seed_0: '/static/pets/science-feeding_1.jpg',
  sci_seed_1: '/static/pets/science-vet_1.jpg',
  sci_seed_2: '/static/pets/science-vet_1.jpg',
  sci_seed_3: '/static/pets/science-training_1.jpg',
};

/**
 * 注入课堂演示账号及其预置业务数据（幂等）
 *
 * - 演示账号使用固定 openid（三端字段一致），保证多次登录始终命中同一账号；
 * - 预置数据：送养方 3 条公开帖 + 1 条审核中帖、领养方 2 条收藏 / 1 个进行中会话 / 通知；
 * - 已注入且账号存在时直接跳过；删除本地存储键 mock_demo_accounts_v1 可强制重建。
 */
export function seedDemoAccounts() {
  const seeded = storage.get('mock_demo_accounts_v1', false);
  const usersReady = DEMO_ACCOUNTS.every((a) => users.getById(a.userId));
  if (seeded && usersReady) return;

  const now = Date.now();
  const adopter = getDemoAccount('adopter');
  const publisher = getDemoAccount('publisher');

  // 1. 账号（状态正常、无过期时间、无额外权限限制）
  DEMO_ACCOUNTS.forEach((a, i) => {
    const doc = {
      _id: a.userId,
      openidMP: a.openid,
      openidH5: a.openid,
      openidAPP: a.openid,
      nickname: a.nickname,
      avatar: '',
      mobile: a.mobile,
      birthday: '1995-06-18',
      role: a.role,
      isMinor: false,
      ageVerified: true,
      status: 'active',
      profile: '课堂演示账号',
      createdAt: now - 86400000 * (10 + i),
      updatedAt: now,
    };
    if (users.getById(a.userId)) users.update(a.userId, doc);
    else users.insert({ ...doc, loginCount: 0, lastLoginAt: 0 });
  });

  // 2. 送养方的待领养帖（含 1 条审核中，便于演示「我的发布」状态）
  const demoPosts = [
    {
      _id: 'post_demo_1',
      species: 'cat',
      breed: '英国短毛猫',
      age: 8,
      gender: 'female',
      healthStatus: ['vaccinated', 'neutered'],
      location: { city: '深圳', district: '南山区' },
      personality: '温顺亲人，喜欢晒太阳',
      reason: '因工作调动无法继续照料，希望找到负责任的领养家庭。',
      photos: ['/static/pets/cat-bsh.jpg'],
      status: POST_STATUS.ADOPTABLE,
      aiReviewStatus: AI_REVIEW_STATUS.PASS,
      aiTags: ['猫', '疫苗', '绝育'],
      summary: '英国短毛猫·温顺亲人',
      viewCount: 36,
      favoriteCount: 1,
    },
    {
      _id: 'post_demo_2',
      species: 'dog',
      breed: '柯基',
      age: 14,
      gender: 'male',
      healthStatus: ['vaccinated', 'dewormed'],
      location: { city: '广州', district: '天河区' },
      personality: '活泼好动，亲人不怕生',
      reason: '家里空间有限，希望找到有院子或时间充裕的领养人。',
      photos: ['/static/pets/dog-corgi.jpg'],
      status: POST_STATUS.ADOPTABLE,
      aiReviewStatus: AI_REVIEW_STATUS.PASS,
      aiTags: ['狗', '疫苗', '驱虫'],
      summary: '柯基·活泼好动',
      viewCount: 21,
      favoriteCount: 1,
    },
    {
      _id: 'post_demo_3',
      species: 'rabbit',
      breed: '垂耳兔',
      age: 6,
      gender: 'female',
      healthStatus: ['healthy'],
      location: { city: '深圳', district: '福田区' },
      personality: '安静乖巧，爱吃提摩西草',
      reason: '室友对兔毛过敏，只能忍痛送养。',
      photos: [PLACEHOLDER_COVER],
      status: POST_STATUS.ADOPTABLE,
      aiReviewStatus: AI_REVIEW_STATUS.PASS,
      aiTags: ['兔子', '健康'],
      summary: '垂耳兔·安静乖巧',
      viewCount: 12,
      favoriteCount: 0,
    },
    {
      _id: 'post_demo_4',
      species: 'cat',
      breed: '橘猫',
      age: 10,
      gender: 'male',
      healthStatus: ['vaccinated'],
      location: { city: '深圳', district: '宝安区' },
      personality: '贪吃粘人，适应力强',
      reason: '原主人出国，希望给它找个长期陪伴的家庭。',
      photos: ['/static/pets/cat-tabby.jpg'],
      status: POST_STATUS.PENDING,
      aiReviewStatus: AI_REVIEW_STATUS.REVIEW,
      aiTags: [],
      summary: '',
      viewCount: 0,
      favoriteCount: 0,
    },
  ];
  demoPosts.forEach((p, i) => {
    if (posts.getById(p._id)) return;
    posts.insert({
      authorId: publisher.userId,
      ...p,
      createdAt: now - 86400000 * (i + 1),
      updatedAt: now - 86400000 * (i + 1),
    });
  });

  // 3. 领养方收藏
  [
    ['fav_demo_1', 'post_demo_1'],
    ['fav_demo_2', 'post_demo_2'],
  ].forEach(([id, targetId], i) => {
    if (favorites.getById(id)) return;
    favorites.insert({
      _id: id,
      userId: adopter.userId,
      targetType: 'post',
      targetId,
      createdAt: now - 3600000 * (6 + i),
    });
  });

  // 4. 进行中的领养会话 + 聊天记录
  if (!conversations.getById('conv_demo_1')) {
    conversations.insert({
      _id: 'conv_demo_1',
      postId: 'post_demo_1',
      adopterId: adopter.userId,
      publisherId: publisher.userId,
      status: CONVERSATION_STATUS.ACTIVE,
      createdAt: now - 3600000 * 5,
      updatedAt: now - 3600000 * 2,
    });
  }
  const demoMessages = [
    {
      _id: 'msg_demo_1',
      senderId: adopter.userId,
      type: MESSAGE_TYPE.INTENT,
      content: '我对该宠物有领养意向，希望能进一步了解～',
      createdAt: now - 3600000 * 5,
    },
    {
      _id: 'msg_demo_2',
      senderId: publisher.userId,
      type: MESSAGE_TYPE.TEXT,
      content: '你好～猫咪已接种疫苗并绝育，性格很亲人，可以先聊聊你的养宠经验吗？',
      createdAt: now - 3600000 * 4,
    },
    {
      _id: 'msg_demo_3',
      senderId: adopter.userId,
      type: MESSAGE_TYPE.TEXT,
      content: '有的，我之前养过猫，家里已封窗，随时可以安排线下看猫。',
      createdAt: now - 3600000 * 2,
    },
  ];
  demoMessages.forEach((m) => {
    if (messages.getById(m._id)) return;
    messages.insert({
      conversationId: 'conv_demo_1',
      contactEnc: '',
      isContactShared: false,
      aiFlag: '',
      ...m,
    });
  });

  // 5. 消息中心通知
  const demoNotifications = [
    {
      _id: 'ntf_demo_1',
      userId: publisher.userId,
      type: NOTIFICATION_TYPE.INTENT,
      content: '有人对您的帖子「英国短毛猫」发起领养意向',
      relatedId: 'conv_demo_1',
      read: false,
      createdAt: now - 3600000 * 5,
    },
    {
      _id: 'ntf_demo_2',
      userId: publisher.userId,
      type: NOTIFICATION_TYPE.SYSTEM,
      content: '您发布的「柯基」已通过审核，正在公开展示。',
      relatedId: 'post_demo_2',
      read: false,
      createdAt: now - 3600000 * 7,
    },
    {
      _id: 'ntf_demo_3',
      userId: adopter.userId,
      type: NOTIFICATION_TYPE.SYSTEM,
      content: '欢迎使用幸运锦鲤，课堂演示数据已就绪，可直接体验领养流程。',
      relatedId: '',
      read: false,
      createdAt: now - 3600000 * 8,
    },
  ];
  demoNotifications.forEach((n) => {
    if (notifications.getById(n._id)) return;
    notifications.insert(n);
  });

  storage.set('mock_demo_accounts_v1', true);
}

export function seedMockData() {
  if (storage.get('mock_seeded', false)) {
    repairBrokenImages();
    upgradeSeedImages();
    return;
  }
  const author = users.insert({
    _id: 'u_seed_author',
    openidMP: 'seed_openid',
    nickname: '爱心救助站',
    avatar: '',
    mobile: '13800000000',
    role: 'user',
    isMinor: false,
    ageVerified: true,
    status: 'active',
    createdAt: Date.now() - 86400000 * 5,
    updatedAt: Date.now(),
  });
  const samples = [
    {
      species: 'cat',
      breed: '英国短毛猫',
      age: 8,
      gender: 'female',
      healthStatus: ['vaccinated', 'neutered'],
      location: { city: '深圳', district: '南山区' },
      personality: '温顺亲人，喜欢晒太阳',
      reason: '因工作调动无法继续照料，希望找到负责任的领养家庭。',
      photos: ['/static/pets/cat-bsh.jpg'],
    },
    {
      species: 'dog',
      breed: '中华田园犬',
      age: 14,
      gender: 'male',
      healthStatus: ['healthy', 'dewormed'],
      location: { city: '广州', district: '天河区' },
      personality: '聪明忠诚，已学会基本指令',
      reason: '流浪救助犬，已完成疫苗，等待温暖的家。',
      photos: ['/static/pets/dog-corgi.jpg'],
    },
    {
      species: 'cat',
      breed: '橘猫',
      age: 5,
      gender: 'male',
      healthStatus: ['vaccinated'],
      location: { city: '深圳', district: '福田区' },
      personality: '活泼贪吃，适应力强',
      reason: '原主人出国，希望给它找个长期陪伴的家庭。',
      photos: ['/static/pets/cat-tabby.jpg'],
    },
  ];
  samples.forEach((s, i) => {
    posts.insert({
      _id: `post_seed_${i}`,
      authorId: author._id,
      ...s,
      status: POST_STATUS.ADOPTABLE,
      aiReviewStatus: AI_REVIEW_STATUS.PASS,
      aiTags: [s.species === 'cat' ? '猫' : '狗'],
      summary: `${s.breed}·${s.personality}`,
      viewCount: 0,
      favoriteCount: 0,
      createdAt: Date.now() - 86400000 * (i + 1),
    });
  });
  // 科普示例帖（便于离线浏览分类/标签筛选/搜索）
  seedSciencePosts(author._id);
  storage.set('mock_seeded', true);
  repairBrokenImages();
  upgradeSeedImages();
}

/**
 * 修复历史脏数据中的失效图片地址
 *
 * 早期版本的示例数据引用了 /static/mock/*.jpg 与 placekitten/placedog 外链，
 * 前者在仓库中不存在，后者会被浏览器 ORB 策略拦截，因此统一替换为内联占位图。
 * 仅替换已知失效来源，不影响用户自己上传的图片。
 */
function repairBrokenImages() {
  const isBroken = (u) =>
    typeof u === 'string' &&
    (/^\/static\/mock\//.test(u) || /^https?:\/\/(placekitten|placedog)\.com\//i.test(u));

  const fix = (coll, record) => {
    const patch = {};
    if (isBroken(record.cover)) patch.cover = PLACEHOLDER_COVER;
    if (Array.isArray(record.photos) && record.photos.some(isBroken)) {
      patch.photos = record.photos.map((u) => (isBroken(u) ? PLACEHOLDER_COVER : u));
    }
    if (Object.keys(patch).length) coll.update(record._id, patch);
  };

  posts.all().forEach((p) => fix(posts, p));
  science.all().forEach((s) => fix(science, s));
}

/**
 * 一次性升级：把早期种子数据的占位图替换为随包的本地宠物图
 * （仅影响种子记录，用户自己上传的图片不受影响）
 */
function upgradeSeedImages() {
  if (storage.get('mock_seed_images_v2', false)) return;
  Object.entries(SEED_ADOPT_IMAGES).forEach(([id, url]) => {
    if (posts.getById(id)) posts.update(id, { photos: [url] });
  });
  Object.entries(SEED_SCIENCE_IMAGES).forEach(([id, url]) => {
    if (science.getById(id)) science.update(id, { cover: url });
  });
  storage.set('mock_seed_images_v2', true);
}

/** 注入示例科普帖（带 summary/tags/category/views），便于离线浏览与筛选演示 */
function seedSciencePosts(authorId) {
  const samples = [
    {
      title: '幼猫喂养的 5 个常见误区',
      category: SCIENCE_CATEGORY.FEEDING,
      cover: '/static/pets/science-feeding_1.jpg',
      content:
        '很多新手养猫容易踩坑：牛奶不能喂猫（多数猫乳糖不耐）；幼猫建议少量多餐，每日 3-4 次；选择优质猫粮并备足饮水；换粮需 7 天逐步过渡；注意保暖与驱虫。',
      summary: '幼猫喂养常见误区与正确做法',
      tags: ['猫', '喂养', '幼宠'],
      views: 128,
    },
    {
      title: '狗狗疫苗时间表与注意事项',
      category: SCIENCE_CATEGORY.HEALTH,
      cover: '/static/pets/science-vet_1.jpg',
      content:
        '狗狗 6-8 周龄接种第一针，之后每年加强；接种后观察 30 分钟有无过敏反应；未完成疫苗前尽量避免外出与接触陌生犬只。健康护理还需定期驱虫。',
      summary: '犬类疫苗接种时间与护理要点',
      tags: ['狗', '疫苗', '健康'],
      views: 96,
    },
    {
      title: '猫咪绝育的好处与术后护理',
      category: SCIENCE_CATEGORY.HEALTH,
      cover: '/static/pets/science-vet_1.jpg',
      content:
        '绝育可降低生殖疾病与走失风险，建议 6 月龄后由专业兽医评估手术。术后注意伤口护理、佩戴伊丽莎白圈、饮食清淡，并避免剧烈活动。',
      summary: '绝育益处与术后护理指南',
      tags: ['猫', '绝育', '健康'],
      views: 64,
    },
    {
      title: '如何训练狗狗定点排便',
      category: SCIENCE_CATEGORY.BEHAVIOR,
      cover: '/static/pets/science-training_1.jpg',
      content:
        '建立固定排泄点，饭后与睡醒及时带往指定位置；正确行为立即奖励零食与夸奖；出现意外勿打骂，及时清理并消除气味。耐心引导，幼犬更易养成习惯。',
      summary: '定点排便训练方法',
      tags: ['狗', '训练', '行为'],
      views: 52,
    },
  ];
  samples.forEach((s, i) => {
    science.insert({
      _id: `sci_seed_${i}`,
      authorId,
      ...s,
      status: SCIENCE_REVIEW_STATUS.PASS,
      createdAt: Date.now() - 86400000 * (i + 1),
    });
  });
}

export default mockBackend;

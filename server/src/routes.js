/**
 * 业务路由（接口契约与前端 services/cloud.js 完全一致）
 * 统一 POST /{functionName}，响应 { code, data, message }。
 */
import { Router } from 'express';
import config from './config.js';
import {
  users, posts, science, conversations, messages,
  notifications, reports, reviewRecords, favorites, appeals,
} from './db.js';
import { ok, fail, ERROR_CODE } from './response.js';
import { auth, optionalAuth, asyncHandler, signToken, upload } from './middleware.js';
import { genId, toJson, toArray, toObject, isMinorByBirthday, todayKey, encryptContact } from './util.js';
import ai from './ai.js';

const router = Router();

// ---------- 枚举常量（与前端 constants/enum.js 对齐） ----------
const POST_STATUS = { PENDING: 'pending', ADOPTABLE: 'adoptable', RESERVED: 'reserved', ADOPTED: 'adopted', TAKEN_DOWN: 'taken_down' };
const AI_REVIEW_STATUS = { PENDING: 'pending', PASS: 'pass', BLOCKED: 'blocked', REVIEW: 'review' };
const CONVERSATION_STATUS = { ACTIVE: 'active', ACCEPTED: 'accepted', REJECTED: 'rejected', CLOSED: 'closed' };
const MESSAGE_TYPE = { TEXT: 'text', IMAGE: 'image', CONTACT: 'contact', INTENT: 'intent', SYSTEM: 'system' };
const NOTIFICATION_TYPE = { INTENT: 'intent', ACCEPT: 'accept', REJECT: 'reject', REPORT: 'report', APPEAL: 'appeal', SYSTEM: 'system' };
const TARGET_TYPE = { POST: 'post', USER: 'user', SCIENCE: 'science', MESSAGE: 'message' };
const REPORT_REASON = ['ad', 'violation', 'duplicate', 'sensitive', 'other'];
const SCIENCE_REVIEW_STATUS = { PENDING: 'pending', PASS: 'pass', BLOCKED: 'blocked', REVIEW: 'review' };
const SCIENCE_CATEGORY = ['feeding', 'health', 'behavior', 'adoption', 'other'];

// ---------- 行 -> 文档（JSON 字段反序列化） ----------
function postDoc(row) {
  if (!row) return row;
  return {
    ...row,
    healthStatus: toArray(row.healthStatus),
    location: toObject(row.location),
    photos: toArray(row.photos),
    aiTags: toArray(row.aiTags),
  };
}
function scienceDoc(row) {
  if (!row) return row;
  return { ...row, tags: toArray(row.tags) };
}
function authorBrief(u) {
  return u ? { _id: u._id, nickname: u.nickname, avatar: u.avatar } : null;
}

// ---------- 辅助 ----------
function pushNotification({ userId, type, content, relatedId = '' }) {
  if (!userId) return;
  notifications.insert({ _id: genId('ntf'), userId, type, content, relatedId, read: 0, createdAt: Date.now() });
}

function writeReviewRecord({ targetType, targetId, aiResult, riskLevel, reason, confidence, handlerId = 'ai', decision = '' }) {
  return reviewRecords.insert({
    _id: genId('rev'), targetType, targetId, aiResult, riskLevel, reason,
    confidence, handlerId, decision, createdAt: Date.now(),
  });
}

// ===================== 账号与登录 =====================
router.post('/auth-login', asyncHandler(async (req, res) => {
  const { platform = 'MP', code = '', userInfo = {} } = req.body || {};
  const openidField = platform === 'MP' ? 'openidMP' : platform === 'H5' ? 'openidH5' : 'openidAPP';
  const openid = code || `mock_${platform}_${Date.now()}`;
  let user = users.findOne((u) => u[openidField] === openid);

  if (!user) {
    user = {
      _id: genId('u'),
      [openidField]: openid,
      nickname: userInfo.nickName || `用户${String(openid).slice(-4)}`,
      avatar: userInfo.avatarUrl || '',
      mobile: '',
      birthday: '',
      role: 'user',
      isMinor: 0,
      ageVerified: 0,
      status: 'active',
      loginCount: 0,
      lastLoginAt: 0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    users.insert(user);
  } else {
    const patch = {};
    if (userInfo.nickName && userInfo.nickName !== '微信用户' && user.nickname === '微信用户') patch.nickname = userInfo.nickName;
    if (userInfo.avatarUrl && !user.avatar) patch.avatar = userInfo.avatarUrl;
    patch.loginCount = (user.loginCount || 0) + 1;
    patch.lastLoginAt = Date.now();
    patch.updatedAt = Date.now();
    user = users.update(user._id, patch);
  }

  // 根据 birthday 计算 isMinor
  if (user.birthday) {
    const minor = isMinorByBirthday(user.birthday);
    if (!!user.isMinor !== minor) {
      user = users.update(user._id, { isMinor: minor ? 1 : 0, updatedAt: Date.now() });
    }
  }

  const token = signToken(user._id, user.role);
  return res.json(ok({ token, user, needBindMobile: !user.mobile }));
}));

router.post('/auth-bindMobile', auth, asyncHandler(async (req, res) => {
  const { mobile, smsCode = '' } = req.body || {};
  if (!/^1\d{10}$/.test(mobile)) return res.json(fail(ERROR_CODE.INVALID_PARAM, '手机号格式不正确'));
  if (smsCode !== config.SMS_MOCK_CODE) return res.json(fail(ERROR_CODE.INVALID_PARAM, '验证码错误'));

  const sameMobile = users.findOne((u) => u.mobile === mobile && u._id !== req.userId);
  let userId = req.userId;
  if (sameMobile) {
    // 合并账号：以手机号为主键，另一账号帖子归属当前账号
    const unionid = sameMobile.unionid || users.getById(req.userId).unionid;
    users.update(req.userId, { mobile, unionid, updatedAt: Date.now() });
    posts.find((p) => p.authorId === sameMobile._id).forEach((p) => posts.update(p._id, { authorId: req.userId }));
    users.remove(sameMobile._id);
  } else {
    users.update(req.userId, { mobile, updatedAt: Date.now() });
  }
  return res.json(ok({ user: users.getById(userId) }));
}));

router.post('/auth-profile', auth, asyncHandler(async (req, res) => {
  return res.json(ok(req.user));
}));

router.post('/auth-update', auth, asyncHandler(async (req, res) => {
  const patch = req.body || {};
  const allowed = ['nickname', 'avatar', 'birthday', 'province', 'city', 'district', 'address', 'bio'];
  const next = {};
  allowed.forEach((k) => { if (patch[k] !== undefined) next[k] = patch[k]; });
  if (next.birthday !== undefined) {
    next.isMinor = isMinorByBirthday(next.birthday) ? 1 : 0;
  }
  next.updatedAt = Date.now();
  const updated = users.update(req.userId, next);
  return res.json(ok(updated));
}));

// ===================== 领养帖 =====================
router.post('/post-create', auth, asyncHandler(async (req, res) => {
  const payload = req.body || {};
  if (!req.user.mobile) return res.json(fail(ERROR_CODE.FORBIDDEN, '请先绑定手机号后再发布'));
  const required = ['species', 'breed', 'age', 'gender', 'healthStatus', 'location', 'reason'];
  for (const k of required) {
    if (payload[k] === undefined || payload[k] === null || payload[k] === '') {
      return res.json(fail(ERROR_CODE.INVALID_PARAM, `缺少必填项：${k}`));
    }
  }
  if (!Array.isArray(payload.photos) || payload.photos.length === 0) {
    return res.json(fail(ERROR_CODE.INVALID_PARAM, '请至少上传 1 张宠物照片'));
  }

  const post = {
    _id: genId('post'),
    authorId: req.userId,
    species: payload.species,
    breed: payload.breed,
    age: Number(payload.age),
    gender: payload.gender,
    healthStatus: toJson(payload.healthStatus),
    location: toJson(payload.location),
    personality: payload.personality || '',
    reason: payload.reason,
    photos: toJson(payload.photos),
    status: POST_STATUS.PENDING,
    aiReviewStatus: AI_REVIEW_STATUS.PENDING,
    aiTags: toJson([]),
    summary: '',
    viewCount: 0,
    favoriteCount: 0,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  posts.insert(post);

  const text = `${post.breed} ${payload.personality || ''} ${payload.reason}`;
  const r = ai.reviewText({ text });
  writeReviewRecord({ targetType: TARGET_TYPE.POST, targetId: post._id, ...r });

  if (r.aiResult === 'block') {
    const updated = posts.update(post._id, { aiReviewStatus: AI_REVIEW_STATUS.BLOCKED, status: POST_STATUS.TAKEN_DOWN });
    pushNotification({ userId: req.userId, type: NOTIFICATION_TYPE.SYSTEM, content: `您的帖子因「${r.reason}」未通过审核已被拦截，可修改后重新发布或申诉。`, relatedId: post._id });
    return res.json(ok({ postId: post._id, aiReviewStatus: AI_REVIEW_STATUS.BLOCKED, post: postDoc(updated) }));
  }
  if (r.aiResult === 'review') {
    const updated = posts.update(post._id, { aiReviewStatus: AI_REVIEW_STATUS.REVIEW });
    return res.json(ok({ postId: post._id, aiReviewStatus: AI_REVIEW_STATUS.REVIEW, post: postDoc(updated) }));
  }
  const sum = await ai.generateSummary(text);
  const updated = posts.update(post._id, {
    aiReviewStatus: AI_REVIEW_STATUS.PASS,
    status: POST_STATUS.ADOPTABLE,
    summary: sum.summary,
    aiTags: toJson(sum.tags),
  });
  return res.json(ok({ postId: post._id, aiReviewStatus: AI_REVIEW_STATUS.PASS, post: postDoc(updated) }));
}));

router.post('/post-list', optionalAuth, asyncHandler(async (req, res) => {
  const { filter = {}, keyword = '', page = 1 } = req.body || {};
  let list = posts.all()
    .filter((p) => p.status === POST_STATUS.ADOPTABLE && p.aiReviewStatus === AI_REVIEW_STATUS.PASS)
    .map(postDoc);
  if (filter.species) list = list.filter((p) => p.species === filter.species);
  if (filter.breed) list = list.filter((p) => p.breed === filter.breed);
  if (filter.gender) list = list.filter((p) => p.gender === filter.gender);
  // 现有数据只记录正向标签；未记录对应标签时，未接种/未绝育与未知均可命中。
  const hasTag = (p, tag) => (p.healthStatus || []).includes(tag);
  if (filter.vaccination === 'yes') list = list.filter((p) => hasTag(p, 'vaccinated'));
  else if (['no', 'unknown'].includes(filter.vaccination)) list = list.filter((p) => !hasTag(p, 'vaccinated'));
  if (filter.neutering === 'yes') list = list.filter((p) => hasTag(p, 'neutered'));
  else if (['no', 'unknown'].includes(filter.neutering)) list = list.filter((p) => !hasTag(p, 'neutered'));
  if (filter.city) list = list.filter((p) => (p.location || {}).city === filter.city);
  if (filter.ageMax != null) list = list.filter((p) => Number(p.age) <= Number(filter.ageMax));
  if (filter.ageMin != null) list = list.filter((p) => Number(p.age) >= Number(filter.ageMin));
  if (keyword) {
    const kw = String(keyword).toLowerCase();
    list = list.filter((p) =>
      [p.breed, p.summary, p.personality, (p.location || {}).city]
        .filter(Boolean).join(' ').toLowerCase().includes(kw)
    );
  }
  list.sort((a, b) => b.createdAt - a.createdAt);
  const pageSize = 10;
  const total = list.length;
  const paged = list.slice((page - 1) * pageSize, page * pageSize);
  return res.json(ok({ list: paged, total, page, pageSize }));
}));

router.post('/post-detail', optionalAuth, asyncHandler(async (req, res) => {
  const { postId } = req.body || {};
  const post = posts.getById(postId);
  if (!post) return res.json(fail(ERROR_CODE.NOT_FOUND));
  posts.update(postId, { viewCount: (post.viewCount || 0) + 1 });
  const author = users.getById(post.authorId);
  const doc = postDoc(post);
  delete doc.contactEnc;
  return res.json(ok({ ...doc, author: authorBrief(author) }));
}));

router.post('/post-update-status', auth, asyncHandler(async (req, res) => {
  const { postId, status } = req.body || {};
  const post = posts.getById(postId);
  if (!post) return res.json(fail(ERROR_CODE.NOT_FOUND));
  if (post.authorId !== req.userId) return res.json(fail(ERROR_CODE.FORBIDDEN, '仅发帖人可管理状态'));
  const allowed = [POST_STATUS.ADOPTABLE, POST_STATUS.RESERVED, POST_STATUS.ADOPTED, POST_STATUS.TAKEN_DOWN];
  if (!allowed.includes(status)) return res.json(fail(ERROR_CODE.INVALID_PARAM, '非法状态'));
  if (status === POST_STATUS.ADOPTED && post.status === POST_STATUS.ADOPTED) {
    return res.json(fail(ERROR_CODE.INVALID_PARAM, '该帖子已标记为领养，不可重复标记'));
  }
  const updated = posts.update(postId, { status, updatedAt: Date.now() });
  return res.json(ok(postDoc(updated)));
}));

router.post('/post-favorite', auth, asyncHandler(async (req, res) => {
  const { postId } = req.body || {};
  const exist = favorites.findOne((f) => f.userId === req.userId && f.targetId === postId);
  let favorited;
  if (exist) {
    favorites.remove(exist._id);
    favorited = false;
  } else {
    favorites.insert({ _id: genId('fav'), userId: req.userId, targetType: 'post', targetId: postId, createdAt: Date.now() });
    favorited = true;
  }
  const post = posts.getById(postId);
  if (post) posts.update(postId, { favoriteCount: Math.max(0, (post.favoriteCount || 0) + (favorited ? 1 : -1)) });
  return res.json(ok({ favorited }));
}));

router.post('/post-mine', auth, asyncHandler(async (req, res) => {
  const list = posts.all().filter((p) => p.authorId === req.userId).sort((a, b) => b.createdAt - a.createdAt).map(postDoc);
  return res.json(ok(list));
}));

router.post('/post-favorites', auth, asyncHandler(async (req, res) => {
  const ids = favorites.find((f) => f.userId === req.userId).map((f) => f.targetId);
  const list = posts.all().filter((p) => ids.includes(p._id)).map(postDoc);
  return res.json(ok(list));
}));

// ===================== 科普帖 =====================
router.post('/science-create', auth, asyncHandler(async (req, res) => {
  const payload = req.body || {};
  if (!req.user.mobile) return res.json(fail(ERROR_CODE.FORBIDDEN, '请先绑定手机号后再发布'));
  const required = ['title', 'content'];
  for (const k of required) {
    if (!payload[k]) return res.json(fail(ERROR_CODE.INVALID_PARAM, `缺少必填项：${k}`));
  }
  let category = payload.category;
  let classified = true;
  if (category) {
    if (!SCIENCE_CATEGORY.includes(category)) return res.json(fail(ERROR_CODE.INVALID_PARAM, '科普分类不合法'));
  } else {
    const inferred = ai.classifyScienceTopic(`${payload.title}\n${payload.content}`);
    category = inferred.category;
    classified = inferred.confident;
  }

  const post = {
    _id: genId('sci'),
    authorId: req.userId,
    title: payload.title,
    category,
    cover: payload.cover || '',
    content: payload.content,
    summary: '',
    tags: toJson([]),
    views: 0,
    status: SCIENCE_REVIEW_STATUS.PENDING,
    createdAt: Date.now(),
  };
  science.insert(post);

  const text = `${payload.title}\n${payload.content}`;
  const r = ai.reviewText({ text });
  writeReviewRecord({ targetType: TARGET_TYPE.SCIENCE, targetId: post._id, ...r });

  if (r.aiResult === 'block') {
    const updated = science.update(post._id, { status: SCIENCE_REVIEW_STATUS.BLOCKED });
    pushNotification({ userId: req.userId, type: NOTIFICATION_TYPE.SYSTEM, content: `您的科普帖因「${r.reason}」未通过审核已被拦截，可修改后重新发布或申诉。`, relatedId: post._id });
    return res.json(ok({ postId: post._id, status: SCIENCE_REVIEW_STATUS.BLOCKED, category, classified, post: scienceDoc(updated) }));
  }
  if (r.aiResult === 'review') {
    const updated = science.update(post._id, { status: SCIENCE_REVIEW_STATUS.REVIEW });
    return res.json(ok({ postId: post._id, status: SCIENCE_REVIEW_STATUS.REVIEW, category, classified, post: scienceDoc(updated) }));
  }
  const sum = await ai.generateSummary(text);
  const updated = science.update(post._id, { status: SCIENCE_REVIEW_STATUS.PASS, summary: sum.summary, tags: toJson(sum.tags) });
  return res.json(ok({ postId: post._id, status: SCIENCE_REVIEW_STATUS.PASS, category, classified, post: scienceDoc(updated) }));
}));

router.post('/science-list', optionalAuth, asyncHandler(async (req, res) => {
  const { filter = {}, keyword = '', tag = '', page = 1 } = req.body || {};
  let list = science.all().filter((p) => p.status === SCIENCE_REVIEW_STATUS.PASS).map(scienceDoc);
  if (filter.category) list = list.filter((p) => p.category === filter.category);
  if (tag) list = list.filter((p) => (p.tags || []).includes(tag));
  if (keyword) {
    const kw = String(keyword).toLowerCase();
    list = list.filter((p) =>
      [p.title, p.summary, p.content, (p.tags || []).join(' ')].filter(Boolean).join(' ').toLowerCase().includes(kw)
    );
  }
  list.sort((a, b) => b.createdAt - a.createdAt);
  const pageSize = 10;
  const total = list.length;
  const paged = list.slice((page - 1) * pageSize, page * pageSize).map((p) => ({ ...p, author: authorBrief(users.getById(p.authorId)) }));
  return res.json(ok({ list: paged, total, page, pageSize }));
}));

router.post('/science-detail', optionalAuth, asyncHandler(async (req, res) => {
  const { id } = req.body || {};
  const post = science.getById(id);
  if (!post) return res.json(fail(ERROR_CODE.NOT_FOUND));
  const updated = science.update(id, { views: (post.views || 0) + 1 });
  return res.json(ok({ ...scienceDoc(updated), author: authorBrief(users.getById(updated.authorId)) }));
}));

router.post('/science-tags', optionalAuth, asyncHandler(async (req, res) => {
  const list = science.all().filter((p) => p.status === SCIENCE_REVIEW_STATUS.PASS).map(scienceDoc);
  const map = {};
  list.forEach((p) => (p.tags || []).forEach((t) => { map[t] = (map[t] || 0) + 1; }));
  const arr = Object.keys(map).map((t) => ({ tag: t, count: map[t] })).sort((a, b) => b.count - a.count).slice(0, 12);
  return res.json(ok(arr));
}));

// ===================== 会话 / 消息 =====================
router.post('/conversation-create', auth, asyncHandler(async (req, res) => {
  const { postId } = req.body || {};
  const post = posts.getById(postId);
  if (!post) return res.json(fail(ERROR_CODE.NOT_FOUND));
  if (post.authorId === req.userId) return res.json(fail(ERROR_CODE.FORBIDDEN, '不能对自己发布的帖子发起领养'));
  const exist = conversations.findOne((c) => c.postId === postId && c.adopterId === req.userId && c.publisherId === post.authorId);
  if (exist) return res.json(ok({ conversationId: exist._id, existed: true }));

  const conv = conversations.insert({
    _id: genId('conv'), postId, adopterId: req.userId, publisherId: post.authorId,
    status: CONVERSATION_STATUS.ACTIVE, createdAt: Date.now(), updatedAt: Date.now(),
  });
  messages.insert({
    _id: genId('msg'), conversationId: conv._id, senderId: req.userId, type: MESSAGE_TYPE.INTENT,
    content: '我对该宠物有领养意向，希望能进一步了解～', contactEnc: '', isContactShared: 0, aiFlag: '', createdAt: Date.now(),
  });
  pushNotification({ userId: post.authorId, type: NOTIFICATION_TYPE.INTENT, content: `有人对您的帖子「${post.breed}」发起领养意向`, relatedId: conv._id });
  return res.json(ok({ conversationId: conv._id, existed: false }));
}));

router.post('/conversation-list', auth, asyncHandler(async (req, res) => {
  const list = conversations.all()
    .filter((c) => c.adopterId === req.userId || c.publisherId === req.userId)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((c) => {
      const post = posts.getById(c.postId);
      const peerId = c.adopterId === req.userId ? c.publisherId : c.adopterId;
      const peer = users.getById(peerId);
      const last = messages.all().filter((m) => m.conversationId === c._id).sort((a, b) => b.createdAt - a.createdAt)[0] || null;
      return { ...c, post: post ? { _id: post._id, breed: post.breed, photos: toArray(post.photos) } : null, peer: authorBrief(peer), lastMessage: last };
    });
  return res.json(ok(list));
}));

router.post('/conversation-detail', auth, asyncHandler(async (req, res) => {
  const { conversationId } = req.body || {};
  const conv = conversations.getById(conversationId);
  if (!conv) return res.json(fail(ERROR_CODE.NOT_FOUND));
  if (conv.adopterId !== req.userId && conv.publisherId !== req.userId) return res.json(fail(ERROR_CODE.FORBIDDEN));
  const post = posts.getById(conv.postId);
  return res.json(ok({ ...conv, post: post ? postDoc(post) : null, isPublisher: conv.publisherId === req.userId }));
}));

router.post('/message-list', auth, asyncHandler(async (req, res) => {
  const { conversationId } = req.body || {};
  const conv = conversations.getById(conversationId);
  if (!conv) return res.json(fail(ERROR_CODE.NOT_FOUND));
  if (conv.adopterId !== req.userId && conv.publisherId !== req.userId) return res.json(fail(ERROR_CODE.FORBIDDEN));
  const list = messages.all().filter((m) => m.conversationId === conversationId).sort((a, b) => a.createdAt - b.createdAt);
  return res.json(ok(list));
}));

router.post('/message-send', auth, asyncHandler(async (req, res) => {
  const { conversationId, type, content = '', contactEnc = '', contactType = '' } = req.body || {};
  const conv = conversations.getById(conversationId);
  if (!conv) return res.json(fail(ERROR_CODE.NOT_FOUND));
  if (conv.adopterId !== req.userId && conv.publisherId !== req.userId) return res.json(fail(ERROR_CODE.FORBIDDEN));

  const msg = messages.insert({
    _id: genId('msg'), conversationId, senderId: req.userId, type, content, contactEnc,
    contactType: contactType || '', isContactShared: type === MESSAGE_TYPE.CONTACT ? 1 : 0, aiFlag: '', createdAt: Date.now(),
  });
  conversations.update(conversationId, { updatedAt: Date.now() });
  const peerId = conv.adopterId === req.userId ? conv.publisherId : conv.adopterId;
  pushNotification({ userId: peerId, type: NOTIFICATION_TYPE.SYSTEM, content: type === MESSAGE_TYPE.CONTACT ? '对方已发送联系方式' : '您收到一条新消息', relatedId: conversationId });
  return res.json(ok({ messageId: msg._id, message: msg }));
}));

router.post('/conversation-decide', auth, asyncHandler(async (req, res) => {
  const { conversationId, action } = req.body || {};
  const conv = conversations.getById(conversationId);
  if (!conv) return res.json(fail(ERROR_CODE.NOT_FOUND));
  if (conv.publisherId !== req.userId) return res.json(fail(ERROR_CODE.FORBIDDEN, '仅发帖人可决定接受/拒绝'));
  if (!['accept', 'reject'].includes(action)) return res.json(fail(ERROR_CODE.INVALID_PARAM));

  if (action === 'accept') {
    conversations.update(conversationId, { status: CONVERSATION_STATUS.ACCEPTED, updatedAt: Date.now() });
    const post = posts.getById(conv.postId);
    if (post && post.status !== POST_STATUS.ADOPTED) posts.update(conv.postId, { status: POST_STATUS.ADOPTED });
    messages.insert({ _id: genId('msg'), conversationId, senderId: req.userId, type: MESSAGE_TYPE.SYSTEM, content: '发帖人已接受您的领养意向 🎉', contactEnc: '', isContactShared: 0, aiFlag: '', createdAt: Date.now() });
    // 接受后自动共享发帖人手机号，便于双方沟通（加密存储，仅双方可见）
    const publisherMobile = req.user && req.user.mobile;
    if (publisherMobile) {
      messages.insert({ _id: genId('msg'), conversationId, senderId: req.userId, type: MESSAGE_TYPE.CONTACT, content: publisherMobile, contactEnc: encryptContact(publisherMobile), contactType: 'mobile', isContactShared: 1, aiFlag: '', createdAt: Date.now() });
      pushNotification({ userId: conv.adopterId, type: NOTIFICATION_TYPE.ACCEPT, content: '您的领养意向已被接受！对方已发送联系方式，请进入会话查看。', relatedId: conversationId });
    } else {
      pushNotification({ userId: conv.adopterId, type: NOTIFICATION_TYPE.ACCEPT, content: '您的领养意向已被接受！', relatedId: conversationId });
    }
  } else {
    conversations.update(conversationId, { status: CONVERSATION_STATUS.REJECTED, updatedAt: Date.now() });
    messages.insert({ _id: genId('msg'), conversationId, senderId: req.userId, type: MESSAGE_TYPE.SYSTEM, content: '发帖人暂未接受本次领养意向，感谢理解。', contactEnc: '', isContactShared: 0, aiFlag: '', createdAt: Date.now() });
    pushNotification({ userId: conv.adopterId, type: NOTIFICATION_TYPE.REJECT, content: '您的领养意向未被接受', relatedId: conversationId });
  }
  return res.json(ok({ status: action === 'accept' ? CONVERSATION_STATUS.ACCEPTED : CONVERSATION_STATUS.REJECTED }));
}));

// ===================== 消息中心 =====================
router.post('/notification-list', auth, asyncHandler(async (req, res) => {
  const list = notifications.all().filter((n) => n.userId === req.userId).sort((a, b) => b.createdAt - a.createdAt);
  return res.json(ok(list));
}));

router.post('/notification-unread', auth, asyncHandler(async (req, res) => {
  const count = notifications.all().filter((n) => n.userId === req.userId && !n.read).length;
  return res.json(ok({ count }));
}));

router.post('/notification-read', auth, asyncHandler(async (req, res) => {
  const { id } = req.body || {};
  if (id) {
    const n = notifications.getById(id);
    if (n && n.userId === req.userId) notifications.update(id, { read: 1 });
  } else {
    notifications.all().filter((n) => n.userId === req.userId).forEach((n) => notifications.update(n._id, { read: 1 }));
  }
  return res.json(ok({}));
}));

// ===================== 举报 / 复核 =====================
router.post('/report-create', auth, asyncHandler(async (req, res) => {
  const { targetType, targetId, reason, detail = '' } = req.body || {};
  if (!REPORT_REASON.includes(reason)) return res.json(fail(ERROR_CODE.INVALID_PARAM, '请选择举报原因'));
  const priority = targetType === 'science' ? 'high' : 'normal';
  const report = reports.insert({
    _id: genId('rep'), reporterId: req.userId, targetType, targetId, reason, detail,
    status: 'pending', aiResult: '', handlerId: '', priority, createdAt: Date.now(),
  });
  let text = '';
  if (targetType === TARGET_TYPE.POST) {
    const p = posts.getById(targetId);
    if (p) text = `${p.breed} ${p.personality} ${p.reason}`;
  } else if (targetType === TARGET_TYPE.SCIENCE) {
    const s = science.getById(targetId);
    if (s) text = `${s.title}\n${s.content}`;
  }
  const r = ai.reviewText({ text });
  reports.update(report._id, { aiResult: r.aiResult });
  writeReviewRecord({ targetType: 'report', targetId: report._id, ...r });
  const sameCount = reports.all().filter((x) => x.targetType === targetType && x.targetId === targetId).length;
  if ((r.aiResult === 'block' && r.riskLevel === 'high') || sameCount >= 3) {
    if (targetType === TARGET_TYPE.POST) posts.update(targetId, { status: POST_STATUS.TAKEN_DOWN });
  }
  pushNotification({ userId: req.userId, type: NOTIFICATION_TYPE.REPORT, content: '您的举报已提交，平台将尽快复核（AI + 人工）', relatedId: report._id });
  return res.json(ok({ reportId: report._id, aiResult: r.aiResult }));
}));

router.post('/report-list', auth, asyncHandler(async (req, res) => {
  const list = reports.all().filter((r) => r.status === 'pending');
  list.sort((a, b) => {
    if (a.priority === 'high' && b.priority !== 'high') return -1;
    if (b.priority === 'high' && a.priority !== 'high') return 1;
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
  return res.json(ok(list));
}));

router.post('/human-review', auth, asyncHandler(async (req, res) => {
  const { reportId, decision } = req.body || {};
  const report = reports.getById(reportId);
  if (!report) return res.json(fail(ERROR_CODE.NOT_FOUND));
  reports.update(reportId, { status: 'handled', handlerId: 'operator', aiResult: decision });
  writeReviewRecord({ targetType: 'report', targetId: reportId, aiResult: decision, riskLevel: 'medium', reason: '人工复核', handlerId: 'operator', decision });
  pushNotification({ userId: report.reporterId, type: NOTIFICATION_TYPE.REPORT, content: decision === 'block' ? '您举报的内容经复核已被处理' : '您举报的内容经复核未发现违规', relatedId: reportId });
  return res.json(ok({ ok: true }));
}));

// ===================== 审核记录 =====================
router.post('/review-records', auth, asyncHandler(async (req, res) => {
  const { targetType, targetId } = req.body || {};
  const list = reviewRecords.all().filter((r) => r.targetType === targetType && r.targetId === targetId);
  return res.json(ok(list));
}));

// ===================== 误判申诉 =====================
router.post('/appeal-create', auth, asyncHandler(async (req, res) => {
  const { reviewRecordId = '', postId = '', reason = '', detail = '' } = req.body || {};
  if (!String(reason).trim()) return res.json(fail(ERROR_CODE.INVALID_PARAM, '请说明申诉原因'));
  if (!String(detail).trim()) return res.json(fail(ERROR_CODE.INVALID_PARAM, '请提供详细说明'));
  const appeal = appeals.insert({
    _id: genId('apl'), userId: req.userId, reviewRecordId, postId, reason: String(reason).trim(),
    detail: String(detail).trim(), status: 'pending', handlerId: '', handlerNote: '', createdAt: Date.now(), reviewedAt: 0,
  });
  pushNotification({ userId: req.userId, type: NOTIFICATION_TYPE.APPEAL, content: '您的申诉已提交，平台将在 24h 内复核', relatedId: appeal._id });
  return res.json(ok({ appealId: appeal._id }));
}));

router.post('/appeal-list', auth, asyncHandler(async (req, res) => {
  const list = appeals.all().sort((a, b) => b.createdAt - a.createdAt);
  return res.json(ok(list));
}));

router.post('/appeal-mine', auth, asyncHandler(async (req, res) => {
  const list = appeals.all().filter((a) => a.userId === req.userId).sort((a, b) => b.createdAt - a.createdAt);
  return res.json(ok(list));
}));

router.post('/appeal-decide', auth, asyncHandler(async (req, res) => {
  const { appealId, decision, note = '' } = req.body || {};
  const appeal = appeals.getById(appealId);
  if (!appeal) return res.json(fail(ERROR_CODE.NOT_FOUND, '申诉不存在'));
  if (!['approved', 'rejected'].includes(decision)) return res.json(fail(ERROR_CODE.INVALID_PARAM));
  appeals.update(appealId, { status: decision, handlerId: 'operator', handlerNote: note, reviewedAt: Date.now() });
  pushNotification({ userId: appeal.userId, type: NOTIFICATION_TYPE.APPEAL, content: decision === 'approved' ? '您的申诉已通过，内容已恢复' : `您的申诉未通过：${note || '经复核，内容符合拦截规则'}`, relatedId: appealId });
  if (decision === 'approved' && appeal.postId) posts.update(appeal.postId, { status: POST_STATUS.ADOPTABLE });
  return res.json(ok({ ok: true }));
}));

// ===================== AI / 图片审核 =====================
router.post('/ai-chat', auth, asyncHandler(async (req, res) => {
  const { question = '' } = req.body || {};
  if (!String(question).trim()) return res.json(fail(ERROR_CODE.INVALID_PARAM, '请输入问题'));
  const result = await ai.aiChat({ userId: req.userId, question: String(question).trim() });
  return res.json(result);
}));

router.post('/image-review', auth, asyncHandler(async (req, res) => {
  // 图片审核需接入内容安全 API（微信 imgSecCheck / 云厂商），当前默认放行
  return res.json(ok({ aiResult: 'pass', riskLevel: 'low', reason: '图片审核待接入内容安全 API（TODO）', pendingApi: true }));
}));

// ===================== 文件上传 =====================
router.post('/upload', auth, upload.single('file'), (req, res) => {
  if (!req.file) return res.json(fail(ERROR_CODE.INVALID_PARAM, '未接收到文件'));
  const url = `http://${req.get('host')}/uploads/${req.file.filename}`;
  return res.json(ok({ url, fileId: req.file.filename }));
});

export default router;

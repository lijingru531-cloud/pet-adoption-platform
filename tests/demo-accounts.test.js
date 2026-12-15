import { describe, it, expect, beforeEach } from 'vitest';
import { services } from '@/services';
import { seedDemoAccounts } from '@/services/mock';
import { DEMO_ACCOUNTS, DEMO_SMS_CODE, getDemoAccount } from '@/constants/demoAccounts';
import { ERROR_CODE } from '@/constants/errorCode';
import { POST_STATUS, CONVERSATION_STATUS, MESSAGE_TYPE } from '@/constants/enum';
import { resetBackend } from './helpers';

const adopter = getDemoAccount('adopter');
const publisher = getDemoAccount('publisher');

beforeEach(() => {
  resetBackend();
  seedDemoAccounts();
});

/** 以演示账号登录：固定 openid，保证多次登录命中同一账号 */
async function loginDemo(account) {
  const r = await services.auth.login({
    platform: 'H5',
    code: account.openid,
    userInfo: { nickName: account.nickname },
  });
  expect(r.code).toBe(ERROR_CODE.SUCCESS);
  if (r.data.needBindMobile) {
    const b = await services.auth.bindMobile({ mobile: account.mobile, smsCode: account.password });
    expect(b.code).toBe(ERROR_CODE.SUCCESS);
    return b.data.user;
  }
  return r.data.user;
}

describe('演示账号 - 配置与登录', () => {
  it('至少 2 个账号，且账号/密码/用途信息完整', () => {
    expect(DEMO_ACCOUNTS.length).toBeGreaterThanOrEqual(2);
    DEMO_ACCOUNTS.forEach((a) => {
      expect(a.mobile).toMatch(/^1\d{10}$/);
      expect(a.password).toBe(DEMO_SMS_CODE);
      expect(a.scenario).toBeTruthy();
      expect(a.openid).toBeTruthy();
    });
  });

  it('账号状态正常、无过期时间、无额外权限限制', async () => {
    for (const account of DEMO_ACCOUNTS) {
      const user = await loginDemo(account);
      expect(user.mobile).toBe(account.mobile);
      expect(user.status).toBe('active');
      expect(user.role).toBe('user');
      expect(user.isMinor).toBe(false);
      expect(user.expireAt).toBeUndefined();
      expect(user.expiredAt).toBeUndefined();
    }
  });

  it('重复登录同一账号，用户 ID 保持稳定', async () => {
    const first = await loginDemo(adopter);
    const second = await loginDemo(adopter);
    expect(second._id).toBe(first._id);

    const p1 = await loginDemo(publisher);
    const p2 = await loginDemo(publisher);
    expect(p2._id).toBe(p1._id);
    expect(p2._id).not.toBe(first._id);
  });
});

describe('演示账号 - 预置业务数据', () => {
  it('送养方：我的发布包含待领养与审核中帖子', async () => {
    await loginDemo(publisher);
    const mine = await services.post.myPosts();
    expect(mine.code).toBe(ERROR_CODE.SUCCESS);
    expect(mine.data.length).toBeGreaterThanOrEqual(4);
    expect(mine.data.some((p) => p.status === POST_STATUS.ADOPTABLE)).toBe(true);
    expect(mine.data.some((p) => p.status === POST_STATUS.PENDING)).toBe(true);
  });

  it('送养方的公开帖可在列表与筛选中命中', async () => {
    await loginDemo(publisher);
    const rabbits = await services.post.list({ filter: { species: 'rabbit' } });
    expect(rabbits.data.list.map((p) => p._id)).toContain('post_demo_3');
    const vaccinated = await services.post.list({ filter: { vaccination: 'yes' } });
    expect(vaccinated.data.list.every((p) => (p.healthStatus || []).includes('vaccinated'))).toBe(true);
    expect(vaccinated.data.list.length).toBeGreaterThan(0);
  });

  it('疫苗和绝育的未知筛选可命中未记录对应标签的宠物', async () => {
    await loginDemo(publisher);
    const cases = [
      ['vaccination', 'vaccinated'],
      ['neutering', 'neutered'],
    ];
    for (const [field, tag] of cases) {
      const result = await services.post.list({ filter: { [field]: 'unknown' } });
      expect(result.code).toBe(ERROR_CODE.SUCCESS);
      expect(result.data.list.length).toBeGreaterThan(0);
      expect(result.data.list.every((p) => !(p.healthStatus || []).includes(tag))).toBe(true);
    }
  });

  it('领养方：预置收藏、会话、通知', async () => {
    await loginDemo(adopter);
    const fav = await services.post.myFavorites();
    expect(fav.code).toBe(ERROR_CODE.SUCCESS);
    const favIds = fav.data.map((p) => p._id);
    expect(favIds).toContain('post_demo_1');
    expect(favIds).toContain('post_demo_2');

    const convs = await services.conversation.list();
    expect(convs.code).toBe(ERROR_CODE.SUCCESS);
    expect(convs.data.length).toBeGreaterThanOrEqual(1);
    expect(convs.data[0].peer.nickname).toBe(publisher.nickname);
    expect(convs.data[0].lastMessage).toBeTruthy();

    const notif = await services.notification.list();
    expect(notif.code).toBe(ERROR_CODE.SUCCESS);
    expect(notif.data.length).toBeGreaterThanOrEqual(1);
    const unread = await services.notification.unreadCount();
    expect(unread.data.count).toBeGreaterThan(0);
  });
});

describe('演示账号 - 核心业务操作', () => {
  it('领养方发起意向并留言，送养方接受，状态正确流转', async () => {
    await loginDemo(adopter);
    const created = await services.conversation.create({ postId: 'post_demo_2' });
    expect(created.code).toBe(ERROR_CODE.SUCCESS);
    const convId = created.data.conversationId;

    const sent = await services.conversation.sendMessage({
      conversationId: convId,
      type: MESSAGE_TYPE.TEXT,
      content: '演示：我想预约周末看狗',
    });
    expect(sent.code).toBe(ERROR_CODE.SUCCESS);

    await loginDemo(publisher);
    const decide = await services.conversation.decide({ conversationId: convId, action: 'accept' });
    expect(decide.code).toBe(ERROR_CODE.SUCCESS);

    const detail = await services.conversation.detail(convId);
    expect(detail.data.status).toBe(CONVERSATION_STATUS.ACCEPTED);
    const post = await services.post.detail('post_demo_2');
    expect(post.data.status).toBe(POST_STATUS.ADOPTED);
  });

  it('送养方可直接发布新的待领养帖（演示现场兜底）', async () => {
    await loginDemo(publisher);
    const created = await services.post.create({
      species: 'cat',
      breed: '布偶猫',
      age: 12,
      gender: 'female',
      healthStatus: ['vaccinated'],
      location: { city: '深圳', district: '南山区' },
      personality: '亲人粘人',
      reason: '演示发布：家庭原因需要送养。',
      photos: ['/static/pets/cat-ragdoll.jpg'],
    });
    expect(created.code).toBe(ERROR_CODE.SUCCESS);
    expect(created.data.aiReviewStatus).toBeTruthy();
  });
});

describe('演示账号 - 复用与环境重置', () => {
  it('重复注入不会产生重复数据', async () => {
    const before = await services.post.list();
    seedDemoAccounts();
    const after = await services.post.list();
    expect(after.data.total).toBe(before.data.total);
  });

  it('清空本地存储后重新注入，账号与数据立即可用', async () => {
    globalThis.__resetUniStorage();
    seedDemoAccounts();

    const user = await loginDemo(adopter);
    expect(user.mobile).toBe(adopter.mobile);
    const fav = await services.post.myFavorites();
    expect(fav.data.length).toBe(2);
  });
});

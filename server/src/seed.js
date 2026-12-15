/**
 * 种子数据：课堂演示账号 + 预置领养帖/会话/通知/科普帖（幂等）
 * 对应前端 mock.js 的 seedDemoAccounts / seedMockData，便于演示账号一键登录。
 */
import { users, posts, science, conversations, messages, notifications, favorites } from './db.js';
import { toJson } from './util.js';

const now = Date.now();
const DAY = 86400000;

const DEMO_ACCOUNTS = [
  {
    _id: 'u_demo_adopter',
    openid: 'demo_openid_adopter',
    mobile: '13800001001',
    nickname: '演示·领养人小李',
    role: 'user',
    scenario: '领养方视角',
  },
  {
    _id: 'u_demo_publisher',
    openid: 'demo_openid_publisher',
    mobile: '13800001002',
    nickname: '演示·送养人小王',
    role: 'user',
    scenario: '送养方视角',
  },
];

export function seedDemoData() {
  // 1. 演示账号
  DEMO_ACCOUNTS.forEach((a, i) => {
    const doc = {
      _id: a._id,
      openidMP: a.openid,
      openidH5: a.openid,
      openidAPP: a.openid,
      unionid: '',
      mobile: a.mobile,
      nickname: a.nickname,
      avatar: '',
      birthday: '1995-06-18',
      role: a.role,
      isMinor: 0,
      ageVerified: 1,
      status: 'active',
      profile: '课堂演示账号',
      loginCount: 0,
      lastLoginAt: 0,
      createdAt: now - DAY * (10 + i),
      updatedAt: now,
    };
    if (users.getById(a._id)) users.update(a._id, doc);
    else users.insert(doc);
  });

  const publisherId = 'u_demo_publisher';
  const adopterId = 'u_demo_adopter';

  // 2. 送养方待领养帖（1 条审核中）
  const demoPosts = [
    {
      _id: 'post_demo_1', species: 'cat', breed: '英国短毛猫', age: 8, gender: 'female',
      healthStatus: ['vaccinated', 'neutered'], location: { city: '深圳', district: '南山区' },
      personality: '温顺亲人，喜欢晒太阳', reason: '因工作调动无法继续照料，希望找到负责任的领养家庭。',
      photos: ['/static/pets/cat-bsh.jpg'], status: 'adoptable', aiReviewStatus: 'pass',
      aiTags: ['猫', '疫苗', '绝育'], summary: '英国短毛猫·温顺亲人', viewCount: 36, favoriteCount: 1,
    },
    {
      _id: 'post_demo_2', species: 'dog', breed: '柯基', age: 14, gender: 'male',
      healthStatus: ['vaccinated', 'dewormed'], location: { city: '广州', district: '天河区' },
      personality: '活泼好动，亲人不怕生', reason: '家里空间有限，希望找到有院子或时间充裕的领养人。',
      photos: ['/static/pets/dog-corgi.jpg'], status: 'adoptable', aiReviewStatus: 'pass',
      aiTags: ['狗', '疫苗', '驱虫'], summary: '柯基·活泼好动', viewCount: 21, favoriteCount: 1,
    },
    {
      _id: 'post_demo_3', species: 'rabbit', breed: '垂耳兔', age: 6, gender: 'female',
      healthStatus: ['healthy'], location: { city: '深圳', district: '福田区' },
      personality: '安静乖巧，爱吃提摩西草', reason: '室友对兔毛过敏，只能忍痛送养。',
      photos: ['/static/pets/catalog/rabbit-lop.jpg'], status: 'adoptable', aiReviewStatus: 'pass',
      aiTags: ['兔子', '健康'], summary: '垂耳兔·安静乖巧', viewCount: 12, favoriteCount: 0,
    },
    {
      _id: 'post_demo_4', species: 'cat', breed: '橘猫', age: 10, gender: 'male',
      healthStatus: ['vaccinated'], location: { city: '深圳', district: '宝安区' },
      personality: '贪吃粘人，适应力强', reason: '原主人出国，希望给它找个长期陪伴的家庭。',
      photos: ['/static/pets/catalog/cat-orange.jpg'], status: 'pending', aiReviewStatus: 'review',
      aiTags: [], summary: '', viewCount: 0, favoriteCount: 0,
    },
  ];
  demoPosts.forEach((p, i) => {
    if (posts.getById(p._id)) return;
    posts.insert({
      _id: p._id,
      authorId: publisherId,
      species: p.species,
      breed: p.breed,
      age: p.age,
      gender: p.gender,
      healthStatus: toJson(p.healthStatus),
      location: toJson(p.location),
      personality: p.personality,
      reason: p.reason,
      photos: toJson(p.photos),
      status: p.status,
      aiReviewStatus: p.aiReviewStatus,
      aiTags: toJson(p.aiTags),
      summary: p.summary,
      viewCount: p.viewCount,
      favoriteCount: p.favoriteCount,
      createdAt: now - DAY * (i + 1),
      updatedAt: now - DAY * (i + 1),
    });
  });

  // 3. 领养方收藏
  [
    ['fav_demo_1', 'post_demo_1'],
    ['fav_demo_2', 'post_demo_2'],
  ].forEach(([id, targetId], i) => {
    if (favorites.getById(id)) return;
    favorites.insert({ _id: id, userId: adopterId, targetType: 'post', targetId, createdAt: now - 3600000 * (6 + i) });
  });

  // 4. 进行中的领养会话 + 聊天记录
  if (!conversations.getById('conv_demo_1')) {
    conversations.insert({
      _id: 'conv_demo_1', postId: 'post_demo_1', adopterId, publisherId,
      status: 'active', createdAt: now - 3600000 * 5, updatedAt: now - 3600000 * 2,
    });
  }
  const demoMessages = [
    { _id: 'msg_demo_1', senderId: adopterId, type: 'intent', content: '我对该宠物有领养意向，希望能进一步了解～', createdAt: now - 3600000 * 5 },
    { _id: 'msg_demo_2', senderId: publisherId, type: 'text', content: '你好～猫咪已接种疫苗并绝育，性格很亲人，可以先聊聊你的养宠经验吗？', createdAt: now - 3600000 * 4 },
    { _id: 'msg_demo_3', senderId: adopterId, type: 'text', content: '有的，我之前养过猫，家里已封窗，随时可以安排线下看猫。', createdAt: now - 3600000 * 2 },
  ];
  demoMessages.forEach((m) => {
    if (messages.getById(m._id)) return;
    messages.insert({ conversationId: 'conv_demo_1', contactEnc: '', isContactShared: 0, aiFlag: '', ...m });
  });

  // 5. 消息中心通知
  const demoNotifications = [
    { _id: 'ntf_demo_1', userId: publisherId, type: 'intent', content: '有人对您的帖子「英国短毛猫」发起领养意向', relatedId: 'conv_demo_1', read: 0, createdAt: now - 3600000 * 5 },
    { _id: 'ntf_demo_2', userId: publisherId, type: 'system', content: '您发布的「柯基」已通过审核，正在公开展示。', relatedId: 'post_demo_2', read: 0, createdAt: now - 3600000 * 7 },
    { _id: 'ntf_demo_3', userId: adopterId, type: 'system', content: '欢迎使用幸运锦鲤，课堂演示数据已就绪，可直接体验领养流程。', relatedId: '', read: 0, createdAt: now - 3600000 * 8 },
  ];
  demoNotifications.forEach((n) => {
    if (notifications.getById(n._id)) return;
    notifications.insert(n);
  });

  // 6. 科普示例帖
  const scienceSamples = [
    { title: '幼猫喂养的 5 个常见误区', category: 'feeding', cover: '/static/pets/science-feeding_1.jpg', content: '很多新手养猫容易踩坑：牛奶不能喂猫（多数猫乳糖不耐）；幼猫建议少量多餐，每日 3-4 次；选择优质猫粮并备足饮水；换粮需 7 天逐步过渡；注意保暖与驱虫。', summary: '幼猫喂养常见误区与正确做法', tags: ['猫', '喂养', '幼宠'], views: 128 },
    { title: '狗狗疫苗时间表与注意事项', category: 'health', cover: '/static/pets/science-vet_1.jpg', content: '狗狗 6-8 周龄接种第一针，之后每年加强；接种后观察 30 分钟有无过敏反应；未完成疫苗前尽量避免外出与接触陌生犬只。健康护理还需定期驱虫。', summary: '犬类疫苗接种时间与护理要点', tags: ['狗', '疫苗', '健康'], views: 96 },
    { title: '猫咪绝育的好处与术后护理', category: 'health', cover: '/static/pets/science-vet_1.jpg', content: '绝育可降低生殖疾病与走失风险，建议 6 月龄后由专业兽医评估手术。术后注意伤口护理、佩戴伊丽莎白圈、饮食清淡，并避免剧烈活动。', summary: '绝育益处与术后护理指南', tags: ['猫', '绝育', '健康'], views: 64 },
    { title: '如何训练狗狗定点排便', category: 'behavior', cover: '/static/pets/science-training_1.jpg', content: '建立固定排泄点，饭后与睡醒及时带往指定位置；正确行为立即奖励零食与夸奖；出现意外勿打骂，及时清理并消除气味。耐心引导，幼犬更易养成习惯。', summary: '定点排便训练方法', tags: ['狗', '训练', '行为'], views: 52 },
  ];
  scienceSamples.forEach((s, i) => {
    const id = `sci_seed_${i}`;
    if (science.getById(id)) return;
    science.insert({
      _id: id,
      authorId: publisherId,
      title: s.title,
      category: s.category,
      cover: s.cover,
      content: s.content,
      summary: s.summary,
      tags: toJson(s.tags),
      views: s.views,
      status: 'pass',
      createdAt: now - DAY * (i + 1),
    });
  });

  seedPetCatalog();

  console.log('[seed] demo data ready');
}

/** 全物种宠物目录：8 个物种 × 各 5 条 = 40 条（品种对齐前端 constants/breed.js） */
const PET_CATALOG = [
  {
    species: 'cat', label: '猫',
    photos: ['/static/pets/catalog/cat-lihua.jpg', '/static/pets/catalog/cat-orange.jpg', '/static/pets/catalog/cat-calico.jpg', '/static/pets/catalog/cat-tuxedo.jpg', '/static/pets/catalog/cat-ragdoll.jpg'],
    items: [
      ['狸花猫', 6, 'female', ['healthy', 'dewormed'], '深圳', '南山区', '机灵粘人，会主动蹭人求抱', '救助的流浪猫，已体检健康，寻找有耐心的家庭。'],
      ['橘猫', 12, 'male', ['healthy', 'vaccinated'], '深圳', '福田区', '贪吃爱睡觉，性格憨厚', '原主人搬家无法带走，希望找到长期陪伴的家庭。'],
      ['三花猫', 8, 'female', ['healthy', 'dewormed'], '广州', '天河区', '温顺胆大，适应力强', '小区流浪猫后代，已做驱虫，寻找负责任领养人。'],
      ['奶牛猫', 10, 'male', ['healthy'], '深圳', '宝安区', '活泼好动，精力旺盛', '工作繁忙无力照顾，希望找到有时间的家庭。'],
      ['布偶猫', 14, 'female', ['vaccinated', 'neutered'], '上海', '浦东新区', '温柔亲人，喜欢被抱', '家人对猫毛过敏，无奈寻找爱猫家庭送养。'],
    ],
  },
  {
    species: 'dog', label: '狗',
    photos: ['/static/pets/catalog/dog-golden.jpg', '/static/pets/catalog/dog-labrador.jpg', '/static/pets/catalog/dog-samoyed.jpg', '/static/pets/catalog/dog-corgi.jpg', '/static/pets/catalog/dog-poodle.jpg'],
    items: [
      ['金毛寻回犬', 24, 'male', ['vaccinated', 'dewormed'], '深圳', '龙岗区', '温顺友善，对人友好', '家庭搬迁无法继续饲养，希望找到有院子的家庭。'],
      ['拉布拉多', 18, 'female', ['vaccinated', 'neutered'], '广州', '番禺区', '聪明服从，喜欢玩球', '主人工作变动频繁，无法保证陪伴时间。'],
      ['萨摩耶', 20, 'male', ['vaccinated', 'dewormed'], '北京', '朝阳区', '微笑天使，性格亲人', '精力需求高，需要大量运动，寻找时间充裕的主人。'],
      ['柯基', 14, 'female', ['vaccinated'], '深圳', '南山区', '活泼好动，亲人不怕生', '家里空间有限，希望找到有院子或时间充裕的领养人。'],
      ['贵宾/泰迪', 9, 'male', ['healthy', 'dewormed'], '成都', '武侯区', '聪明粘人，不掉毛', '原主人怀孕无法照顾，寻找稳定家庭。'],
    ],
  },
  {
    species: 'rabbit', label: '兔子',
    photos: ['/static/pets/catalog/rabbit-lop.jpg', '/static/pets/catalog/rabbit-dwarf.jpg', '/static/pets/catalog/rabbit-lionhead.jpg', '/static/pets/catalog/rabbit-angora.jpg', '/static/pets/catalog/rabbit-nz.jpg'],
    items: [
      ['垂耳兔', 6, 'female', ['healthy'], '深圳', '福田区', '安静乖巧，爱吃提摩西草', '室友对兔毛过敏，只能忍痛送养。'],
      ['侏儒兔', 5, 'male', ['healthy'], '广州', '越秀区', '体型小巧，亲人温顺', '搬家无法继续饲养，希望找到爱兔家庭。'],
      ['狮子兔', 7, 'female', ['healthy'], '杭州', '西湖区', '毛发蓬松，性格温顺', '需有养兔经验的家庭耐心照顾。'],
      ['安哥拉兔', 8, 'female', ['healthy'], '上海', '闵行区', '长毛需护理，性格安静', '工作繁忙无力打理长毛，寻找时间充裕家庭。'],
      ['新西兰白兔', 4, 'male', ['healthy'], '深圳', '龙华区', '活泼好动，适应力强', '宿舍无法继续饲养，希望找到稳定家庭。'],
    ],
  },
  {
    species: 'hamster', label: '仓鼠',
    photos: ['/static/pets/catalog/hamster-syrian.jpg', '/static/pets/catalog/hamster-pudding.jpg', '/static/pets/catalog/hamster-winterwhite.jpg', '/static/pets/catalog/hamster-robo.jpg', '/static/pets/catalog/hamster-chinese.jpg'],
    items: [
      ['金丝熊', 3, 'male', ['healthy'], '深圳', '南山区', '温顺亲人，可上手互动', '时间不够陪伴，寻找有爱家庭领养。'],
      ['布丁仓鼠', 2, 'female', ['healthy'], '广州', '天河区', '软萌亲人，爱囤粮', '多只无法兼顾，希望分流给新主人。'],
      ['银狐仓鼠', 3, 'male', ['healthy'], '深圳', '福田区', '胆子大，适应快', '主人要出国，寻找可靠的领养人。'],
      ['奶茶仓鼠', 2, 'female', ['healthy'], '成都', '锦江区', '性格温和，好饲养', '想找有爱的家庭继续陪伴。'],
      ['紫仓', 4, 'male', ['healthy'], '杭州', '上城区', '聪明好动，喜跑轮', '家人反对饲养，只能忍痛送养。'],
    ],
  },
  {
    species: 'bird', label: '鸟类',
    photos: ['/static/pets/catalog/bird-budgie.jpg', '/static/pets/catalog/bird-cockatiel.jpg', '/static/pets/catalog/bird-lovebird.jpg', '/static/pets/catalog/bird-java.jpg', '/static/pets/catalog/bird-canary.jpg'],
    items: [
      ['虎皮鹦鹉', 6, 'male', ['healthy'], '深圳', '南山区', '活泼爱叫，亲人', '需要每天陪伴，寻找爱鸟人士。'],
      ['玄凤鹦鹉', 8, 'female', ['healthy'], '广州', '天河区', '温顺粘人，会学舌', '工作忙没时间照顾，希望找到新主人。'],
      ['牡丹鹦鹉', 5, 'male', ['healthy'], '深圳', '福田区', '颜色鲜艳，活泼好动', '寻找鸟类爱好者继续饲养。'],
      ['文鸟', 4, 'female', ['healthy'], '上海', '徐汇区', '安静优雅，叫声轻柔', '搬家不便携带，希望找到好归宿。'],
      ['金丝雀', 7, 'male', ['healthy'], '北京', '海淀区', '叫声悦耳，观赏性强', '需要更大空间饲养，寻找有经验家庭。'],
    ],
  },
  {
    species: 'fish', label: '鱼类',
    photos: ['/static/pets/catalog/fish-goldfish.jpg', '/static/pets/catalog/fish-koi.jpg', '/static/pets/catalog/fish-guppy.jpg', '/static/pets/catalog/fish-betta.jpg', '/static/pets/catalog/fish-tetra.jpg'],
    items: [
      ['金鱼', 5, 'female', ['healthy'], '深圳', '南山区', '体态优美，易饲养', '换缸需要更好环境，寻找专业鱼友。'],
      ['锦鲤', 10, 'male', ['healthy'], '广州', '天河区', '色彩艳丽，寓意吉祥', '鱼缸太小需升级，希望找到有庭院的家庭。'],
      ['孔雀鱼', 3, 'male', ['healthy'], '深圳', '福田区', '尾鳍漂亮，繁殖快', '数量太多需分养，欢迎鱼友领养。'],
      ['斗鱼', 4, 'male', ['healthy'], '成都', '武侯区', '颜色绚烂，单独饲养', '需要专业照顾，寻找有经验鱼友。'],
      ['灯鱼', 2, 'female', ['healthy'], '上海', '浦东新区', '群游漂亮，性情温和', '寻找有经验鱼友继续饲养。'],
    ],
  },
  {
    species: 'reptile', label: '龟/爬宠',
    photos: ['/static/pets/catalog/reptile-slider.jpg', '/static/pets/catalog/reptile-pondturtle.jpg', '/static/pets/catalog/reptile-gecko.jpg', '/static/pets/catalog/reptile-bearded.jpg', '/static/pets/catalog/reptile-cornsnake.jpg'],
    items: [
      ['巴西龟', 12, 'female', ['healthy'], '深圳', '南山区', '好养耐看，互动性强', '主人搬离无法带走，寻找可靠家庭。'],
      ['中华草龟', 15, 'male', ['healthy'], '广州', '越秀区', '温顺长寿，寓意好', '需要更大水族箱，希望找到合适主人。'],
      ['豹纹守宫', 8, 'male', ['healthy'], '深圳', '福田区', '外形可爱，易上手', '寻找爬宠爱好者继续饲养。'],
      ['鬃狮蜥', 10, 'female', ['healthy'], '杭州', '西湖区', '性情温顺，观赏性强', '需要专业饲养环境，寻找有经验家庭。'],
      ['玉米蛇', 12, 'male', ['healthy'], '成都', '武侯区', '颜色漂亮，温顺无毒', '家人不同意饲养，只能寻找新主人。'],
    ],
  },
  {
    species: 'other', label: '其他',
    photos: ['/static/pets/catalog/other-chinchilla.jpg', '/static/pets/catalog/other-sugarglider.jpg', '/static/pets/catalog/other-hedgehog.jpg', '/static/pets/catalog/other-guineapig.jpg', '/static/pets/catalog/other-ferret.jpg'],
    items: [
      ['龙猫', 6, 'female', ['healthy'], '深圳', '南山区', '毛绒可爱，夜间活跃', '需要恒温环境，寻找有经验家庭。'],
      ['蜜袋鼯', 4, 'male', ['healthy'], '广州', '天河区', '亲人粘人，会滑翔', '需要大量陪伴时间，寻找时间充裕主人。'],
      ['刺猬', 5, 'female', ['healthy'], '深圳', '福田区', '安静可爱，好饲养', '寻找有爱家庭继续陪伴。'],
      ['荷兰猪', 3, 'male', ['healthy'], '上海', '闵行区', '温顺胆小，爱吃草', '主人学业繁忙，希望找到负责任家庭。'],
      ['宠物貂', 8, 'female', ['healthy'], '北京', '朝阳区', '聪明活泼，好奇心强', '需要宽敞活动空间，寻找有经验主人。'],
    ],
  },
];

/** 注入全物种宠物目录（幂等，避免与手动创建冲突） */
function seedPetCatalog() {
  const publisherId = 'u_demo_publisher';
  let seq = 0;
  PET_CATALOG.forEach((group) => {
    group.items.forEach((it, gi) => {
      const _id = `pet_catalog_${group.species}_${gi}`;
      const [breed, age, gender, health, city, district, personality, reason] = it;
      if (posts.getById(_id)) return;
      posts.insert({
        _id,
        authorId: publisherId,
        species: group.species,
        breed,
        age,
        gender,
        healthStatus: toJson(health),
        location: toJson({ city, district }),
        personality,
        reason,
        photos: toJson([group.photos[gi % group.photos.length]]),
        status: 'adoptable',
        aiReviewStatus: 'pass',
        aiTags: toJson([group.label]),
        summary: `${breed}·${personality.split(/[，、]/)[0]}`,
        viewCount: 5 + ((seq * 13) % 60),
        favoriteCount: seq % 3 === 0 ? 1 : 0,
        createdAt: now - DAY * ((seq % 20) + 1),
        updatedAt: now - DAY * ((seq % 20) + 1),
      });
      seq += 1;
    });
  });
  console.log('[seed] pet catalog ready (40 items)');
}

/** 直接运行本脚本时执行种子注入 */
if (process.argv[1] && import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}`) {
  seedDemoData();
}

/**
 * 宠物领养与互助平台 - 数据库设计与种子数据生成
 * 输出：pet_adoption_data.xlsx（每张表一个工作表）
 *
 * ==================== 数据库设计 ====================
 *
 * 【ER 关系总览】
 * users ──1:N──► pet_posts (authorId)
 * users ──1:N──► science_posts (authorId)
 * users ──1:N──► favorites (userId)
 * users ──1:N──► notifications (userId)
 * users ──1:N──► conversations (adopterId / publisherId)
 * users ──1:N──► messages (senderId)
 * users ──1:N──► reports (reporterId)
 * users ──1:N──► appeals (userId)
 *
 * pet_posts ──1:N──► conversations (postId)
 * pet_posts ──1:N──► favorites (targetId)
 * pet_posts ──1:N──► review_records (targetId + targetType='post')
 *
 * science_posts ──1:N──► review_records (targetId + targetType='science')
 *
 * conversations ──1:N──► messages (conversationId)
 * conversations ──1:N──► notifications (relatedId)
 *
 * reports ──1:1──► review_records (review_record.reviewRecordId)
 *
 * ==================== 表结构 ====================
 *
 * 1. users          用户表         PK: _id
 * 2. pet_posts      领养帖表       PK: _id, FK: authorId→users._id
 * 3. science_posts  科普帖表       PK: _id, FK: authorId→users._id
 * 4. conversations  领养会话表     PK: _id, FK: postId→pet_posts._id, adopterId→users._id, publisherId→users._id
 * 5. messages       消息表         PK: _id, FK: conversationId→conversations._id, senderId→users._id
 * 6. notifications  通知表         PK: _id, FK: userId→users._id
 * 7. favorites      收藏表         PK: _id, FK: userId→users._id, targetId→pet_posts._id
 * 8. reports        举报表         PK: _id, FK: reporterId→users._id, targetId→*._id
 * 9. review_records AI审核记录表   PK: _id, FK: targetId→*._id
 * 10. appeals       申诉表         PK: _id, FK: userId→users._id, postId→pet_posts._id
 */

const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

// ==================== 工具函数 ====================
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const pad = (n) => String(n).padStart(2, '0');
const daysAgo = (d) => Date.now() - d * 86400000;
const daysFromNow = (d) => Date.now() + d * 86400000;
const toDate = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

// ==================== 业务枚举常量 ====================
const SPECIES = ['cat', 'dog', 'other'];
const SPECIES_LABEL = { cat: '猫', dog: '狗', other: '其他' };
const GENDERS = ['male', 'female'];
const GENDER_LABEL = { male: '公', female: '母' };
const HEALTH_ALL = ['healthy', 'vaccinated', 'neutered', 'dewormed', 'sick'];
const HEALTH_LABEL = { healthy: '健康', vaccinated: '已疫苗', neutered: '已绝育', dewormed: '已驱虫', sick: '需特别照顾' };

const POST_STATUS = ['pending', 'adoptable', 'reserved', 'adopted', 'taken_down'];
const POST_STATUS_LABEL = { pending: '审核中', adoptable: '待领养', reserved: '已预定', adopted: '已领养', taken_down: '已撤下' };
const AI_REVIEW = ['pass', 'pending', 'review', 'blocked'];
const AI_REVIEW_LABEL = { pass: '审核通过', pending: '待审核', review: '待人工复核', blocked: '已拦截' };

const CONV_STATUS = ['active', 'accepted', 'rejected', 'closed'];
const CONV_STATUS_LABEL = { active: '沟通中', accepted: '已接受', rejected: '已拒绝', closed: '已关闭' };
const MSG_TYPE = ['text', 'image', 'contact', 'intent', 'system'];
const MSG_TYPE_LABEL = { text: '文字', image: '图片', contact: '联系方式卡', intent: '领养意向卡', system: '系统提示' };

const NOTI_TYPE = ['intent', 'accept', 'reject', 'report', 'appeal', 'system'];
const NOTI_TYPE_LABEL = { intent: '领养意向', accept: '领养结果', reject: '领养结果', report: '举报反馈', appeal: '申诉反馈', system: '系统通知' };

const SCIENCE_CATS = ['feeding', 'health', 'behavior', 'adoption', 'other'];
const SCIENCE_CATS_LABEL = { feeding: '喂养', health: '健康医疗', behavior: '行为训练', adoption: '领养须知', other: '其他' };

const REPORT_REASONS = ['ad', 'violation', 'duplicate', 'sensitive', 'other'];
const REPORT_REASONS_LABEL = { ad: '广告/引流', violation: '违规内容', duplicate: '重复发布', sensitive: '敏感信息', other: '其他' };
const RISK_LEVELS = ['low', 'medium', 'high'];
const RISK_LABEL = { low: '低', medium: '中', high: '高' };

const APPEAL_STATUS = ['pending', 'reviewed', 'approved', 'rejected'];
const APPEAL_STATUS_LABEL = { pending: '待处理', reviewed: '已复核', approved: '已通过', rejected: '已驳回' };

// ==================== 种子词汇库 ====================
const CITY_DISTRICTS = {
  '深圳': ['南山区', '福田区', '宝安区', '龙岗区', '罗湖区', '龙华区'],
  '广州': ['天河区', '越秀区', '海珠区', '番禺区', '白云区', '黄埔区'],
  '上海': ['浦东新区', '徐汇区', '静安区', '闵行区', '长宁区', '黄浦区'],
  '北京': ['朝阳区', '海淀区', '东城区', '西城区', '丰台区', '通州区'],
  '杭州': ['西湖区', '拱墅区', '滨江区', '余杭区', '江干区', '上城区'],
  '成都': ['锦江区', '青羊区', '武侯区', '成华区', '高新区', '金牛区'],
};

const CAT_BREEDS = ['英国短毛猫', '橘猫', '狸花猫', '布偶猫', '蓝猫', '暹罗猫', '缅因猫', '中华田园猫', '美短', '银渐层', '三花猫', '奶牛猫'];
const DOG_BREEDS = ['中华田园犬', '金毛', '拉布拉多', '柯基', '哈士奇', '萨摩耶', '阿拉斯加', '博美', '比熊', '泰迪', '边牧', '雪纳瑞', '柴犬', '京巴'];

const CAT_NAMES = ['咪咪', '橘座', '团子', '奶盖', '布丁', '毛豆', '汤圆', '奶茶', '豆豆', '小白', '小黑', '花花', '煤球', '年糕', '芝麻', '月饼'];
const DOG_NAMES = ['旺财', '大黄', '豆豆', '毛毛', '多多', '小白', '花花', '阿福', '旺财', '球球', '黑豆', '可乐', '巧克力', '布丁', '年糕', '橘子'];

const CAT_PERSONALITIES = ['温顺亲人，喜欢晒太阳', '活泼好动，粘人爱吃', '高冷傲娇，偶尔撒娇', '好奇心强，精力旺盛', '安静乖巧，不爱叫', '聪明伶俐，会开抽屉'];
const DOG_PERSONALITIES = ['忠诚憨厚，是最好的伙伴', '活泼好动，喜欢奔跑', '温柔体贴，适合家庭', '聪明机灵，学东西快', '温顺友善，与小朋友相处好', '警惕性高，适合看家'];

const CAT_REASONS = ['因工作调动无法继续照料，希望找到负责任的领养家庭', '家里新添宝宝，没时间照顾，望托付给真心爱猫的人', '原主人移民出国，希望它能在国内找到温暖的家', '多猫家庭精力有限，希望帮它找到更好的归宿', '租房限制宠物，忍痛寻找有缘人', '年龄原因，家人无法继续照顾'];
const DOG_REASONS = ['工作太忙陪伴时间少，希望它能找到有时间陪伴的主人', '搬家无法带它同行，真心希望它能找到新家', '家庭成员对狗毛过敏，不得不寻找领养', '身体条件不允许继续养狗，望好心人接手', '狗妈妈生了小狗，希望都能找到好家庭', '小区禁养大型犬，无奈送养'];

const NICKNAMES = [
  '爱猫人士', '铲屎官小李', '汪汪队长', '萌宠达人', '动物救助者',
  '锦鲤守护者', '爱心铲屎官', '猫狗双全人生', '流浪动物天使', '宠物营养师',
  '训犬师老王', '兽医小姐姐', '救助志愿者', '领养代替购买', '小动物保护协会',
  '猫咪保育员', '狗狗训练师', '宠物行为专家', '爱狗人士', '猫奴',
  '幸运锦鲤', '小鱼干管理员', '狗头军师', '猫咪心理咨询师', '宠物摄影师',
  '救助站站长', '领养家庭', '第一次养狗', '第一次养猫', '宠主日记',
  '宠物博主', '萌宠日常', '喵星人', '汪星人', '小动物爱好者',
  '爱宠人士', '猫咪博主', '狗狗博主', '流浪猫救助', '流浪狗救助',
  '宠主社区', '宠物用品测评', '科学喂养', '宠物医生', '宠物美容师',
  '遛狗达人', '养猫达人', '犬舍主理人', '猫咖老板', '动物爱好者',
  '爱心用户', '宠物萌新', '养宠新手', '资深铲屎官', '多宠家庭',
];

const BIO_SEEDS = [
  '家有一只喵星人，爱分享养宠日常',
  '全职铲屎官，猫狗双全的快乐你不懂',
  '热爱小动物，参与流浪动物救助',
  '养了三年的金毛，来交流养狗经验',
  '猫奴一枚，家里三只主子',
  '专业训犬师，欢迎咨询狗狗行为问题',
  '兽医助理，分享宠物健康知识',
  '第一次养猫，多多指教！',
  '领养代替购买，养宠两年心得',
  '爱好遛狗，寻找同好交流',
];

const AVATARS = [
  '/static/pets/cat-bsh.jpg',
  '/static/pets/cat-ragdoll.jpg',
  '/static/pets/cat-tabby.jpg',
  '/static/pets/dog-corgi.jpg',
  '/static/pets/dog-golden.jpg',
  '/static/pets/dog-pomeranian.jpg',
];

// ==================== 生成 users (60条) ====================
function genUsers(count = 60) {
  const users = [];
  const today = new Date();
  for (let i = 0; i < count; i++) {
    const year = 1970 + rand(0, 35); // 1970-2005 出生
    const month = rand(1, 12);
    const day = rand(1, 28);
    const birthday = `${year}-${pad(month)}-${pad(day)}`;
    const bDate = new Date(birthday);
    let age = today.getFullYear() - bDate.getFullYear();
    if (today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)) age -= 1;
    const isMinor = age < 18;
    const platforms = ['MP', 'H5', 'APP'];
    const platform = pick(platforms);
    const openidField = platform === 'MP' ? 'openidMP' : platform === 'H5' ? 'openidH5' : 'openidAPP';
    const openid = `wx_openid_${String(i + 1).padStart(6, '0')}`;
    const cityList = Object.keys(CITY_DISTRICTS);
    users.push({
      _id: `u_${pad(i + 1)}`,
      [openidField]: openid,
      openidMP: platform === 'MP' ? openid : '',
      openidH5: platform === 'H5' ? openid : '',
      openidAPP: platform === 'APP' ? openid : '',
      unionid: i < 20 ? `wx_union_${pad(i + 1)}` : '',
      nickname: NICKNAMES[i % NICKNAMES.length] + (i >= NICKNAMES.length ? String(Math.floor(i / NICKNAMES.length) + 1) : ''),
      avatar: i < 45 ? pick(AVATARS) : '',
      mobile: `1${['3', '5', '7', '8', '9'][rand(0, 4)]}${String(rand(100000000, 999999999))}`,
      birthday,
      city: cityList[i % cityList.length],
      bio: i < BIO_SEEDS.length * 3 ? BIO_SEEDS[i % BIO_SEEDS.length] : '',
      role: i === 0 ? 'admin' : i < 5 ? 'operator' : 'user',
      isMinor,
      ageVerified: !isMinor && i < 30,
      status: 'active',
      loginCount: rand(1, 50),
      lastLoginAt: daysAgo(rand(0, 30)),
      createdAt: daysAgo(rand(30, 400)),
      updatedAt: daysAgo(rand(0, 10)),
    });
  }
  return users;
}

// ==================== 生成 pet_posts (55条) ====================
function genPetPosts(users, count = 55) {
  const posts = [];
  const now = Date.now();
  const total = count;

  for (let i = 0; i < total; i++) {
    const species = pick(SPECIES);
    const breeds = species === 'cat' ? CAT_BREEDS : DOG_BREEDS;
    const breed = breeds[rand(0, breeds.length - 1)];
    const name = species === 'cat' ? pick(CAT_NAMES) : pick(DOG_NAMES);
    const personality = species === 'cat' ? pick(CAT_PERSONALITIES) : pick(DOG_PERSONALITIES);
    const reason = species === 'cat' ? pick(CAT_REASONS) : pick(DOG_REASONS);

    // 健康状态（随机 1-3 项）
    const healthCount = rand(1, 3);
    const healthStatus = [];
    while (healthStatus.length < healthCount) {
      const h = pick(HEALTH_ALL);
      if (!healthStatus.includes(h)) healthStatus.push(h);
    }

    const gender = pick(GENDERS);
    const age = species === 'cat' ? rand(1, 120) : rand(2, 144); // 月

    const cityList = Object.keys(CITY_DISTRICTS);
    const city = pick(cityList);
    const district = pick(CITY_DISTRICTS[city]);

    // 状态分布：70% 待领养，10% 审核中，8% 已领养，7% 已预定，5% 已撤下
    let status;
    const r = Math.random();
    if (r < 0.7) status = 'adoptable';
    else if (r < 0.8) status = 'pending';
    else if (r < 0.88) status = 'adopted';
    else if (r < 0.95) status = 'reserved';
    else status = 'taken_down';

    let aiReviewStatus;
    if (status === 'adoptable' || status === 'adopted' || status === 'reserved') aiReviewStatus = 'pass';
    else if (status === 'pending') aiReviewStatus = Math.random() < 0.7 ? 'pending' : 'review';
    else aiReviewStatus = 'blocked';

    // 排除未成年作者
    let author;
    let attempts = 0;
    do {
      author = users[rand(0, users.length - 1)];
      attempts++;
    } while (author.isMinor && attempts < 10);

    posts.push({
      _id: `post_${pad(i + 1)}`,
      authorId: author._id,
      author_nickname: author.nickname,
      author_city: author.city,
      species,
      species_label: SPECIES_LABEL[species],
      breed,
      pet_name: name,
      age,
      gender,
      gender_label: GENDER_LABEL[gender],
      healthStatus: healthStatus.join(','),
      healthStatus_labels: healthStatus.map((h) => HEALTH_LABEL[h]).join('/'),
      location_city: city,
      location_district: district,
      personality,
      reason,
      photos: species === 'cat' ? pick(['/static/pets/cat-bsh.jpg', '/static/pets/cat-ragdoll.jpg', '/static/pets/cat-tabby.jpg']) : pick(['/static/pets/dog-corgi.jpg', '/static/pets/dog-golden.jpg', '/static/pets/dog-pomeranian.jpg']),
      photos_count: rand(1, 6),
      status,
      status_label: POST_STATUS_LABEL[status],
      aiReviewStatus,
      aiReviewStatus_label: AI_REVIEW_LABEL[aiReviewStatus],
      aiTags: [species === 'cat' ? '猫' : '狗', breed].join('/'),
      summary: `${breed}·${personality}`,
      viewCount: rand(5, 500),
      favoriteCount: rand(0, 50),
      createdAt: daysAgo(rand(1, 90)),
      updatedAt: daysAgo(rand(0, 7)),
    });
  }
  // 时间降序
  posts.sort((a, b) => b.createdAt - a.createdAt);
  return posts;
}

// ==================== 生成 science_posts (50条) ====================
function genSciencePosts(users, count = 50) {
  const posts = [];
  const titleTemplates = {
    feeding: [
      '【养宠必看】{pet}喂养的{N}个常见误区',
      '科学投喂：{pet}每日食量应该怎么计算',
      '{pet}换粮的正确姿势，{N}天过渡法详解',
      '幼{pet}奶粉挑选指南，营养配方对比',
      '零食该不该给？{pet}零食选择避坑指南',
      '干粮 vs 湿粮 vs 自制，{pet}主食大对比',
    ],
    health: [
      '{pet}疫苗时间表与注意事项',
      '{pet}绝育的好处与术后护理',
      '驱虫全攻略：体内体外驱虫时间与方法',
      '{pet}常见皮肤病诊断与护理',
      '警惕！{pet}这{N}个症状要及时就医',
      '结石预防：{pet}泌尿系统护理要点',
      '宠物医院怎么选？{N}个实用建议',
    ],
    behavior: [
      '如何训练{pet}定点排便',
      '{pet}咬人乱叫怎么办？行为矫正指南',
      '新{pet}到家如何快速适应新环境',
      '{pet}社交训练：从小社会化的重要性',
      '分离焦虑的识别与应对方法',
      '基础指令训练：坐下、握手、等待',
    ],
    adoption: [
      '领养前必看：养{pet}的真实成本',
      '领养{pet}的{N}点心理准备',
      '新家庭磨合期指南，让{pet}安心入住',
      '领养协议签订注意事项',
      '回访制度：领养后的持续关怀',
      '为什么领养代替购买？',
    ],
    other: [
      '{pet}的{N}个冷知识，你知道吗',
      '新手养{pet}需要准备什么',
      '{pet}的睡眠习惯你了解吗',
      '如何给{pet}拍好照片',
    ],
  };
  const contentTemplates = {
    feeding: '很多新手养{pet}容易踩坑：牛奶不能喂{pet}（多数{pet}乳糖不耐）；建议少量多餐，每日3-4次；选择优质主粮并备足新鲜饮水；换粮需7天逐步过渡，避免肠胃不适；注意保暖与定期驱虫，保障健康成长。',
    health: '{pet}的健康护理需要系统化：疫苗按时间表接种，接种后观察30分钟；定期体内外驱虫；每年体检一次；注意口腔清洁；发现异常及时就医。常见疾病的早期发现和治疗至关重要。',
    behavior: '{pet}的行为训练需要耐心和正确方法：建立固定作息规律；正确行为及时奖励；错误行为温和纠正；提供足够运动量和环境刺激；理解{pet}的沟通信号；训练应在放松状态下进行。',
    adoption: '领养{pet}是一件需要认真对待的事情：评估自己的时间、经济和居住条件；了解{pet}的历史和性格特征；做好长期陪伴的准备（10-20年）；新环境需要耐心引导；领养后保持联系和回访。',
    other: '了解{pet}的习性和特点能帮助你更好地照顾它：{pet}有独特的沟通方式；睡眠占据大部分时间；有自己的喜好和性格；需要持续的关爱和关注。',
  };

  for (let i = 0; i < count; i++) {
    const category = pick(SCIENCE_CATS);
    const titles = titleTemplates[category];
    const title = titles[rand(0, titles.length - 1)].replace('{pet}', category === 'adoption' ? '宠物' : pick(['猫', '狗'])).replace('{N}', String(rand(3, 8)));
    const content = contentTemplates[category].replace('{pet}', title.includes('狗') ? '狗狗' : title.includes('猫') ? '猫咪' : '宠物');

    const tagsPool = {
      feeding: ['喂养', '猫粮', '狗粮', '幼宠', '营养', '零食', '换粮', '饮水'],
      health: ['疫苗', '驱虫', '绝育', '健康', '兽医', '疾病', '护理', '手术'],
      behavior: ['训练', '行为', '定点', '社交', '应激', '习惯', '服从', '适应'],
      adoption: ['领养', '收养', '送养', '救助', '协议', '回访', '新家', '磨合期'],
      other: ['日常', '常识', '新手', '基础'],
    };
    const tags = [];
    const tagPool = tagsPool[category];
    const tagCount = rand(2, 4);
    while (tags.length < tagCount) {
      const t = pick(tagPool);
      if (!tags.includes(t)) tags.push(t);
    }

    // 找一个成年作者
    let author;
    let attempts = 0;
    do {
      author = users[rand(0, users.length - 1)];
      attempts++;
    } while (author.isMinor && attempts < 10);

    const statusOptions = ['pass', 'pass', 'pass', 'pass', 'review', 'blocked'];
    const status = pick(statusOptions);

    posts.push({
      _id: `sci_${pad(i + 1)}`,
      authorId: author._id,
      author_nickname: author.nickname,
      author_city: author.city,
      title,
      category,
      category_label: SCIENCE_CATS_LABEL[category],
      cover: `/static/pets/${pick(['science-feeding_1.jpg', 'science-vet_1.jpg', 'science-training_1.jpg'])}`,
      content,
      summary: content.slice(0, 40) + '...',
      tags: tags.join('/'),
      tags_count: tags.length,
      views: rand(20, 800),
      status,
      status_label: AI_REVIEW_LABEL[status],
      createdAt: daysAgo(rand(1, 120)),
      updatedAt: daysAgo(rand(0, 30)),
    });
  }
  posts.sort((a, b) => b.createdAt - a.createdAt);
  return posts;
}

// ==================== 生成 conversations (50条) ====================
function genConversations(users, petPosts, count = 50) {
  const convs = [];
  for (let i = 0; i < count; i++) {
    const post = petPosts[rand(0, petPosts.length - 1)];
    let adopter, publisher;
    let attempts = 0;
    do {
      adopter = users[rand(0, users.length - 1)];
      publisher = users[rand(0, users.length - 1)];
      attempts++;
    } while ((adopter._id === post.authorId || publisher._id !== post.authorId || adopter.isMinor) && attempts < 10);

    const statusWeights = ['active', 'active', 'active', 'accepted', 'rejected', 'closed'];
    const status = pick(statusWeights);

    convs.push({
      _id: `conv_${pad(i + 1)}`,
      postId: post._id,
      post_breed: post.breed,
      post_photos: post.photos,
      adopterId: adopter._id,
      adopter_nickname: adopter.nickname,
      publisherId: publisher._id,
      publisher_nickname: publisher.nickname,
      status,
      status_label: CONV_STATUS_LABEL[status],
      message_count: rand(1, 15),
      createdAt: daysAgo(rand(1, 60)),
      updatedAt: daysAgo(rand(0, 15)),
    });
  }
  convs.sort((a, b) => b.updatedAt - a.updatedAt);
  return convs;
}

// ==================== 生成 messages (60条) ====================
function genMessages(users, conversations, count = 60) {
  const msgs = [];
  const messageContents = {
    text: [
      '你好，我对这只宠物很感兴趣～',
      '请问它现在的状况怎么样？',
      '可以约个时间看看它吗？',
      '家里已经有一只猫了，会不会不太好？',
      '它性格怎么样，会不会怕生？',
      '疫苗都打齐了吗？',
      '请问你在哪个城市？',
      '方便加个微信详细聊吗？',
      '我看它的照片好可爱呀！',
      '家里有小孩，适合养吗？',
      '请问送养有什么条件吗？',
      '它现在多重了？',
      '我可以明天下午过来看看吗？',
      '谢谢回复！',
      '好的，我再考虑一下',
    ],
    contact: ['我的微信是 pet_adopter_' + String(rand(100, 999))],
    intent: ['我对该宠物有领养意向，希望能进一步了解～'],
    system: [
      '发帖人已接受您的领养意向 🎉',
      '发帖人暂未接受本次领养意向，感谢理解。',
      '领养意向已被关闭',
    ],
  };

  for (let i = 0; i < count; i++) {
    const conv = conversations[rand(0, conversations.length - 1)];
    const isFromAdopter = Math.random() > 0.5;
    const senderId = isFromAdopter ? conv.adopterId : conv.publisherId;
    const msgType = pick(['text', 'text', 'text', 'text', 'text', 'contact', 'intent', 'image', 'system']);
    const pool = messageContents[msgType] || messageContents.text;
    const content = pick(pool);

    msgs.push({
      _id: `msg_${pad(i + 1)}`,
      conversationId: conv._id,
      senderId,
      sender_type: isFromAdopter ? 'adopter' : 'publisher',
      type: msgType,
      type_label: MSG_TYPE_LABEL[msgType],
      content,
      contactEnc: msgType === 'contact' ? 'enc_contact_data_' + String(i + 1) : '',
      isContactShared: msgType === 'contact',
      aiFlag: '',
      createdAt: daysAgo(rand(0, 30)),
    });
  }
  msgs.sort((a, b) => a.createdAt - b.createdAt);
  return msgs;
}

// ==================== 生成 notifications (60条) ====================
function genNotifications(users, petPosts, conversations, count = 60) {
  const notis = [];
  for (let i = 0; i < count; i++) {
    const user = users[rand(0, users.length - 1)];
    const type = pick(NOTI_TYPE);
    const relatedPost = petPosts[rand(0, petPosts.length - 1)];
    const relatedConv = conversations[rand(0, conversations.length - 1)];

    let content = '';
    let relatedId = '';
    switch (type) {
      case 'intent':
        content = `有人对您的帖子「${relatedPost.breed}」发起领养意向`;
        relatedId = relatedConv._id;
        break;
      case 'accept':
        content = '您的领养意向已被接受！';
        relatedId = relatedConv._id;
        break;
      case 'reject':
        content = '您的领养意向未被接受';
        relatedId = relatedConv._id;
        break;
      case 'report':
        content = pick([
          '您举报的内容经复核已被处理',
          '您举报的内容经复核未发现违规',
          '您的举报已受理，平台将尽快复核',
        ]);
        relatedId = `rep_${pad(rand(1, 50))}`;
        break;
      case 'appeal':
        content = pick([
          '您的申诉已通过，内容已恢复',
          '您的申诉未通过：经复核内容符合拦截规则',
          '您的申诉已提交，平台将在24h内复核',
        ]);
        relatedId = `apl_${pad(rand(1, 50))}`;
        break;
      case 'system':
        content = pick([
          '您的帖子已通过审核，正式公开',
          '您的帖子因「违规内容」未通过审核',
          '您的科普帖已通过 AI 审核',
          '欢迎使用幸运锦鲤！完善资料后即可发布',
          '平台安全提示：谨防线下交易诈骗',
          '您有新的未读消息，快去查看吧',
        ]);
        relatedId = '';
        break;
    }

    notis.push({
      _id: `ntf_${pad(i + 1)}`,
      userId: user._id,
      user_nickname: user.nickname,
      type,
      type_label: NOTI_TYPE_LABEL[type],
      content,
      relatedId,
      read: Math.random() > 0.3,
      createdAt: daysAgo(rand(0, 14)),
    });
  }
  notis.sort((a, b) => b.createdAt - a.createdAt);
  return notis;
}

// ==================== 生成 favorites (50条) ====================
function genFavorites(users, petPosts, count = 50) {
  const favs = [];
  const seen = new Set();
  let attempts = 0;

  while (favs.length < count && attempts < count * 10) {
    attempts++;
    const user = users[rand(0, users.length - 1)];
    const post = petPosts[rand(0, petPosts.length - 1)];
    const key = `${user._id}_${post._id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    favs.push({
      _id: `fav_${pad(favs.length + 1)}`,
      userId: user._id,
      user_nickname: user.nickname,
      targetType: 'post',
      targetId: post._id,
      target_breed: post.breed,
      createdAt: daysAgo(rand(0, 60)),
    });
  }
  favs.sort((a, b) => b.createdAt - a.createdAt);
  return favs;
}

// ==================== 生成 reports (50条) ====================
function genReports(users, petPosts, sciencePosts, count = 50) {
  const reports = [];
  const targets = [];
  petPosts.slice(0, 20).forEach((p) => targets.push({ type: 'post', id: p._id, breed: p.breed }));
  sciencePosts.slice(0, 15).forEach((p) => targets.push({ type: 'science', id: p._id, breed: p.title }));
  users.slice(5, 20).forEach((u) => targets.push({ type: 'user', id: u._id, breed: u.nickname }));

  for (let i = 0; i < count; i++) {
    const reporter = users[rand(0, users.length - 1)];
    const target = pick(targets);
    const reason = pick(REPORT_REASONS);
    const status = pick(['pending', 'pending', 'pending', 'handled']);
    const priority = target.type === 'science' ? 'high' : pick(['normal', 'normal', 'high']);
    const aiResult = pick(['pass', 'review', 'block']);
    const details = [
      '内容疑似包含违规信息，请平台核查。',
      '看起来像是广告引流内容。',
      '重复发布了相同内容。',
      '敏感内容，已影响正常浏览。',
      '其他原因，详见举报类型。',
      '',
    ];

    reports.push({
      _id: `rep_${pad(i + 1)}`,
      reporterId: reporter._id,
      reporter_nickname: reporter.nickname,
      targetType: target.type,
      targetId: target.id,
      target_desc: target.breed,
      reason,
      reason_label: REPORT_REASONS_LABEL[reason],
      detail: pick(details),
      status,
      status_label: status === 'pending' ? '待处理' : '已处理',
      aiResult,
      aiResult_label: AI_REVIEW_LABEL[aiResult === 'block' ? 'blocked' : aiResult === 'review' ? 'review' : 'pass'],
      priority,
      priority_label: priority === 'high' ? '高优先' : '普通',
      handlerId: status === 'handled' ? 'operator_' + pad(rand(1, 5)) : '',
      createdAt: daysAgo(rand(1, 90)),
      reviewedAt: status === 'handled' ? daysAgo(rand(0, 10)) : 0,
    });
  }
  reports.sort((a, b) => b.createdAt - a.createdAt);
  return reports;
}

// ==================== 生成 review_records (50条) ====================
function genReviewRecords(petPosts, sciencePosts, reports, count = 50) {
  const records = [];
  // 为部分领养帖和科普帖生成审核记录
  const reviewTargets = [];
  petPosts.slice(0, 25).forEach((p) => reviewTargets.push({ type: 'post', id: p._id, desc: p.breed }));
  sciencePosts.slice(0, 15).forEach((p) => reviewTargets.push({ type: 'science', id: p._id, desc: p.title }));
  reports.slice(0, 10).forEach((r) => reviewTargets.push({ type: 'report', id: r._id, desc: r.reason_label }));

  for (let i = 0; i < count; i++) {
    const target = pick(reviewTargets);
    const aiResult = pick(['pass', 'pass', 'pass', 'review', 'block']);
    const riskLevel = aiResult === 'block' ? 'high' : aiResult === 'review' ? 'medium' : 'low';
    const reasons = {
      pass: ['内容合规', '符合平台规范', '安全审核通过'],
      review: ['疑似需人工复核', '边界内容', '不确定是否合规'],
      block: ['含有违规词汇', '疑似广告引流', '敏感内容命中', '虚假信息嫌疑'],
    };
    const confidence = (rand(60, 99) / 100).toFixed(2);

    records.push({
      _id: `rev_${pad(i + 1)}`,
      targetType: target.type,
      targetId: target.id,
      target_desc: target.desc,
      aiResult,
      aiResult_label: AI_REVIEW_LABEL[aiResult === 'block' ? 'blocked' : aiResult === 'review' ? 'review' : 'pass'],
      riskLevel,
      riskLevel_label: RISK_LABEL[riskLevel],
      reason: pick(reasons[aiResult]),
      confidence,
      handlerId: aiResult === 'review' ? 'operator_' + pad(rand(1, 5)) : 'ai_system',
      decision: aiResult === 'pass' ? '通过' : aiResult === 'review' ? '转人工' : '拦截',
      createdAt: daysAgo(rand(0, 30)),
    });
  }
  records.sort((a, b) => b.createdAt - a.createdAt);
  return records;
}

// ==================== 生成 appeals (50条) ====================
function genAppeals(users, petPosts, sciencePosts, count = 50) {
  const appeals = [];
  const petBlocked = petPosts.filter((p) => p.aiReviewStatus === 'blocked');
  const sciBlocked = sciencePosts.filter((p) => p.status === 'blocked');

  const reasons = ['误判拦截', '内容已修改', '不符合实际情况', '规则适用不当', '其他'];
  const details = [
    '我的帖子内容完全合规，怀疑是 AI 审核误判，请平台重新审核。',
    '我已根据提示修改了内容，请重新审核。',
    '内容描述与实际不符，建议人工复核。',
    '该内容在同类平台均正常发布，希望贵平台能公正处理。',
    '首次使用平台不熟悉规则，望给一次改正机会。',
  ];

  for (let i = 0; i < count; i++) {
    const user = users[rand(0, users.length - 1)];
    const usePet = Math.random() > 0.4;
    const post = usePet
      ? (petBlocked.length > 0 ? pick(petBlocked) : petPosts[rand(0, petPosts.length - 1)])
      : (sciBlocked.length > 0 ? pick(sciBlocked) : sciencePosts[rand(0, sciencePosts.length - 1)]);
    const reason = pick(reasons);
    const status = pick(['pending', 'pending', 'reviewed', 'approved', 'rejected']);
    const handlerNotes = {
      approved: ['内容复核后无违规，已恢复上架。', '误判确认，帖子已重新公开。', '申诉通过，已解除限制。'],
      rejected: ['经复核，内容确实存在违规，申诉驳回。', '不符合平台规范，建议修改后重新发布。', '规则适用正确，无法放行。'],
      reviewed: ['已收到申诉，正在安排人工复核。'],
      pending: [''],
    };

    appeals.push({
      _id: `apl_${pad(i + 1)}`,
      userId: user._id,
      user_nickname: user.nickname,
      reviewRecordId: `rev_${pad(rand(1, 50))}`,
      postId: post._id,
      post_desc: post.breed || post.title,
      reason,
      detail: pick(details),
      status,
      status_label: APPEAL_STATUS_LABEL[status],
      handlerId: status !== 'pending' ? 'operator_' + pad(rand(1, 5)) : '',
      handlerNote: pick(handlerNotes[status]),
      createdAt: daysAgo(rand(1, 60)),
      reviewedAt: status !== 'pending' ? daysAgo(rand(0, 10)) : 0,
    });
  }
  appeals.sort((a, b) => b.createdAt - a.createdAt);
  return appeals;
}

// ==================== 日期字段转换 ====================
function convertTimestamps(obj) {
  const result = {};
  Object.keys(obj).forEach((k) => {
    if (typeof obj[k] === 'number' && (k.includes('At') || k.includes('time') || k.includes('Time') || k === 'createdAt' || k === 'updatedAt' || k === 'lastLoginAt')) {
      result[k] = obj[k] ? toDate(obj[k]) : '';
    } else {
      result[k] = obj[k];
    }
  });
  return result;
}

// ==================== 主流程 ====================
function main() {
  console.log('🚀 开始生成宠物领养与互助平台数据库...\n');

  const users = genUsers(60);
  console.log(`  ✅ users (用户表): ${users.length} 条`);

  const petPosts = genPetPosts(users, 55);
  console.log(`  ✅ pet_posts (领养帖表): ${petPosts.length} 条`);

  const sciencePosts = genSciencePosts(users, 50);
  console.log(`  ✅ science_posts (科普帖表): ${sciencePosts.length} 条`);

  const conversations = genConversations(users, petPosts, 50);
  console.log(`  ✅ conversations (领养会话表): ${conversations.length} 条`);

  const messages = genMessages(users, conversations, 60);
  console.log(`  ✅ messages (消息表): ${messages.length} 条`);

  const notifications = genNotifications(users, petPosts, conversations, 60);
  console.log(`  ✅ notifications (通知表): ${notifications.length} 条`);

  const favorites = genFavorites(users, petPosts, 50);
  console.log(`  ✅ favorites (收藏表): ${favorites.length} 条`);

  const reports = genReports(users, petPosts, sciencePosts, 50);
  console.log(`  ✅ reports (举报表): ${reports.length} 条`);

  const reviewRecords = genReviewRecords(petPosts, sciencePosts, reports, 50);
  console.log(`  ✅ review_records (AI审核记录表): ${reviewRecords.length} 条`);

  const appeals = genAppeals(users, petPosts, sciencePosts, 50);
  console.log(`  ✅ appeals (申诉表): ${appeals.length} 条`);

  console.log(`\n📊 共计 ${users.length + petPosts.length + sciencePosts.length + conversations.length + messages.length + notifications.length + favorites.length + reports.length + reviewRecords.length + appeals.length} 条数据`);

  // 导出 Excel
  const wb = XLSX.utils.book_new();

  const tables = [
    { name: 'users', title: '用户表', desc: '平台注册用户，通过微信 openid 或手机号登录', data: users },
    { name: 'pet_posts', title: '领养帖表', desc: '用户发布的待领养宠物帖子', data: petPosts },
    { name: 'science_posts', title: '科普帖表', desc: '用户发布的养宠经验与科普文章', data: sciencePosts },
    { name: 'conversations', title: '领养会话表', desc: '领养意向沟通会话（发帖人 ↔ 领养人）', data: conversations },
    { name: 'messages', title: '消息表', desc: '会话中的聊天消息', data: messages },
    { name: 'notifications', title: '通知表', desc: '系统/业务通知推送', data: notifications },
    { name: 'favorites', title: '收藏表', desc: '用户收藏的领养帖子', data: favorites },
    { name: 'reports', title: '举报表', desc: '用户对违规内容的举报记录', data: reports },
    { name: 'review_records', title: 'AI审核记录表', desc: 'AI 内容审核可审计日志', data: reviewRecords },
    { name: 'appeals', title: '申诉表', desc: '用户对审核拦截的申诉', data: appeals },
  ];

  tables.forEach((t) => {
    const converted = t.data.map(convertTimestamps);
    const ws = XLSX.utils.json_to_sheet(converted);
    // 设置列宽
    const keys = Object.keys(converted[0] || {});
    ws['!cols'] = keys.map(() => ({ wch: 18 }));
    XLSX.utils.book_append_sheet(wb, ws, t.title.slice(0, 20));
    console.log(`  📄 写入工作表: ${t.title} (${t.data.length} 行)`);
  });

  const outPath = path.join(__dirname, '..', 'pet_adoption_data.xlsx');
  XLSX.writeFile(wb, outPath);
  console.log(`\n✅ Excel 文件已生成: ${outPath}`);

  // 同时导出 JSON（可用于初始化 mock 数据库）
  const jsonOut = path.join(__dirname, '..', 'src', 'constants', 'seed_data.json');
  const seedJson = {
    generatedAt: new Date().toISOString(),
    tables: tables.reduce((acc, t) => {
      acc[t.name] = t.data;
      return acc;
    }, {}),
  };
  fs.writeFileSync(jsonOut, JSON.stringify(seedJson, null, 2), 'utf8');
  console.log(`✅ JSON 种子数据已生成: ${jsonOut}`);
}

main();

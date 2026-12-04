<template>
  <view class="science-post">
    <!-- 发布说明 -->
    <view class="intro">
      <text class="intro-emoji">💡</text>
      <view class="intro-text">
        <view class="intro-title">发布后自动审核与归类</view>
        <view class="intro-desc">
          AI 审核通过后按内容主题自动归入「喂养 / 健康医疗 / 行为训练 / 领养须知 / 其他」
        </view>
      </view>
    </view>

    <!-- 封面 -->
    <view class="block">
      <text class="label">封面图 <text class="optional">（选填）</text></text>
      <view v-if="form.cover" class="cover-preview" @click="pickCover">
        <image class="cover-img" :src="form.cover" mode="aspectFill" />
        <view class="cover-del" @click.stop="removeCover">×</view>
      </view>
      <view v-else class="cover-add" @click="pickCover">
        <text class="plus">＋</text>
      </view>
    </view>

    <!-- 标题 -->
    <view class="block">
      <text class="label required">标题</text>
      <input
        v-model="form.title"
        class="field"
        :class="{ err: errors.title }"
        placeholder="如：幼猫喂养的 5 个常见误区"
        placeholder-class="ph"
        maxlength="40"
        @input="errors.title = ''"
      />
      <view v-if="errors.title" class="err-text">{{ errors.title }}</view>
    </view>

    <!-- 正文 -->
    <view class="block">
      <text class="label required">正文</text>
      <textarea
        v-model="form.content"
        class="field content-field"
        :class="{ err: errors.content }"
        placeholder="分享你的养宠经验、踩坑记录或护理心得（AI 将进行内容审核与自动归类）"
        placeholder-class="ph"
        maxlength="5000"
        @input="errors.content = ''"
      />
      <view v-if="errors.content" class="err-text">{{ errors.content }}</view>
    </view>

    <!-- 分类说明 -->
    <view class="tip">
      无需手动选择分类，系统会根据标题与正文自动归类；主题不明确时会暂归「其他」，由运营复核调整。
    </view>

    <!-- 底部提交 -->
    <view class="footer">
      <view
        class="btn block"
        :class="{ disabled: scienceStore.submitting }"
        @click="submit"
      >{{ scienceStore.submitting ? '提交中…' : '提交并进入 AI 审核' }}</view>
    </view>

    <!-- 审核 / 归类结果 -->
    <view v-if="result.show" class="scrim">
      <view class="modal">
        <view class="mi" :class="result.tone">{{ result.glyph }}</view>
        <view class="mtitle">{{ result.title }}</view>
        <view class="mtext">{{ result.text }}</view>
        <view v-if="result.sub" class="msub">{{ result.sub }}</view>
        <view class="btn block" @click="onResultConfirm">好的</view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref, reactive } from 'vue';
import { onShow } from '@dcloudio/uni-app';
import { useScienceStore } from '@/store/science';
import { useUserStore } from '@/store/user';
import { chooseImages, uploadImage } from '@/utils/upload';
import { SCIENCE_CATEGORY_LABEL } from '@/constants/enum';
import { canPublishOrAdopt, checkMinor } from '@/utils/minor';

const scienceStore = useScienceStore();
const userStore = useUserStore();

const form = reactive({
  title: '',
  content: '',
  cover: '',
});
const errors = reactive({ title: '', content: '' });
const result = reactive({
  show: false,
  tone: 'ok',
  glyph: '✓',
  title: '',
  text: '',
  sub: '',
});

onShow(() => {
  if (!userStore.isLogin) {
    uni.$u.toast('请先登录');
    setTimeout(() => uni.navigateTo({ url: '/pages/login/index' }), 600);
  } else if (!userStore.mobileBound) {
    uni.showModal({
      title: '需绑定手机号',
      content: '发布前请先绑定手机号',
      success: () => uni.navigateTo({ url: '/pages/login/index' }),
    });
  }
});

async function pickCover() {
  const files = await chooseImages(1);
  if (!files.length) return;
  const url = await uploadImage(files[0]);
  form.cover = url;
}
function removeCover() {
  form.cover = '';
}

function validate() {
  errors.title = '';
  errors.content = '';
  const title = (form.title || '').trim();
  if (!title) {
    errors.title = '标题不能为空或只有空格';
    return false;
  }
  if (title.length < 4 || title.length > 40) {
    errors.title = '标题需 4~40 个字';
    return false;
  }
  if (!(form.content || '').trim()) {
    errors.content = '正文不能为空';
    return false;
  }
  return true;
}

function showResult({ title, text, sub = '', tone = 'ok', glyph = '✓' }) {
  result.title = title;
  result.text = text;
  result.sub = sub;
  result.tone = tone;
  result.glyph = glyph;
  result.show = true;
}

function submit() {
  if (!validate()) return;
  if (scienceStore.submitting) return;

  if (!userStore.isLogin) {
    return uni.showModal({
      title: '需先登录',
      success: () => uni.navigateTo({ url: '/pages/login/index' }),
    });
  }
  if (!canPublishOrAdopt(userStore.user)) {
    const { age } = checkMinor(userStore.user?.birthday);
    const hint = userStore.user?.birthday
      ? `当前年龄约 ${age} 岁，需年满 18 岁才能发布`
      : '平台需核实年龄后开放发布';
    return uni.showModal({ title: '未成年保护提示', content: hint, showCancel: false });
  }

  scienceStore
    .create({
      title: form.title.trim(),
      content: form.content.trim(),
      cover: form.cover,
    })
    .then((res) => {
      if (res.code !== 0) {
        return showResult({
          title: '提交失败',
          text: res.msg,
          tone: 'bad',
          glyph: '×',
        });
      }

      const { status, category, classified } = res.data;
      const categoryLabel = SCIENCE_CATEGORY_LABEL[category] || '其他';

      if (status === 'blocked') {
        return showResult({
          title: '未通过审核',
          text: '内容命中安全规则，已被拦截。',
          sub: '可修改后重新发布，或前往消息中心发起申诉。',
          tone: 'bad',
          glyph: '×',
        });
      }

      if (status === 'review') {
        return showResult({
          title: '审核中',
          text: '内容需人工复核，预计 5 分钟内完成。',
          sub: '审核通过后将自动归类并展示在科普列表。',
          tone: 'warn',
          glyph: '!',
        });
      }

      if (!classified) {
        return showResult({
          title: '已发布（待归类）',
          text: '审核通过，但内容主题不够明确。',
          sub: `已暂归入「${categoryLabel}」，运营会进一步归类。`,
          tone: 'warn',
          glyph: '!',
        });
      }

      showResult({
        title: '发布成功',
        text: 'AI 审核通过，已自动归类。',
        sub: `归类标签：「${categoryLabel}」`,
        tone: 'ok',
        glyph: '✓',
      });
    })
    .catch(() => {
      scienceStore.submitting = false;
      showResult({
        title: '提交失败',
        text: '网络或服务异常，请稍后重试。',
        tone: 'bad',
        glyph: '×',
      });
    });
}

function onResultConfirm() {
  result.show = false;
  uni.switchTab({ url: '/pages/science/list', fail: () => {} });
}
</script>

<style scoped lang="scss">
.science-post {
  min-height: 100vh;
  background: #f8f6f3;
  padding: 24rpx 32rpx calc(160rpx + env(safe-area-inset-bottom));
}
.intro {
  display: flex;
  align-items: flex-start;
  gap: 16rpx;
  background: #fdefe9;
  border-radius: 12rpx;
  padding: 22rpx 24rpx;
  .intro-emoji {
    font-size: 30rpx;
    line-height: 1.2;
  }
  .intro-title {
    font-size: 25rpx;
    font-weight: 700;
    color: #c23f1c;
  }
  .intro-desc {
    margin-top: 6rpx;
    font-size: 22rpx;
    line-height: 1.6;
    color: #a5674b;
  }
}
.block {
  margin-top: 32rpx;
}
.optional {
  font-weight: 400;
  color: #8a9099;
}
.ph {
  color: #b3b8bf;
}
.cover-add {
  width: 176rpx;
  height: 176rpx;
  border: 2rpx dashed #dcd5cd;
  border-radius: 12rpx;
  background: #fff;
  display: grid;
  place-items: center;
  .plus {
    font-size: 40rpx;
    color: #b9b2aa;
    line-height: 1;
  }
}
.cover-preview {
  position: relative;
  width: 176rpx;
  height: 176rpx;
  border-radius: 12rpx;
  overflow: hidden;
  .cover-img {
    width: 100%;
    height: 100%;
  }
  .cover-del {
    position: absolute;
    top: 8rpx;
    right: 8rpx;
    width: 36rpx;
    height: 36rpx;
    border-radius: 50%;
    background: rgba(30, 34, 38, 0.6);
    color: #fff;
    font-size: 26rpx;
    display: grid;
    place-items: center;
  }
}
.field {
  width: 100%;
  min-height: 92rpx;
  padding: 24rpx 28rpx;
  font-size: 26rpx;
  color: #1e2226;
  background: #fff;
  border: 1rpx solid #ede8e2;
  border-radius: 12rpx;
  &.err {
    border-color: #d64545;
    box-shadow: 0 0 0 6rpx rgba(214, 69, 69, 0.1);
  }
}
.content-field {
  height: 320rpx;
  line-height: 1.7;
}
.err-text {
  margin-top: 10rpx;
  font-size: 22rpx;
  color: #d64545;
}
.tip {
  margin-top: 28rpx;
  padding: 20rpx 24rpx;
  border: 2rpx dashed #e4ded7;
  border-radius: 12rpx;
  font-size: 22rpx;
  line-height: 1.65;
  color: #8a9099;
  background: #fffdfb;
}
.footer {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 18rpx 32rpx calc(18rpx + env(safe-area-inset-bottom));
  background: #fff;
  border-top: 1rpx solid #ede8e2;
  z-index: 30;
}

/* 结果弹层 */
.scrim {
  position: fixed;
  inset: 0;
  background: rgba(20, 22, 25, 0.45);
  display: grid;
  place-items: center;
  z-index: 99;
  padding: 0 56rpx;
}
.modal {
  width: 100%;
  background: #fff;
  border-radius: 22rpx;
  padding: 44rpx 36rpx 36rpx;
  text-align: center;
  box-shadow: 0 24rpx 80rpx rgba(0, 0, 0, 0.24);
}
.mi {
  width: 108rpx;
  height: 108rpx;
  border-radius: 50%;
  margin: 0 auto 22rpx;
  display: grid;
  place-items: center;
  font-size: 50rpx;
  font-weight: 700;
  color: #2e9e7e;
  background: #e9f7f1;
  &.warn {
    color: #a56e17;
    background: #fdf4e5;
  }
  &.bad {
    color: #a93232;
    background: #fbebeb;
  }
}
.mtitle {
  font-size: 32rpx;
  font-weight: 800;
  color: #1e2226;
}
.mtext {
  margin-top: 12rpx;
  font-size: 26rpx;
  color: #4b5563;
  line-height: 1.6;
}
.msub {
  margin-top: 8rpx;
  font-size: 23rpx;
  color: #8a9099;
  line-height: 1.6;
}
.modal .btn {
  margin-top: 32rpx;
}

@media (min-width: 1024px) {
  .science-post {
    max-width: 720px;
    margin: 0 auto;
    padding: 24px 0 120px;
  }
  .footer {
    left: 50%;
    transform: translateX(-50%);
    width: 720px;
    border-radius: 16px 16px 0 0;
    padding: 12px 0;
  }
  .intro-desc,
  .tip {
    font-size: 13px;
  }
  .field {
    font-size: 13px;
  }
}
</style>

<template>
  <view class="profile">
    <view class="avatar-row" @click="changeAvatar">
      <u-avatar :src="form.avatar" size="120" />
      <text class="tip">点击更换头像</text>
    </view>

    <u-form label-position="top" class="form">
      <u-form-item label="昵称">
        <u-input v-model="form.nickname" placeholder="请输入昵称" />
      </u-form-item>

      <u-form-item label="出生日期">
        <u-datetime-picker
          :show="showCalendar"
          v-model="pickerValue"
          mode="date"
          :min-date="minBirthday"
          :max-date="maxBirthday"
          :close-on-click-overlay="true"
          @confirm="onBirthdayConfirm"
          @cancel="showCalendar = false"
          @close="showCalendar = false"
        />
        <view class="birthday-row" @click="openBirthdayPicker">
          <text class="birthday-text" :class="{ placeholder: !form.birthday }">
            {{ form.birthday || '请选择出生日期（必填）' }}
          </text>
          <u-icon name="arrow-right" size="28" color="#c0c4cc" />
        </view>
        <view class="age-hint" v-if="form.birthday">
          <text :class="ageState === 'minor' ? 'age-minor' : 'age-adult'">
            计算年龄：{{ calculatedAge }} 岁
            <text v-if="ageState === 'minor'" class="age-tag">（未成年，暂不可发布/领养）</text>
            <text v-else class="age-tag ok">（已满 18 岁）</text>
          </text>
        </view>
      </u-form-item>

      <u-form-item label="所在城市" required>
        <LocationPicker :model-value="form.location" @update:model-value="onLocationChange" />
      </u-form-item>

      <u-form-item label="个人简介">
        <u-textarea v-model="form.bio" placeholder="一句话介绍自己，帮助他人了解你" height="160" />
      </u-form-item>
    </u-form>

    <view class="warn-tip" v-if="ageState === 'minor'">
      <u-icon name="info-circle-fill" color="#E8A33D" size="28" />
      <text>根据平台未成年保护政策，未满 18 岁暂不可发布领养帖或作为领养人。完成实名认证后可解除限制。</text>
    </view>

    <view class="bottom-bar">
      <u-button
        type="primary"
        text="保存资料"
        :loading="saving"
        :disabled="!canSave"
        @click="save"
      />
    </view>
  </view>
</template>

<script setup>
import { computed, reactive, ref } from 'vue';
import { onShow } from '@dcloudio/uni-app';
import { useUserStore } from '@/store/user';
import { chooseImages, uploadImage } from '@/utils/upload';
import { checkMinor } from '@/utils/minor';
import { validateLocation, findLocationByNames } from '@/utils/region';
import LocationPicker from '@/components/location-picker.vue';

const userStore = useUserStore();
const saving = ref(false);
const showCalendar = ref(false);

const form = reactive({
  nickname: '',
  avatar: '',
  birthday: '',
  location: {
    province: '',
    provinceCode: '',
    city: '',
    cityCode: '',
    district: '',
    districtCode: '',
    address: '',
  },
  bio: '',
});

/** 出生日期选择器当前值 */
const pickerValue = ref('');

/** 可选范围：默认年龄基准（未填写时从 2000 年开始，避免从今天往回滚动 200 年） */
const DEFAULT_BIRTHDAY = '2000-01-01';

/** 最早可选：200 年前的今天（每次打开选择器时刷新） */
const minBirthday = ref(0);
/** 最晚可选：今天（生日不能是未来，每次打开选择器时刷新） */
const maxBirthday = ref(0);
/** 日期刷新标记：让年龄计算在“今天”变化后重新求值 */
const dayTick = ref(0);

/** 以当前系统时间为基准刷新可选范围，保证“今天”随日期变化 */
function refreshBirthdayRange() {
  const now = new Date();

  const min = new Date(now);
  min.setFullYear(min.getFullYear() - 200);
  min.setHours(0, 0, 0, 0);

  const max = new Date(now);
  max.setHours(23, 59, 59, 999);

  minBirthday.value = min.getTime();
  maxBirthday.value = max.getTime();
  dayTick.value += 1;
}

function openBirthdayPicker() {
  refreshBirthdayRange();
  pickerValue.value = form.birthday || DEFAULT_BIRTHDAY;
  showCalendar.value = true;
}

const calculatedAge = computed(() => {
  dayTick.value; // 依赖日期刷新
  if (!form.birthday) return 0;
  const { age } = checkMinor(form.birthday);
  return age;
});

const ageState = computed(() => {
  dayTick.value; // 依赖日期刷新
  if (!form.birthday) return 'unknown';
  return checkMinor(form.birthday).isMinor ? 'minor' : 'adult';
});

const canSave = computed(() => {
  return (
    form.nickname.trim().length >= 2 &&
    form.nickname.trim().length <= 20 &&
    !saving.value
  );
});

onShow(() => {
  refreshBirthdayRange();
  const u = userStore.user || {};
  form.nickname = u.nickname || '';
  form.avatar = u.avatar || '';
  form.birthday = u.birthday || '';
  form.location = findLocationByNames({
    province: u.province || '',
    city: u.city || '',
    district: u.district || '',
    address: u.address || '',
  });
  form.bio = u.bio || '';
});

/** 地区选择联动回写 */
function onLocationChange(value) {
  form.location = value;
}

async function changeAvatar() {  const paths = await chooseImages(1);
  if (!paths.length) return;
  const url = await uploadImage(paths[0]);
  form.avatar = url;
}

/** 把选择器返回值（毫秒/秒时间戳、Date、日期字符串）统一格式化为 YYYY-MM-DD */
function toDateStr(value) {
  if (value === null || value === undefined || value === '') return '';
  let date = null;

  if (value instanceof Date) {
    date = value;
  } else {
    const str = String(value);
    // 纯数字视为时间戳：10 位为秒级，11-13 位为毫秒级
    if (/^\d{10,13}$/.test(str)) {
      date = new Date(str.length === 10 ? Number(str) * 1000 : Number(str));
    } else {
      const parsed = new Date(str.replace(/-/g, '/'));
      if (!Number.isNaN(parsed.getTime())) date = parsed;
    }
  }

  if (!date || Number.isNaN(date.getTime())) return '';
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

function onBirthdayConfirm(e) {
  // u-datetime-picker confirm 返回 { value, mode }，mode=date 时 value 为毫秒时间戳
  const raw = e && e.value !== undefined ? e.value : pickerValue.value;
  const iso = toDateStr(raw);
  if (iso) form.birthday = iso;
  showCalendar.value = false;
}

function validate() {
  if (!form.nickname.trim()) return '昵称不能为空';
  if (form.nickname.trim().length < 2) return '昵称至少 2 个字符';
  if (form.nickname.trim().length > 20) return '昵称最多 20 个字符';
  if (form.birthday) {
    const b = new Date(form.birthday);
    const now = new Date();
    if (b > now) return '出生日期不能晚于今天';
    if (now.getFullYear() - b.getFullYear() > 200) return '请填写有效的出生日期';
  }
  const locationError = validateLocation(form.location);
  if (locationError) return locationError;
  return '';
}

function save() {
  const err = validate();
  if (err) return uni.$u.toast(err);

  saving.value = true;
  const loc = form.location;
  const patch = {
    nickname: form.nickname.trim(),
    avatar: form.avatar,
    birthday: form.birthday,
    province: loc.province,
    city: loc.city,
    district: loc.district,
    address: (loc.address || '').trim(),
    bio: form.bio.trim(),
  };

  userStore.updateProfile(patch).then((res) => {
    saving.value = false;
    if (res.code === 0) {
      uni.$u.toast('资料已保存');
      setTimeout(() => uni.navigateBack(), 600);
    } else {
      uni.$u.toast(res.msg || '保存失败');
    }
  });
}
</script>

<style scoped lang="scss">
.profile {
  min-height: 100vh;
  background: #f8f6f3;
  padding: 30rpx 24rpx 180rpx;

  .avatar-row {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12rpx;
    margin-bottom: 30rpx;

    .tip { font-size: 22rpx; color: #909399; }
  }

  .form {
    background: #fff;
    border-radius: 24rpx;
    padding: 16rpx 24rpx;
    margin-bottom: 24rpx;

    :deep(.u-form-item) {
      padding: 20rpx 0;
      border-bottom: 1rpx solid #f0efe9;
      &:last-child { border-bottom: none; }
    }
  }

  .birthday-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 16rpx 0;

    .birthday-text {
      font-size: 28rpx;
      color: #303133;

      &.placeholder {
        color: #c0c4cc;
      }
    }
  }

  .age-hint {
    padding-top: 8rpx;

    .age-minor {
      color: #E8A33D;
    }

    .age-adult {
      color: #2E9E7E;
    }

    .age-tag {
      font-size: 22rpx;
      margin-left: 8rpx;
      color: #E8A33D;

      &.ok { color: #2E9E7E; }
    }
  }

  .warn-tip {
    display: flex;
    gap: 12rpx;
    align-items: flex-start;
    background: #FFF9EC;
    border: 1rpx solid #FCE4B0;
    border-radius: 16rpx;
    padding: 20rpx;
    font-size: 24rpx;
    color: #9B6A1C;
    margin-bottom: 24rpx;
  }

  .bottom-bar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    padding: 20rpx 24rpx calc(20rpx + env(safe-area-inset-bottom));
    background: #fff;
    box-shadow: 0 -2rpx 20rpx rgba(0, 0, 0, 0.04);

    :deep(.u-button) { width: 100%; }
  }
}
</style>

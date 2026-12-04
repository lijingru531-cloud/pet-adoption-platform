<template>
  <view class="filter-bar">
    <scroll-view class="chip-scroll" scroll-x :show-scrollbar="false">
      <view class="chip-row">
        <text
          v-for="c in chips"
          :key="c.key"
          class="chip"
          :class="{ on: isActive(c.key) }"
          @click="pick(c.key)"
        >{{ c.text }}</text>
      </view>
    </scroll-view>
    <view v-if="filter.city" class="city-row">
      <text class="tag brand">{{ filter.city }} ×</text>
      <text class="city-clear" @click="clearCity">清除</text>
    </view>
  </view>
</template>

<script setup>
import { computed } from 'vue';
import { SPECIES, HEALTH_STATUS } from '@/constants/enum';

const emit = defineEmits(['change']);
const props = defineProps({
  filter: { type: Object, default: () => ({}) },
});

const chips = [
  { key: 'all', text: '全部' },
  { key: 'cat', text: '猫' },
  { key: 'dog', text: '狗' },
  { key: 'young', text: '幼年' },
  { key: 'neutered', text: '已绝育' },
  { key: 'vaccinated', text: '疫苗齐全' },
];

const hasFilter = computed(
  () =>
    !!props.filter.species ||
    !!props.filter.healthStatus ||
    props.filter.ageMax != null ||
    !!props.filter.city
);

function isActive(key) {
  const f = props.filter;
  if (key === 'all') return !hasFilter.value;
  if (key === 'cat') return f.species === SPECIES.CAT;
  if (key === 'dog') return f.species === SPECIES.DOG;
  if (key === 'young') return f.ageMax === 12;
  if (key === 'neutered') return f.healthStatus === HEALTH_STATUS.NEUTERED;
  if (key === 'vaccinated') return f.healthStatus === HEALTH_STATUS.VACCINATED;
  return false;
}

function emitPatch(patch) {
  emit('change', { ...props.filter, ...patch });
}

function pick(key) {
  const f = props.filter;
  if (key === 'all') {
    return emitPatch({ species: '', gender: '', healthStatus: '', ageMax: null, ageMin: null });
  }
  if (key === 'cat' || key === 'dog') {
    const value = key === 'cat' ? SPECIES.CAT : SPECIES.DOG;
    return emitPatch({ species: f.species === value ? '' : value });
  }
  if (key === 'young') {
    return emitPatch({ ageMax: f.ageMax === 12 ? null : 12, ageMin: null });
  }
  if (key === 'neutered') {
    const value = HEALTH_STATUS.NEUTERED;
    return emitPatch({ healthStatus: f.healthStatus === value ? '' : value });
  }
  if (key === 'vaccinated') {
    const value = HEALTH_STATUS.VACCINATED;
    return emitPatch({ healthStatus: f.healthStatus === value ? '' : value });
  }
}

function clearCity() {
  emitPatch({ city: '' });
}
</script>

<style scoped lang="scss">
.filter-bar {
  .chip-scroll {
    width: 100%;
    white-space: nowrap;
  }
  .chip-row {
    display: inline-flex;
    gap: 14rpx;
    padding: 4rpx 2rpx 8rpx;
  }
  .city-row {
    display: flex;
    align-items: center;
    gap: 12rpx;
    margin-top: 8rpx;
  }
  .city-clear {
    font-size: 22rpx;
    color: #8a9099;
  }
}
</style>

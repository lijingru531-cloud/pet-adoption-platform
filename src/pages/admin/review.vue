<template>
  <view class="admin">
    <!-- 侧栏 -->
    <view class="aside">
      <view class="brand">
        <text class="mark">鲤</text>
        <text class="brand-text">锦鲤运营后台</text>
      </view>
      <view class="nav">
        <view class="mi" :class="{ on: tab === 'report' }" @click="tab = 'report'">举报复核</view>
        <view class="mi" :class="{ on: tab === 'appeal' }" @click="tab = 'appeal'">申诉处理</view>
        <view class="mi muted">内容管理</view>
        <view class="mi muted">用户管理</view>
        <view class="mi muted">分类纠错</view>
        <view class="mi muted">数据看板</view>
      </view>
      <view class="aside-foot">独立后台 · 仅管理员可访问</view>
    </view>

    <!-- 主区 -->
    <view class="amain">
      <view class="ahead">
        <view class="ahead-txt">
          <view class="atitle">{{ tab === 'report' ? '举报复核' : '申诉处理' }}</view>
          <view class="asub">高优先：科普虚假医疗建议优先处理</view>
        </view>
        <view class="btn sm" @click="load">刷新队列</view>
      </view>

      <view class="kpi">
        <view class="k">
          <text class="num danger">{{ highCount }}</text>
          <text class="lab">高优先待处理</text>
        </view>
        <view class="k">
          <text class="num">{{ normalCount }}</text>
          <text class="lab">普通待处理</text>
        </view>
        <view class="k">
          <text class="num">{{ reports.length + appeals.length }}</text>
          <text class="lab">待处理总数</text>
        </view>
        <view class="k">
          <text class="num ok">{{ appeals.length }}</text>
          <text class="lab">待处理申诉</text>
        </view>
      </view>

      <view class="panel">
        <view class="tabs">
          <view class="tab" :class="{ on: tab === 'report' }" @click="tab = 'report'">
            举报 ({{ reports.length }})
          </view>
          <view class="tab" :class="{ on: tab === 'appeal' }" @click="tab = 'appeal'">
            申诉 ({{ appeals.length }})
          </view>
        </view>

        <!-- 举报队列 -->
        <view v-if="tab === 'report'" class="queue">
          <view v-if="reports.length === 0" class="empty">暂无待处理举报</view>
          <view
            v-for="r in reports"
            :key="r._id"
            class="row-card"
            :class="{ high: r.priority === 'high' }"
          >
            <view class="row-top">
              <text v-if="r.priority === 'high'" class="tag bad">高优先</text>
              <text v-else class="tag">普通</text>
              <text class="tag">{{ targetLabel(r.targetType) }}</text>
              <text class="caption time">{{ formatTime(r.createdAt) }}</text>
            </view>
            <view class="row-reason">{{ r.reason }}</view>
            <view class="row-body">
              <text class="ai">AI 判定：{{ r.aiResult || 'pending' }}</text>
              <text v-if="r.detail" class="detail">说明：{{ r.detail }}</text>
            </view>
            <view class="row-actions">
              <view class="chip danger" @click="decideReport(r._id, 'block')">下架</view>
              <view class="chip" @click="decideReport(r._id, 'pass')">驳回举报</view>
            </view>
          </view>
        </view>

        <!-- 申诉队列 -->
        <view v-else class="queue">
          <view v-if="appeals.length === 0" class="empty">暂无待处理申诉</view>
          <view v-for="a in appeals" :key="a._id" class="row-card">
            <view class="row-top">
              <text class="tag warn">申诉</text>
              <text class="caption time">{{ formatTime(a.createdAt) }}</text>
            </view>
            <view class="row-reason">原因：{{ a.reason }}</view>
            <view class="row-body">
              <text class="detail">{{ a.detail }}</text>
            </view>
            <view class="row-actions">
              <view class="chip ok" @click="decideAppeal(a._id, 'approved')">通过 / 恢复</view>
              <view class="chip" @click="decideAppeal(a._id, 'rejected')">驳回</view>
            </view>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script setup>
import { onShow } from '@dcloudio/uni-app';
import { ref, computed } from 'vue';
import { listReports, decideReport as decideReportApi } from '@/api/report';
import { listAppeals, decideAppeal as decideAppealApi } from '@/api/appeal';

const tab = ref('report');
const reports = ref([]);
const appeals = ref([]);

const highCount = computed(() => reports.value.filter((r) => r.priority === 'high').length);
const normalCount = computed(() => reports.value.filter((r) => r.priority !== 'high').length);

onShow(() => load());

async function load() {
  const [r1, r2] = await Promise.all([listReports(), listAppeals()]);
  if (r1.code === 0) reports.value = r1.data;
  if (r2.code === 0) appeals.value = r2.data.filter((a) => a.status === 'pending');
}

async function decideReport(id, decision) {
  const res = await decideReportApi(id, decision);
  if (res.code === 0) {
    uni.$u.toast(`已${decision === 'pass' ? '驳回举报' : '下架'}`);
    load();
  } else {
    uni.$u.toast(res.msg);
  }
}

async function decideAppeal(id, decision) {
  const res = await decideAppealApi(id, decision);
  if (res.code === 0) {
    uni.$u.toast(`已${decision === 'approved' ? '通过' : '驳回'}`);
    load();
  } else {
    uni.$u.toast(res.msg);
  }
}

function targetLabel(t) {
  return { post: '领养帖', science: '科普帖' }[t] || t;
}

function formatTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes()
  ).padStart(2, '0')}`;
}
</script>

<style scoped lang="scss">
.admin {
  display: flex;
  min-height: 100vh;
  background: #f3f1ee;
}
.aside {
  width: 220rpx;
  flex: 0 0 220rpx;
  background: #24504d;
  color: #fff;
  padding: 32rpx 20rpx;
  display: flex;
  flex-direction: column;
  .brand {
    display: flex;
    align-items: center;
    gap: 12rpx;
    padding: 0 8rpx 30rpx;
  }
  .mark {
    width: 52rpx;
    height: 52rpx;
    border-radius: 16rpx;
    background: #e4572e;
    color: #fff;
    font-size: 26rpx;
    font-weight: 800;
    display: grid;
    place-items: center;
  }
  .brand-text {
    font-size: 24rpx;
    font-weight: 700;
  }
  .nav {
    display: flex;
    flex-direction: column;
    gap: 8rpx;
  }
  .mi {
    padding: 18rpx 20rpx;
    border-radius: 12rpx;
    font-size: 24rpx;
    color: rgba(255, 255, 255, 0.72);
    &.on {
      background: rgba(255, 255, 255, 0.14);
      color: #fff;
      font-weight: 700;
    }
    &.muted {
      opacity: 0.5;
    }
  }
  .aside-foot {
    margin-top: auto;
    padding: 24rpx 8rpx 0;
    font-size: 19rpx;
    line-height: 1.6;
    color: rgba(255, 255, 255, 0.45);
  }
}
.amain {
  flex: 1;
  min-width: 0;
  padding: 32rpx;
}
.ahead {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20rpx;
  margin-bottom: 26rpx;
  .atitle {
    font-size: 36rpx;
    font-weight: 800;
    color: #1e2226;
  }
  .asub {
    margin-top: 8rpx;
    font-size: 22rpx;
    color: #8a9099;
  }
}
.kpi {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16rpx;
  margin-bottom: 26rpx;
  .k {
    background: #fff;
    border: 1rpx solid #ede8e2;
    border-radius: 14rpx;
    padding: 22rpx;
    display: flex;
    flex-direction: column;
    gap: 6rpx;
  }
  .num {
    font-size: 40rpx;
    font-weight: 800;
    color: #1e2226;
    &.danger {
      color: #d64545;
    }
    &.ok {
      color: #2e9e7e;
    }
  }
  .lab {
    font-size: 21rpx;
    color: #8a9099;
  }
}
.panel {
  background: #fff;
  border: 1rpx solid #ede8e2;
  border-radius: 16rpx;
  overflow: hidden;
}
.tabs {
  display: flex;
  gap: 8rpx;
  padding: 16rpx 20rpx 0;
  border-bottom: 1rpx solid #ede8e2;
  .tab {
    padding: 16rpx 24rpx;
    font-size: 25rpx;
    color: #4b5563;
    border-bottom: 4rpx solid transparent;
    &.on {
      color: #c23f1c;
      font-weight: 700;
      border-bottom-color: #e4572e;
    }
  }
}
.queue {
  padding: 20rpx;
  display: flex;
  flex-direction: column;
  gap: 16rpx;
}
.empty {
  padding: 100rpx 0;
  text-align: center;
  font-size: 24rpx;
  color: #8a9099;
}
.row-card {
  border: 1rpx solid #ede8e2;
  border-left: 6rpx solid #24504d;
  border-radius: 12rpx;
  padding: 22rpx 24rpx;
  background: #fff;
  &.high {
    border-left-color: #d64545;
    background: #fffbfb;
  }
}
.row-top {
  display: flex;
  align-items: center;
  gap: 12rpx;
  flex-wrap: wrap;
}
.time {
  margin-left: auto;
}
.row-reason {
  margin-top: 12rpx;
  font-size: 27rpx;
  font-weight: 600;
  color: #1e2226;
}
.row-body {
  margin-top: 8rpx;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
  font-size: 22rpx;
  color: #8a9099;
  .ai {
    color: #c23f1c;
  }
}
.row-actions {
  margin-top: 18rpx;
  display: flex;
  gap: 14rpx;
  justify-content: flex-end;
  .chip.danger {
    border-color: #f6c9b8;
    color: #c23f1c;
  }
  .chip.ok {
    border-color: #cdeadf;
    color: #1f7c61;
  }
}

@media (min-width: 1024px) {
  .aside {
    width: 220px;
    flex: 0 0 220px;
    padding: 28px 16px;
  }
  .aside .brand-text {
    font-size: 15px;
  }
  .aside .mi {
    font-size: 14px;
    padding: 10px 14px;
  }
  .amain {
    padding: 28px 32px 48px;
  }
  .ahead .atitle {
    font-size: 22px;
  }
  .kpi .num {
    font-size: 26px;
  }
  .row-reason {
    font-size: 14px;
  }
  .row-body {
    font-size: 12px;
  }
  .row-card {
    display: grid;
    grid-template-columns: 1fr auto;
    grid-template-areas: 'top actions' 'reason actions' 'body actions';
    align-items: center;
    column-gap: 24px;
  }
  .row-top {
    grid-area: top;
  }
  .row-reason {
    grid-area: reason;
  }
  .row-body {
    grid-area: body;
  }
  .row-actions {
    grid-area: actions;
    margin-top: 0;
  }
}
</style>

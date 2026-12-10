<template>
  <view v-if="visible" class="report-mask" @click="onClose">
    <view class="report-card" @click.stop>
      <view class="report-title">训练已完成</view>
      <view class="report-sub">{{ courseTitle }}</view>

      <view class="report-grid tabular">
        <view class="report-metric">
          <text class="metric-val">{{ duration }}</text>
          <text class="metric-unit">训练分钟</text>
        </view>
        <view class="report-metric">
          <text class="metric-val accent">{{ calories }}</text>
          <text class="metric-unit">消耗千卡</text>
        </view>
        <view class="report-metric">
          <text class="metric-val">{{ doneLessons }}/{{ totalLessons }}</text>
          <text class="metric-unit">完成动作</text>
        </view>
      </view>

      <view v-if="achievements && achievements.length" class="report-section">
        <view class="section-head">
          <sport-icon name="award" :size="28" color="#0f766e" />
          <text class="section-label">达成训练成就</text>
        </view>
        <view v-for="item in achievements" :key="item.id" class="section-item tabular">
          {{ item.badgeTitle }} · {{ item.title }}（{{ item.currentValue }}/{{ item.targetValue }} {{ item.unit }}）
        </view>
      </view>

      <view v-if="aiComment || aiLoading" class="report-section">
        <text class="section-label">本次训练建议</text>
        <text class="section-body">{{ aiLoading ? '正在整理本次训练建议…' : aiComment }}</text>
      </view>

      <view class="report-actions">
        <view class="btn-secondary" @click="onViewRecords">查看记录</view>
        <view class="btn-primary report-btn" @click="onClose">完成</view>
      </view>
    </view>
  </view>
</template>

<script setup>
import SportIcon from '@/components/sport-icon.vue'

defineProps({
  visible: { type: Boolean, default: false },
  courseTitle: { type: String, default: '' },
  duration: { type: Number, default: 0 },
  calories: { type: Number, default: 0 },
  doneLessons: { type: Number, default: 0 },
  totalLessons: { type: Number, default: 0 },
  achievements: { type: Array, default: () => [] },
  aiComment: { type: String, default: '' },
  aiLoading: { type: Boolean, default: false }
})

const emit = defineEmits(['close', 'view-records'])

const onClose = () => emit('close')
const onViewRecords = () => {
  emit('close')
  emit('view-records')
}
</script>

<style scoped>
.report-mask {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(24, 24, 27, 0.56);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40rpx;
}
.report-card {
  width: 100%;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 28rpx;
  padding: 40rpx 32rpx 32rpx;
  text-align: left;
}
.report-title {
  font-size: 40rpx;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--ink);
}
.report-sub {
  margin-top: 8rpx;
  font-size: 28rpx;
  color: var(--ink-secondary);
}
.report-grid {
  margin-top: 32rpx;
  padding: 24rpx 0;
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
  display: flex;
  gap: 16rpx;
}
.report-metric {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}
.metric-val {
  font-size: 36rpx;
  font-weight: 600;
  color: var(--ink);
}
.metric-val.accent {
  color: var(--accent);
}
.metric-unit {
  font-size: 24rpx;
  color: var(--muted);
}
.report-section {
  padding: 24rpx 0;
  border-bottom: 1px solid var(--line);
}
.section-head {
  display: flex;
  align-items: center;
  gap: 10rpx;
  margin-bottom: 10rpx;
}
.section-label {
  display: block;
  font-size: 26rpx;
  font-weight: 600;
  color: var(--ink);
  margin-bottom: 8rpx;
}
.section-head .section-label {
  margin-bottom: 0;
}
.section-item,
.section-body {
  display: block;
  font-size: 26rpx;
  line-height: 1.6;
  color: var(--ink-secondary);
}
.report-actions {
  margin-top: 32rpx;
  display: flex;
  gap: 16rpx;
}
.btn-secondary {
  flex: 1;
  min-height: 88rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 16rpx;
  background: var(--surface);
  border: 1px solid var(--line);
  color: var(--ink);
  font-size: 28rpx;
  font-weight: 500;
}
.report-btn {
  flex: 1.3;
  min-height: 88rpx;
  border-radius: 16rpx;
}
</style>

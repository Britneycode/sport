<template>
  <view v-if="visible" class="report-mask" @click="onClose">
    <view class="report-card" @click.stop>
      <view class="report-badge">训练完成</view>
      <view class="report-title">{{ courseTitle }}</view>
      <view class="report-sub">坚持每一次流汗，身体会给你最好的反馈</view>

      <view class="report-grid">
        <view class="report-metric">
          <text class="metric-val">{{ duration }}</text>
          <text class="metric-unit">训练分钟</text>
        </view>
        <view class="report-metric highlight">
          <text class="metric-val">{{ calories }}</text>
          <text class="metric-unit">消耗千卡</text>
        </view>
        <view class="report-metric">
          <text class="metric-val">{{ doneLessons }}/{{ totalLessons }}</text>
          <text class="metric-unit">完成动作</text>
        </view>
      </view>

      <view v-if="achievements && achievements.length" class="achieve-box">
        <text class="achieve-tag">★ 训练目标成就解锁</text>
        <view v-for="item in achievements" :key="item.id" class="achieve-item">
          {{ item.badgeTitle }} · {{ item.title }}（{{ item.currentValue }}/{{ item.targetValue }} {{ item.unit }}）
        </view>
      </view>

      <view v-if="aiComment || aiLoading" class="coach-box">
        <text class="coach-tag">AI 教练复盘</text>
        <text class="coach-text">{{ aiLoading ? '正在结合本次训练表现生成建议…' : aiComment }}</text>
      </view>

      <view class="report-actions">
        <view class="btn-secondary" @click="onViewRecords">查看记录</view>
        <view class="btn-primary report-btn" @click="onClose">收下战报</view>
      </view>
    </view>
  </view>
</template>

<script setup>
const props = defineProps({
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
  background: rgba(15, 23, 42, 0.72);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40rpx;
}
.report-card {
  width: 100%;
  background: #ffffff;
  border-radius: 32rpx;
  padding: 44rpx 36rpx 36rpx;
  text-align: center;
  box-shadow: 0 24rpx 64rpx rgba(15, 23, 42, 0.25);
}
.report-badge {
  display: inline-block;
  padding: 8rpx 24rpx;
  border-radius: 999rpx;
  background: #ecfdf5;
  color: #059669;
  font-size: 24rpx;
  font-weight: 600;
  margin-bottom: 16rpx;
}
.report-title {
  font-size: 36rpx;
  font-weight: 700;
  color: #0f172a;
}
.report-sub {
  margin-top: 8rpx;
  font-size: 24rpx;
  color: #64748b;
}
.report-grid {
  margin-top: 32rpx;
  display: flex;
  gap: 16rpx;
}
.report-metric {
  flex: 1;
  background: #f8fafc;
  border-radius: 20rpx;
  padding: 24rpx 12rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
}
.report-metric.highlight {
  background: #fff7ed;
}
.metric-val {
  font-size: 38rpx;
  font-weight: 700;
  color: #0f172a;
}
.report-metric.highlight .metric-val {
  color: #ea580c;
}
.metric-unit {
  margin-top: 6rpx;
  font-size: 22rpx;
  color: #64748b;
}
.achieve-box {
  margin-top: 24rpx;
  text-align: left;
  background: #ecfdf5;
  border-radius: 20rpx;
  padding: 20rpx 24rpx;
}
.achieve-tag {
  display: block;
  font-size: 22rpx;
  font-weight: 700;
  color: #059669;
  margin-bottom: 8rpx;
}
.achieve-item {
  font-size: 24rpx;
  line-height: 1.55;
  color: #065f46;
}
.coach-box {
  margin-top: 24rpx;
  text-align: left;
  background: #eff6ff;
  border-radius: 20rpx;
  padding: 20rpx 24rpx;
}
.coach-tag {
  display: block;
  font-size: 22rpx;
  font-weight: 700;
  color: #2563eb;
  margin-bottom: 8rpx;
}
.coach-text {
  font-size: 25rpx;
  line-height: 1.55;
  color: #1e293b;
}
.report-actions {
  margin-top: 32rpx;
  display: flex;
  gap: 16rpx;
}
.btn-secondary {
  flex: 1;
  height: 84rpx;
  line-height: 84rpx;
  border-radius: 999rpx;
  background: #f1f5f9;
  color: #334155;
  font-size: 28rpx;
  font-weight: 600;
}
.report-btn {
  flex: 1.4;
  height: 84rpx;
  line-height: 84rpx;
  border-radius: 999rpx;
  font-size: 28rpx;
}
</style>

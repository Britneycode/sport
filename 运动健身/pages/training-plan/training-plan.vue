<template>
  <view class="page">
    <!-- 自定义导航栏 -->
    <view class="nav-bar">
      <view class="nav-status-bar" :style="{ height: statusBarHeight + 'px' }"></view>
      <view class="nav-content">
        <view class="nav-back" @click="goBack">
          <sport-icon name="arrow-left" :size="34" color="#ffffff" />
        </view>
        <view class="nav-title">我的训练计划</view>
        <view class="nav-add" @click="openCreateModal">+ 新建</view>
      </view>
    </view>

    <scroll-view scroll-y class="page-scroll">
      <!-- 成就总览卡片 -->
      <view class="achieve-hero">
        <view class="achieve-head">
          <view>
            <view class="achieve-kicker">训练目标与成就</view>
            <view class="achieve-rate">{{ summary.achievementRate }}<text>%</text></view>
            <view class="achieve-sub">
              进行中 {{ summary.activeCount }} 项 · 已达成 {{ summary.achievedCount }} 项成就
            </view>
          </view>
          <view class="achieve-pill" @click="openCreateModal">制定新计划</view>
        </view>

        <!-- 已解锁成就徽章墙 -->
        <view v-if="achievements.length" class="badge-wall">
          <view v-for="item in achievements" :key="item.id" class="badge-chip">
            <sport-icon name="award" :size="26" color="#0f766e" />
            <text class="badge-name">{{ item.badgeTitle }}</text>
            <text class="badge-plan">· {{ item.title }}</text>
          </view>
        </view>
        <view v-else class="badge-empty">
          完成任意活跃训练计划目标，即可解锁对应成就徽章并同步发送达成通知。
        </view>
      </view>

      <!-- 筛选标签 -->
      <view class="filter-bar">
        <view
          v-for="tab in filterTabs"
          :key="tab.key"
          class="filter-tab"
          :class="{ active: activeFilter === tab.key }"
          @click="activeFilter = tab.key"
        >
          {{ tab.label }}（{{ tab.count }}）
        </view>
      </view>

      <!-- 加载状态 -->
      <view v-if="loading && !plans.length" class="empty-card card">
        <view class="empty-title">正在同步训练计划…</view>
      </view>

      <!-- 训练计划列表 -->
      <view v-else-if="filteredPlans.length" class="plan-list">
        <view
          v-for="plan in filteredPlans"
          :key="plan.id"
          class="plan-card card"
          :class="{ achieved: plan.achieved && plan.status === 'active', paused: plan.status === 'paused' }"
        >
          <view class="plan-head">
            <view class="plan-title-wrap">
              <view class="plan-title">{{ plan.title }}</view>
              <view class="plan-tags">
                <text class="tag-type">{{ plan.typeLabel }}</text>
                <text v-if="plan.status === 'paused'" class="tag-paused">已暂停</text>
                <text v-else-if="plan.achieved" class="tag-achieved">已达成 · {{ plan.badgeTitle }}</text>
                <text v-else class="tag-active">进行中</text>
              </view>
            </view>
            <view class="plan-percent">{{ plan.progressPercent }}%</view>
          </view>

          <view class="plan-progress-row">
            <text class="plan-metric">
              当前 {{ plan.currentValue }} / {{ plan.targetValue }} {{ plan.unit }}
            </text>
            <text v-if="plan.achieved && plan.status === 'active'" class="plan-status-ok">
              目标已达成{{ plan.achievedDate ? ' · ' + plan.achievedDate : '' }}
            </text>
            <text v-else-if="plan.status === 'paused'" class="plan-status-muted">
              暂停期间不触发成就判定
            </text>
            <text v-else class="plan-status-remain">
              还差 {{ plan.remaining }} {{ plan.unit }}
            </text>
          </view>

          <view class="progress-track">
            <view
              class="progress-fill"
              :class="{ done: plan.achieved && plan.status === 'active' }"
              :style="{ width: plan.progressPercent + '%' }"
            ></view>
          </view>

          <view v-if="plan.note" class="plan-note">备注：{{ plan.note }}</view>

          <view class="plan-actions">
            <view class="action-btn" @click="openEditModal(plan)">编辑</view>
            <view class="action-btn" @click="togglePlanStatus(plan)">
              {{ plan.status === 'paused' ? '恢复启用' : '暂停' }}
            </view>
            <view class="action-btn danger" @click="confirmDelete(plan)">删除</view>
          </view>
        </view>
      </view>

      <!-- 空状态 -->
      <view v-else class="empty-card card">
        <view class="empty-title">{{ plans.length ? '当前筛选下暂无训练计划' : '还没有制定训练计划' }}</view>
        <view class="empty-copy">
          支持按每周训练次数、每周训练时长、每周消耗千卡或连续打卡天数设定目标，系统将自动判断目标成就。
        </view>
        <view class="empty-cta" @click="openCreateModal">立即新增训练计划</view>
      </view>

      <view class="bottom-placeholder"></view>
    </scroll-view>

    <!-- 新增 / 编辑训练计划弹层 -->
    <view v-if="modalVisible" class="modal-mask" @click="closeModal">
      <view class="modal-panel" @click.stop>
        <view class="modal-head">
          <view class="modal-title">{{ editingId ? '编辑训练计划' : '新增训练计划' }}</view>
          <view class="modal-close" @click="closeModal">关闭</view>
        </view>

        <view class="form-body">
          <view class="form-field">
            <text class="form-label">计划名称</text>
            <input
              v-model="form.title"
              class="form-input"
              maxlength="60"
              placeholder="例如：本周燃脂挑战 / 核心强化计划"
              placeholder-class="form-placeholder"
            />
          </view>

          <view class="form-field">
            <text class="form-label">目标类型</text>
            <view class="type-grid">
              <view
                v-for="opt in GOAL_TYPE_OPTIONS"
                :key="opt.value"
                class="type-option"
                :class="{ selected: form.goalType === opt.value }"
                @click="onSelectGoalType(opt.value)"
              >
                <view class="type-name">{{ opt.label }}</view>
                <view class="type-badge">成就：{{ opt.badge }}</view>
              </view>
            </view>
          </view>

          <view class="form-field">
            <text class="form-label">目标数值（{{ currentTypeOption.unit }}）</text>
            <input
              v-model="form.targetValue"
              class="form-input"
              type="number"
              :placeholder="currentTypeOption.placeholder"
              placeholder-class="form-placeholder"
            />
            <view class="preset-row">
              <view
                v-for="val in currentTypeOption.presets"
                :key="val"
                class="preset-chip"
                :class="{ active: String(form.targetValue) === String(val) }"
                @click="form.targetValue = String(val)"
              >
                {{ val }} {{ currentTypeOption.unit }}
              </view>
            </view>
          </view>

          <view class="form-field">
            <text class="form-label">计划状态</text>
            <view class="status-row">
              <view
                class="status-option"
                :class="{ selected: form.status === 'active' }"
                @click="form.status = 'active'"
              >
                进行中
              </view>
              <view
                class="status-option"
                :class="{ selected: form.status === 'paused' }"
                @click="form.status = 'paused'"
              >
                已暂停
              </view>
            </view>
          </view>

          <view class="form-field">
            <text class="form-label">备注（可选）</text>
            <input
              v-model="form.note"
              class="form-input"
              maxlength="200"
              placeholder="例如：优先安排周二、周四、周六晚间训练"
              placeholder-class="form-placeholder"
            />
          </view>
        </view>

        <view class="modal-cta" :class="{ disabled: submitting }" @click="submitPlan">
          {{ submitting ? '保存中…' : (editingId ? '保存修改' : '确认新增') }}
        </view>
      </view>
    </view>
  </view>
  <undo-snackbar
    :visible="undoVisible"
    :message="undoMessage"
    :tick-key="undoTick"
    @undo="handleUndoAction"
  />
</template>

<script setup>
import UndoSnackbar from '@/components/undo-snackbar.vue'
import SportIcon from '@/components/sport-icon.vue'
import { ref, computed, onMounted } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { store } from '@/uni_modules/uni-id-pages/common/store.js'
import { resetThrottle, throttledFetch } from '@/common/stats-cache.js'

const userApi = uniCloud.importObject('sport-user', { customUI: true })

const GOAL_TYPE_OPTIONS = [
  {
    value: 'weekly_count',
    label: '每周训练次数',
    unit: '次',
    badge: '周频达人',
    min: 1,
    max: 14,
    presets: [3, 5, 7],
    placeholder: '请输入 1 到 14 的整数'
  },
  {
    value: 'weekly_minutes',
    label: '每周训练时长',
    unit: '分钟',
    badge: '耐力先锋',
    min: 10,
    max: 3000,
    presets: [60, 120, 180],
    placeholder: '请输入 10 到 3000 的整数'
  },
  {
    value: 'weekly_calories',
    label: '每周消耗千卡',
    unit: '千卡',
    badge: '燃脂王者',
    min: 50,
    max: 50000,
    presets: [500, 1200, 2000],
    placeholder: '请输入 50 到 50000 的整数'
  },
  {
    value: 'streak_days',
    label: '连续打卡天数',
    unit: '天',
    badge: '自律标兵',
    min: 1,
    max: 365,
    presets: [3, 7, 21],
    placeholder: '请输入 1 到 365 的整数'
  }
]

const statusBarHeight = ref(20)
const loading = ref(false)
const submitting = ref(false)
const plans = ref([])
const achievements = ref([])
const summary = ref({
  totalCount: 0,
  activeCount: 0,
  achievedCount: 0,
  achievementRate: 0,
  primaryPlan: null
})
const activeFilter = ref('all')

const modalVisible = ref(false)
const editingId = ref('')
const form = ref({
  title: '',
  goalType: 'weekly_count',
  targetValue: '5',
  status: 'active',
  note: ''
})

const currentTypeOption = computed(() =>
  GOAL_TYPE_OPTIONS.find(item => item.value === form.value.goalType) || GOAL_TYPE_OPTIONS[0]
)

const filterTabs = computed(() => [
  { key: 'all', label: '全部', count: plans.value.length },
  { key: 'active', label: '进行中', count: plans.value.filter(p => p.status === 'active' && !p.achieved).length },
  { key: 'achieved', label: '已达成', count: plans.value.filter(p => p.status === 'active' && p.achieved).length },
  { key: 'paused', label: '已暂停', count: plans.value.filter(p => p.status === 'paused').length }
])

const filteredPlans = computed(() => {
  if (activeFilter.value === 'active') return plans.value.filter(p => p.status === 'active' && !p.achieved)
  if (activeFilter.value === 'achieved') return plans.value.filter(p => p.status === 'active' && p.achieved)
  if (activeFilter.value === 'paused') return plans.value.filter(p => p.status === 'paused')
  return plans.value
})

onMounted(() => {
  uni.getWindowInfo({
    success: (res) => {
      statusBarHeight.value = res.statusBarHeight || 20
    }
  })
})

const notifyAchievements = (list) => {
  if (!Array.isArray(list) || !list.length) return
  const names = list.map(item => `「${item.badgeTitle}」`).join('、')
  uni.showModal({
    title: '训练目标成就已达成',
    content: `恭喜解锁 ${names} 成就徽章！已同步写入消息通知。`,
    showCancel: false
  })
}

const loadPlans = async () => {
  if (!store.userInfo?._id) return
  loading.value = true
  try {
    const res = await userApi.getTrainingPlans()
    plans.value = res.list || []
    achievements.value = res.achievements || []
    summary.value = res.summary || summary.value
    notifyAchievements(res.newlyAchieved)
  } catch (e) {
    console.error('[sport-user] getTrainingPlans failed', e)
    uni.showToast({ title: '训练计划加载失败', icon: 'none' })
  } finally {
    loading.value = false
  }
}

onShow(() => {
  throttledFetch('training-plan', loadPlans)
})

const goBack = () => {
  uni.navigateBack({ delta: 1 })
}

const openCreateModal = () => {
  editingId.value = ''
  form.value = {
    title: '',
    goalType: 'weekly_count',
    targetValue: '5',
    status: 'active',
    note: ''
  }
  modalVisible.value = true
}

const openEditModal = (plan) => {
  editingId.value = plan.id
  form.value = {
    title: plan.title,
    goalType: plan.goalType,
    targetValue: String(plan.targetValue),
    status: plan.status || 'active',
    note: plan.note || ''
  }
  modalVisible.value = true
}

const closeModal = () => {
  modalVisible.value = false
}

const onSelectGoalType = (type) => {
  form.value.goalType = type
  const opt = GOAL_TYPE_OPTIONS.find(item => item.value === type)
  if (opt && !editingId.value) {
    form.value.targetValue = String(opt.presets[0])
  }
}

const submitPlan = async () => {
  if (submitting.value) return
  const title = String(form.value.title || '').trim()
  if (!title) {
    uni.showToast({ title: '请输入训练计划名称', icon: 'none' })
    return
  }
  const opt = currentTypeOption.value
  const targetValue = Number.parseInt(form.value.targetValue, 10)
  if (!Number.isInteger(targetValue) || targetValue < opt.min || targetValue > opt.max) {
    uni.showToast({ title: `${opt.label}需为 ${opt.min}-${opt.max} 的整数`, icon: 'none' })
    return
  }

  submitting.value = true
  try {
    const payload = {
      title,
      goalType: form.value.goalType,
      targetValue,
      status: form.value.status,
      note: String(form.value.note || '').trim()
    }
    const res = editingId.value
      ? await userApi.updateTrainingPlan(editingId.value, payload)
      : await userApi.createTrainingPlan(payload)
    closeModal()
    resetThrottle()
    await loadPlans()
    uni.showToast({ title: editingId.value ? '训练计划已更新' : '训练计划已新增', icon: 'none' })
    notifyAchievements(res.newlyAchieved)
  } catch (e) {
    console.error('[sport-user] save training plan failed', e)
    uni.showToast({ title: '保存训练计划失败', icon: 'none' })
  } finally {
    submitting.value = false
  }
}

const undoVisible = ref(false)
const undoMessage = ref('')
const undoTick = ref(0)
let undoTimer = null
let pendingCommit = null
let pendingRollback = null

const flushPendingAction = async () => {
  if (undoTimer) {
    clearTimeout(undoTimer)
    undoTimer = null
  }
  undoVisible.value = false
  const commit = pendingCommit
  pendingCommit = null
  pendingRollback = null
  if (commit) await commit()
}

const scheduleUndoAction = async (msg, rollbackFn, commitFn) => {
  // 先清掉上一轮倒计时：否则旧 timer 会在新 snackbar 显示期间提前 flush，
  // 提前提交本轮删除、吞掉本轮撤销窗口（审查 P1-1）
  if (undoTimer) {
    clearTimeout(undoTimer)
    undoTimer = null
  }
  if (pendingCommit) await flushPendingAction()
  undoMessage.value = msg
  pendingRollback = rollbackFn
  pendingCommit = commitFn
  undoTick.value += 1
  undoVisible.value = true
  undoTimer = setTimeout(() => {
    flushPendingAction()
  }, 5000)
}

const handleUndoAction = () => {
  if (undoTimer) {
    clearTimeout(undoTimer)
    undoTimer = null
  }
  undoVisible.value = false
  const rollback = pendingRollback
  pendingCommit = null
  pendingRollback = null
  if (rollback) rollback()
}

const statusPending = new Set()

const togglePlanStatus = async (plan) => {
  // 乐观更新后双击会发出「暂停 + 恢复」两个相反请求，用 Set 挡住在途重复点击（审查 P2-1）
  if (statusPending.has(plan.id)) return
  statusPending.add(plan.id)
  const prevStatus = plan.status
  const nextStatus = prevStatus === 'paused' ? 'active' : 'paused'
  plan.status = nextStatus
  try {
    const res = await userApi.updateTrainingPlan(plan.id, { status: nextStatus })
    resetThrottle()
    await loadPlans()
    notifyAchievements(res.newlyAchieved)
    scheduleUndoAction(
      nextStatus === 'active' ? `已恢复「${plan.title}」` : `已暂停「${plan.title}」`,
      async () => {
        try {
          await userApi.updateTrainingPlan(plan.id, { status: prevStatus })
          resetThrottle()
          await loadPlans()
        } catch (err) {
          console.error('[sport-user] undo togglePlanStatus failed', err)
          uni.showToast({ title: '撤销失败，请重试', icon: 'none' })
        }
      },
      null
    )
  } catch (e) {
    plan.status = prevStatus
    console.error('[sport-user] togglePlanStatus failed', e)
    uni.showToast({ title: '状态更新失败，请稍后重试', icon: 'none' })
  } finally {
    statusPending.delete(plan.id)
  }
}

const confirmDelete = (plan) => {
  // 撤销优于确认：立即乐观移除，5 秒后真正提交删除，期间可一键撤销
  const idx = plans.value.findIndex(item => item.id === plan.id)
  if (idx === -1) return
  const snapshot = plans.value[idx]
  plans.value.splice(idx, 1)
  scheduleUndoAction(
    `已删除「${plan.title}」`,
    () => {
      plans.value.splice(Math.min(idx, plans.value.length), 0, snapshot)
    },
    async () => {
      try {
        await userApi.deleteTrainingPlan(plan.id)
        resetThrottle()
        await loadPlans()
      } catch (e) {
        plans.value.splice(Math.min(idx, plans.value.length), 0, snapshot)
        console.error('[sport-user] deleteTrainingPlan failed', e)
        uni.showToast({ title: '删除失败，已恢复该计划', icon: 'none' })
      }
    }
  )
}
</script>

<style>
.page {
  min-height: 100vh;
  background: var(--canvas);
  display: flex;
  flex-direction: column;
}
.nav-bar {
  background: var(--accent);
  color: #ffffff;
  padding: 0 32rpx 24rpx;
}
.nav-status-bar { width: 100%; }
.nav-content {
  height: 88rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.nav-back {
  width: 68rpx;
  height: 68rpx;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.16);
  display: flex;
  align-items: center;
  justify-content: center;
}
.nav-title {
  font-size: 34rpx;
  font-weight: 800;
  color: #ffffff;
}
.nav-add {
  padding: 12rpx 24rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.2);
  font-size: 24rpx;
  font-weight: 700;
  color: #ffffff;
}
.page-scroll {
  flex: 1;
  padding: 28rpx 32rpx 0;
}
.bottom-placeholder { height: 120rpx; }

.achieve-hero {
  background: var(--accent);
  border-radius: var(--radius);
  padding: 36rpx 32rpx;
  color: #ffffff;
  margin-bottom: 28rpx;
}
.achieve-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20rpx;
}
.achieve-kicker {
  font-size: 22rpx;
  color: rgba(255, 255, 255, 0.8);
}
.achieve-rate {
  font-size: 64rpx;
  font-weight: 800;
  line-height: 1.15;
  margin-top: 8rpx;
}
.achieve-rate text {
  font-size: 28rpx;
  margin-left: 4rpx;
}
.achieve-sub {
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.85);
  margin-top: 8rpx;
}
.achieve-pill {
  padding: 16rpx 26rpx;
  border-radius: 999rpx;
  background: var(--orange);
  color: #ffffff;
  font-size: 24rpx;
  font-weight: 700;
  flex-shrink: 0;
}
.badge-wall {
  margin-top: 24rpx;
  display: flex;
  flex-wrap: wrap;
  gap: 14rpx;
}
.badge-chip {
  display: inline-flex;
  align-items: center;
  gap: 8rpx;
  padding: 10rpx 18rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.16);
  font-size: 22rpx;
}
.badge-star { color: #fbbf24; font-weight: 800; }
.badge-name { font-weight: 700; color: #ffffff; }
.badge-plan { color: rgba(255, 255, 255, 0.82); }
.badge-empty {
  margin-top: 20rpx;
  font-size: 22rpx;
  line-height: 1.6;
  color: rgba(255, 255, 255, 0.78);
}

.filter-bar {
  display: flex;
  gap: 14rpx;
  margin-bottom: 24rpx;
  overflow-x: auto;
}
.filter-tab {
  padding: 12rpx 22rpx;
  border-radius: 999rpx;
  background: var(--surface);
  border: 2rpx solid var(--line);
  font-size: 22rpx;
  color: var(--muted);
  white-space: nowrap;
}
.filter-tab.active {
  background: var(--blue);
  border-color: var(--blue);
  color: #ffffff;
  font-weight: 700;
}

.plan-list {
  display: flex;
  flex-direction: column;
  gap: 24rpx;
}
.plan-card {
  padding: 32rpx;
}
.plan-card.achieved {
  border: 2rpx solid rgba(16, 185, 129, 0.35);
}
.plan-card.paused {
  opacity: 0.78;
}
.plan-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16rpx;
}
.plan-title-wrap { flex: 1; min-width: 0; }
.plan-title {
  font-size: 32rpx;
  font-weight: 800;
  color: var(--ink);
}
.plan-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
  margin-top: 12rpx;
}
.tag-type, .tag-achieved, .tag-active, .tag-paused {
  font-size: 20rpx;
  padding: 6rpx 14rpx;
  border-radius: 999rpx;
  font-weight: 600;
}
.tag-type { background: var(--blue-soft); color: var(--blue); }
.tag-achieved { background: #ecfdf5; color: #059669; }
.tag-active { background: var(--orange-soft); color: var(--orange); }
.tag-paused { background: #f1f5f9; color: #64748b; }
.plan-percent {
  font-size: 34rpx;
  font-weight: 800;
  color: var(--blue);
  flex-shrink: 0;
}
.plan-progress-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin: 22rpx 0 14rpx;
  font-size: 24rpx;
}
.plan-metric { color: var(--ink); font-weight: 600; }
.plan-status-ok { color: #059669; font-weight: 600; font-size: 22rpx; }
.plan-status-remain { color: var(--muted); font-size: 22rpx; }
.plan-status-muted { color: #94a3b8; font-size: 22rpx; }
.progress-fill.done { background: #10b981; }
.plan-note {
  margin-top: 16rpx;
  font-size: 22rpx;
  color: var(--muted);
  line-height: 1.5;
}
.plan-actions {
  display: flex;
  justify-content: flex-end;
  gap: 16rpx;
  margin-top: 24rpx;
  padding-top: 20rpx;
  border-top: 2rpx solid var(--line);
}
.action-btn {
  padding: 10rpx 24rpx;
  border-radius: 999rpx;
  background: var(--canvas);
  color: var(--ink);
  font-size: 22rpx;
  font-weight: 600;
}
.action-btn.danger {
  background: #fef2f2;
  color: #dc2626;
}

.empty-card {
  padding: 56rpx 36rpx;
  text-align: center;
}
.empty-title {
  font-size: 30rpx;
  font-weight: 700;
  color: var(--ink);
}
.empty-copy {
  margin-top: 14rpx;
  font-size: 24rpx;
  color: var(--muted);
  line-height: 1.65;
}
.empty-cta {
  margin: 32rpx auto 0;
  display: inline-block;
  padding: 20rpx 44rpx;
  border-radius: 999rpx;
  background: var(--blue);
  color: #ffffff;
  font-size: 26rpx;
  font-weight: 700;
}

/* 弹层 */
.modal-mask {
  position: fixed;
  inset: 0;
  z-index: 200;
  background: rgba(8, 23, 58, 0.45);
  display: flex;
  align-items: flex-end;
}
.modal-panel {
  width: 100%;
  max-height: 82vh;
  overflow-y: auto;
  background: var(--surface);
  border-radius: 28rpx 28rpx 0 0;
  padding: 36rpx 32rpx calc(36rpx + env(safe-area-inset-bottom));
}
.modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 24rpx;
}
.modal-title {
  font-size: 34rpx;
  font-weight: 800;
  color: var(--ink);
}
.modal-close {
  font-size: 24rpx;
  color: var(--muted);
  padding: 10rpx;
}
.form-body {
  display: flex;
  flex-direction: column;
  gap: 24rpx;
}
.form-field {
  display: flex;
  flex-direction: column;
  gap: 12rpx;
}
.form-label {
  font-size: 24rpx;
  font-weight: 700;
  color: var(--ink);
}
.form-input {
  height: 84rpx;
  padding: 0 24rpx;
  border: 2rpx solid var(--line);
  border-radius: var(--radius);
  background: var(--canvas);
  color: var(--ink);
  font-size: 26rpx;
}
.form-placeholder { color: #94a3b8; }
.type-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16rpx;
}
.type-option {
  padding: 20rpx;
  border-radius: var(--radius);
  border: 2rpx solid var(--line);
  background: var(--canvas);
}
.type-option.selected {
  border-color: var(--blue);
  background: var(--blue-soft);
}
.type-name {
  font-size: 25rpx;
  font-weight: 700;
  color: var(--ink);
}
.type-badge {
  margin-top: 6rpx;
  font-size: 20rpx;
  color: var(--muted);
}
.preset-row {
  display: flex;
  gap: 14rpx;
  flex-wrap: wrap;
}
.preset-chip {
  padding: 10rpx 20rpx;
  border-radius: 999rpx;
  background: var(--canvas);
  border: 2rpx solid var(--line);
  font-size: 22rpx;
  color: var(--muted);
}
.preset-chip.active {
  background: var(--blue-soft);
  border-color: var(--blue);
  color: var(--blue);
  font-weight: 700;
}
.status-row {
  display: flex;
  gap: 16rpx;
}
.status-option {
  flex: 1;
  text-align: center;
  padding: 18rpx 0;
  border-radius: var(--radius);
  border: 2rpx solid var(--line);
  background: var(--canvas);
  font-size: 25rpx;
  color: var(--muted);
}
.status-option.selected {
  border-color: var(--blue);
  background: var(--blue-soft);
  color: var(--blue);
  font-weight: 700;
}
.modal-cta {
  margin-top: 32rpx;
  padding: 26rpx;
  border-radius: var(--radius);
  background: var(--blue);
  color: #ffffff;
  text-align: center;
  font-size: 28rpx;
  font-weight: 700;
}
.modal-cta.disabled { opacity: 0.6; }
</style>

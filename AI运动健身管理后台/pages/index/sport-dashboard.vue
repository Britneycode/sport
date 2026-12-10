<template>
  <view class="sport-dashboard">
    <view class="dash-header">
      <view>
        <text class="dash-title">运动健身业务看板</text>
        <text class="dash-sub">课程库概况与近 7 天训练表现</text>
      </view>
      <view class="dash-actions">
        <button class="uni-button" size="mini" type="primary" @click="go('/pages/sport-course/add')">
          发布新课程<text class="kbd-hint kbd-hint-inverse">N</text>
        </button>
        <button class="uni-button" size="mini" type="default" @click="go('/pages/sport-records/list')">查看训练记录</button>
        <button class="uni-button" size="mini" type="default" @click="loadAll">
          刷新<text class="kbd-hint">R</text>
        </button>
      </view>
    </view>

    <!-- 异常降级条（仅失败时展示） -->
    <view v-if="loadError" class="dash-error-bar">
      <text class="dash-error-text">看板数据暂时无法刷新，请稍后重试。</text>
      <button class="uni-button" size="mini" type="default" @click="loadAll">重试</button>
    </view>

    <!-- 核心 KPI 四列扁平带（骨架占位防抖动） -->
    <view class="kpi-strip">
      <view class="kpi-cell">
        <text class="kpi-label">已上架课程</text>
        <view v-if="loading" class="admin-skeleton kpi-skel"></view>
        <text v-else class="kpi-num kpi-primary tabular-nums">{{ kpi.publishedCourses }} / {{ kpi.totalCourses }}</text>
      </view>
      <view class="kpi-cell">
        <text class="kpi-label">近 7 天训练人次</text>
        <view v-if="loading" class="admin-skeleton kpi-skel"></view>
        <text v-else class="kpi-num tabular-nums">{{ kpi.weekWorkouts }}</text>
      </view>
      <view class="kpi-cell">
        <text class="kpi-label">近 7 天总时长（分钟）</text>
        <view v-if="loading" class="admin-skeleton kpi-skel"></view>
        <text v-else class="kpi-num tabular-nums">{{ kpi.weekMinutes }}</text>
      </view>
      <view class="kpi-cell">
        <text class="kpi-label">近 7 天总消耗（千卡）</text>
        <view v-if="loading" class="admin-skeleton kpi-skel"></view>
        <text v-else class="kpi-num tabular-nums">{{ kpi.weekCalories }}</text>
      </view>
    </view>

    <!-- 下半区：近 7 天趋势柱状图 + 热门课程 Top 5 -->
    <view class="panel-grid">
      <view class="panel-sheet">
        <text class="panel-title">近 7 天训练人次趋势</text>
        <view v-if="loading" class="bar-chart">
          <view v-for="n in 7" :key="n" class="bar-col">
            <view class="admin-skeleton bar-skel"></view>
          </view>
        </view>
        <view v-else class="bar-chart">
          <view v-for="day in trendDays" :key="day.key" class="bar-col">
            <text class="bar-val tabular-nums">{{ day.count }}</text>
            <view class="bar-track">
              <view class="bar-fill" :style="{ height: day.percent + '%' }"></view>
            </view>
            <text class="bar-label tabular-nums">{{ day.label }}</text>
          </view>
        </view>
      </view>

      <view class="panel-sheet">
        <text class="panel-title">热门课程 Top 5（近 7 天）</text>
        <view v-if="loading" class="rank-skel-list">
          <view v-for="n in 4" :key="n" class="admin-skeleton rank-skel-row"></view>
        </view>
        <view v-else-if="!hotCourses.length" class="empty-tip">近 7 天暂无训练记录</view>
        <view v-else>
          <view v-for="(item, idx) in hotCourses" :key="item.title" class="rank-row">
            <text class="rank-no tabular-nums" :class="{ top: idx === 0 }">{{ idx + 1 }}</text>
            <text class="rank-name">{{ item.title }}</text>
            <text class="rank-meta tabular-nums">{{ item.count }} 次 · {{ item.calories }} 千卡</text>
          </view>
        </view>
      </view>
    </view>
  </view>
</template>

<script>
import { bindAdminKeys } from '@/js_sdk/uni-admin/keyboard.js'

const db = uniCloud.database()
const cmd = db.command

const pad = (n) => String(n).padStart(2, '0')
const dateKeyOf = (ms) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export default {
  name: 'SportDashboard',
  data() {
    return {
      loading: true,
      loadError: false,
      kpi: { totalCourses: 0, publishedCourses: 0, weekWorkouts: 0, weekMinutes: 0, weekCalories: 0 },
      trendDays: [],
      hotCourses: []
    }
  },
  mounted() {
    this.loadAll()
    this._unbindKeys = bindAdminKeys({
      onNew: () => {
        if (this.isActivePage()) this.go('/pages/sport-course/add')
      },
      onRefresh: () => {
        if (this.isActivePage()) this.loadAll()
      }
    })
    this._onCmd = (payload) => {
      if (payload && payload.action === 'refresh') this.loadAll()
    }
    uni.$on('admin:cmd', this._onCmd)
  },
  beforeUnmount() {
    if (this._unbindKeys) this._unbindKeys()
    if (this._onCmd) uni.$off('admin:cmd', this._onCmd)
  },
  methods: {
    // 看板是页面子组件，拿不到 onShow/onHide；改由路由判断是否处于看板页
    isActivePage() {
      const pages = getCurrentPages()
      return pages.length > 0 && pages[pages.length - 1].route === 'pages/index/index'
    },
    go(url) {
      uni.navigateTo({ url })
    },
    async loadAll() {
      this.loading = true
      this.loadError = false
      const now = Date.now()
      const sevenDaysAgo = new Date(now - 6 * 86400000)
      sevenDaysAgo.setHours(0, 0, 0, 0)

      try {
        const [courseRes, recordRes] = await Promise.all([
          db.collection('sport-course').field({ status: true }).limit(500).get(),
          db.collection('sport-training-records')
            .where({ started_at: cmd.gte(sevenDaysAgo), status: 'completed' })
            .field({ course_title: true, started_at: true, duration_minutes: true, calories: true })
            .limit(500)
            .get()
        ])

        const courses = courseRes.result.data || []
        const published = courses.filter((c) => c.status !== '草稿' && c.status !== '已下架').length
        const records = recordRes.result.data || []

        let weekMinutes = 0
        let weekCalories = 0
        const dayMap = {}
        const courseMap = {}

        for (let i = 6; i >= 0; i--) {
          const ts = now - i * 86400000
          const key = dateKeyOf(ts)
          dayMap[key] = { key, label: key.slice(5), count: 0 }
        }

        for (const r of records) {
          const mins = Number(r.duration_minutes) || 0
          const kcal = Number(r.calories) || 0
          weekMinutes += mins
          weekCalories += kcal

          const dk = r.started_at ? dateKeyOf(Number(r.started_at)) : ''
          if (dayMap[dk]) dayMap[dk].count += 1

          const title = r.course_title || '未命名课程'
          if (!courseMap[title]) courseMap[title] = { title, count: 0, calories: 0 }
          courseMap[title].count += 1
          courseMap[title].calories += kcal
        }

        const days = Object.values(dayMap)
        const maxCount = Math.max(1, ...days.map((d) => d.count))
        this.trendDays = days.map((d) => ({ ...d, percent: Math.round((d.count / maxCount) * 100) }))
        this.hotCourses = Object.values(courseMap)
          .sort((a, b) => b.count - a.count)
          .slice(0, 5)
        this.kpi = {
          totalCourses: courses.length,
          publishedCourses: published,
          weekWorkouts: records.length,
          weekMinutes,
          weekCalories
        }
      } catch (e) {
        console.error('[SportDashboard] loadAll failed', e)
        this.loadError = true
      } finally {
        this.loading = false
      }
    }
  }
}
</script>

<style scoped>
.sport-dashboard {
  margin-bottom: 20px;
}
.dash-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
  flex-wrap: wrap;
  gap: 12px;
}
.dash-title {
  font-size: 18px;
  font-weight: 600;
  color: #18181b;
  letter-spacing: -0.01em;
  display: block;
}
.dash-sub {
  font-size: 13px;
  color: #52525b;
  margin-top: 2px;
  display: block;
}
.dash-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.dash-error-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  margin-bottom: 16px;
  background-color: #fffbeb;
  border: 1px solid #fde68a;
  border-radius: 8px;
}
.dash-error-text {
  font-size: 13px;
  color: #b45309;
}
.kpi-strip {
  display: flex;
  flex-wrap: wrap;
  background-color: #ffffff;
  border: 1px solid #e4e4e7;
  border-radius: 10px;
  margin-bottom: 16px;
  overflow: hidden;
}
.kpi-cell {
  flex: 1;
  min-width: 180px;
  padding: 18px 20px;
  border-right: 1px solid #e4e4e7;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.kpi-cell:last-child {
  border-right: none;
}
.kpi-label {
  font-size: 13px;
  color: #52525b;
}
.kpi-num {
  font-size: 26px;
  font-weight: 600;
  color: #18181b;
  letter-spacing: -0.02em;
}
.kpi-primary {
  color: #0f766e;
}
.kpi-skel {
  height: 32px;
  width: 96px;
}
.panel-grid {
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
}
.panel-sheet {
  flex: 1;
  min-width: 300px;
  background-color: #ffffff;
  border: 1px solid #e4e4e7;
  border-radius: 10px;
  padding: 18px 20px;
}
.panel-title {
  font-size: 15px;
  font-weight: 600;
  color: #18181b;
  display: block;
  margin-bottom: 16px;
}
.bar-chart {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  height: 164px;
  gap: 10px;
}
.bar-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  height: 100%;
}
.bar-skel {
  width: 24px;
  height: 100%;
}
.bar-val {
  font-size: 12px;
  color: #52525b;
  margin-bottom: 6px;
}
.bar-track {
  flex: 1;
  width: 24px;
  background-color: #f1f3f5;
  border-radius: 4px;
  display: flex;
  align-items: flex-end;
  overflow: hidden;
}
.bar-fill {
  width: 100%;
  background-color: #0f766e;
  border-radius: 4px;
  min-height: 4px;
  transition: height 220ms cubic-bezier(0.22, 1, 0.36, 1);
}
.bar-label {
  margin-top: 6px;
  font-size: 12px;
  color: #71717a;
}
.rank-skel-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.rank-skel-row {
  height: 32px;
  width: 100%;
}
.rank-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 0;
  border-bottom: 1px solid #e4e4e7;
}
.rank-row:last-child {
  border-bottom: none;
}
.rank-no {
  width: 22px;
  height: 22px;
  line-height: 22px;
  text-align: center;
  border-radius: 6px;
  background-color: #f1f3f5;
  color: #52525b;
  font-size: 12px;
  font-weight: 600;
}
.rank-no.top {
  background-color: #f0fdfa;
  color: #0f766e;
}
.rank-name {
  flex: 1;
  font-size: 13px;
  color: #18181b;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rank-meta {
  font-size: 13px;
  color: #52525b;
  flex-shrink: 0;
}
.empty-tip {
  font-size: 13px;
  color: #71717a;
  padding: 32px 0;
  text-align: center;
}
</style>

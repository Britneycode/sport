<template>
  <view class="sport-dashboard">
    <view class="dash-header">
      <view>
        <text class="dash-title">运动健身业务看板</text>
        <text class="dash-sub">实时汇总课程库与近 7 天训练表现</text>
      </view>
      <view class="dash-actions">
        <button class="uni-button" size="mini" type="primary" @click="go('/pages/sport-course/add')">发布新课程</button>
        <button class="uni-button" size="mini" @click="go('/pages/sport-records/list')">查看训练记录</button>
        <button class="uni-button" size="mini" @click="loadAll">刷新</button>
      </view>
    </view>

    <!-- 核心 KPI 四宫格 -->
    <view class="kpi-row">
      <view class="kpi-card">
        <text class="kpi-label">已上架课程</text>
        <text class="kpi-num">{{ kpi.publishedCourses }} / {{ kpi.totalCourses }}</text>
      </view>
      <view class="kpi-card">
        <text class="kpi-label">近 7 天训练人次</text>
        <text class="kpi-num accent-blue">{{ kpi.weekWorkouts }}</text>
      </view>
      <view class="kpi-card">
        <text class="kpi-label">近 7 天总时长 (分钟)</text>
        <text class="kpi-num accent-green">{{ kpi.weekMinutes }}</text>
      </view>
      <view class="kpi-card">
        <text class="kpi-label">近 7 天总消耗 (千卡)</text>
        <text class="kpi-num accent-orange">{{ kpi.weekCalories }}</text>
      </view>
    </view>

    <!-- 下半区：近 7 天趋势柱状图 + 热门课程 Top 5 -->
    <view class="panel-grid">
      <view class="panel-card">
        <text class="panel-title">近 7 天训练人次趋势</text>
        <view class="bar-chart">
          <view v-for="day in trendDays" :key="day.key" class="bar-col">
            <text class="bar-val">{{ day.count }}</text>
            <view class="bar-track">
              <view class="bar-fill" :style="{ height: day.percent + '%' }"></view>
            </view>
            <text class="bar-label">{{ day.label }}</text>
          </view>
        </view>
      </view>

      <view class="panel-card">
        <text class="panel-title">热门课程 Top 5（近 7 天）</text>
        <view v-if="!hotCourses.length" class="empty-tip">近 7 天暂无训练记录</view>
        <view v-for="(item, idx) in hotCourses" :key="item.title" class="rank-row">
          <text class="rank-no" :class="{ top: idx < 3 }">{{ idx + 1 }}</text>
          <text class="rank-name">{{ item.title }}</text>
          <text class="rank-meta">{{ item.count }} 次 · {{ item.calories }} 千卡</text>
        </view>
      </view>
    </view>
  </view>
</template>

<script>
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
      kpi: { totalCourses: 0, publishedCourses: 0, weekWorkouts: 0, weekMinutes: 0, weekCalories: 0 },
      trendDays: [],
      hotCourses: []
    }
  },
  mounted() {
    this.loadAll()
  },
  methods: {
    go(url) {
      uni.navigateTo({ url })
    },
    async loadAll() {
      const now = Date.now()
      const sevenDaysAgo = new Date(now - 6 * 86400000)
      sevenDaysAgo.setHours(0, 0, 0, 0)

      try {
        const [courseRes, recordRes] = await Promise.all([
          db.collection('sport-course').field({ status: true }).limit(500).get(),
          db.collection('sport-training-records')
            // shortcut: limit(500) 客户端聚合，数据量大时需改为云端 aggregate 或分页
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
      }
    }
  }
}
</script>

<style scoped>
.sport-dashboard {
  padding: 16px;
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
  font-weight: 700;
  color: #1f2937;
  display: block;
}
.dash-sub {
  font-size: 12px;
  color: #6b7280;
}
.dash-actions {
  display: flex;
  gap: 8px;
}
.kpi-row {
  display: flex;
  gap: 16px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}
.kpi-card {
  flex: 1;
  min-width: 180px;
  background: #fff;
  border: 1px solid #ebeef5;
  border-radius: 8px;
  padding: 16px 20px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.kpi-label {
  font-size: 13px;
  color: #6b7280;
}
.kpi-num {
  font-size: 26px;
  font-weight: 700;
  color: #111827;
}
.accent-blue { color: #2563eb; }
.accent-green { color: #059669; }
.accent-orange { color: #ea580c; }
.panel-grid {
  display: flex;
  gap: 16px;
  flex-wrap: wrap;
}
.panel-card {
  flex: 1;
  min-width: 300px;
  background: #fff;
  border: 1px solid #ebeef5;
  border-radius: 8px;
  padding: 16px 20px;
}
.panel-title {
  font-size: 15px;
  font-weight: 600;
  color: #1f2937;
  display: block;
  margin-bottom: 16px;
}
.bar-chart {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  height: 160px;
  gap: 10px;
}
.bar-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  height: 100%;
}
.bar-val {
  font-size: 11px;
  color: #6b7280;
  margin-bottom: 4px;
}
.bar-track {
  flex: 1;
  width: 24px;
  background: #f3f4f6;
  border-radius: 4px;
  display: flex;
  align-items: flex-end;
  overflow: hidden;
}
.bar-fill {
  width: 100%;
  background: #2563eb;
  border-radius: 4px;
  min-height: 4px;
  transition: height 0.25s ease;
}
.bar-label {
  margin-top: 6px;
  font-size: 11px;
  color: #6b7280;
}
.rank-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 0;
  border-bottom: 1px solid #f3f4f6;
}
.rank-no {
  width: 22px;
  height: 22px;
  line-height: 22px;
  text-align: center;
  border-radius: 50%;
  background: #f3f4f6;
  color: #6b7280;
  font-size: 12px;
  font-weight: 600;
}
.rank-no.top {
  background: #eff6ff;
  color: #2563eb;
}
.rank-name {
  flex: 1;
  font-size: 13px;
  color: #1f2937;
}
.rank-meta {
  font-size: 12px;
  color: #6b7280;
}
.empty-tip {
  font-size: 13px;
  color: #9ca3af;
  padding: 24px 0;
  text-align: center;
}
</style>

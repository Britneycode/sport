<template>
  <view class="page" :class="{ 'focus-dark': trainingActive }">
    <!-- Hero 大图区 -->
    <view class="detail-hero">
      <image class="hero-img" :src="heroImage" mode="aspectFill" @error="heroImage = PLACEHOLDER_COVER" />
      <view class="detail-shade"></view>

      <!-- 顶部操作按钮 -->
      <view class="detail-actions" :style="{ top: headerTop + 'px' }">
        <view class="glass-action" @click="goBack"><sport-icon name="arrow-left" :size="34" color="#ffffff" /></view>
        <view class="glass-action" :class="{ favorite: isFav }" @click="toggleFavorite">
          <sport-icon name="heart" :size="34" color="#ffffff" />
        </view>
      </view>

      <!-- Hero 文案 -->
      <view class="detail-hero-copy">
        <view class="image-tag">{{ displayCategory }}</view>
        <view class="detail-title">{{ displayTitle }}</view>
        <view class="detail-subtitle">{{ displaySubtitle }}</view>
      </view>
    </view>

    <scroll-view scroll-y class="page-scroll">
      <!-- 统计数据 -->
      <view class="detail-stats card">
        <view>
          <sport-icon name="clock" :size="32" color="#0f766e" />
          <text class="stat-num">{{ course?.duration || 0 }}</text>
          <text class="stat-label">分钟</text>
        </view>
        <view>
          <sport-icon name="flame" :size="32" color="#0f766e" />
          <text class="stat-num">{{ course?.calories || 0 }}</text>
          <text class="stat-label">千卡</text>
        </view>
        <view>
          <sport-icon name="zap" :size="32" color="#0f766e" />
          <text class="stat-num">{{ displayCategory }}</text>
          <text class="stat-label">类型</text>
        </view>
        <view>
          <sport-icon name="book" :size="32" color="#0f766e" />
          <text class="stat-num">{{ course?.teacher || '待定' }}</text>
          <text class="stat-label">教练</text>
        </view>
      </view>

      <!-- 课程介绍 -->
      <view class="detail-section card">
        <view class="section-title-row">
          <view class="title-lg">课程介绍</view>
        </view>
        <view class="body-copy">{{ displayDescription }}</view>
      </view>

      <!-- 训练流程 -->
      <view class="detail-section card">
        <view class="section-title-row">
          <view class="title-lg">训练流程</view>
          <view class="meta">共 {{ phases.length }} 个{{ hasCustomLessons ? '动作' : '阶段' }}</view>
        </view>
        <view v-if="phases.length" class="lesson-list">
          <view
            v-for="(phase, idx) in phases"
            :key="phase.id"
            class="lesson-row"
            :class="{ active: idx === 0, playable: !!phase.video && trainingActive, locked: !!phase.video && !trainingActive, done: lessonDone(idx) }"
            @click="onPlayLesson(phase, idx)"
          >
            <image v-if="phase.image" class="lesson-thumb" :src="phase.image" mode="aspectFill" />
            <view v-else class="lesson-index">{{ phase.id }}</view>
            <view class="lesson-info">
              <view class="title-md">{{ phase.name }}</view>
              <view class="meta">
                {{ phase.time }}
                <text v-if="lessonDone(idx) && lessonCaloriesMap[idx]" class="lesson-burn">· 已消耗 {{ lessonCaloriesMap[idx] }} 千卡</text>
              </view>
            </view>
            <sport-icon v-if="lessonDone(idx)" name="check" :size="28" color="#0f766e" />
            <sport-icon v-else-if="phase.video && trainingActive" name="play" :size="28" color="#2dd4bf" />
            <sport-icon v-else-if="phase.video" name="play" :size="26" color="#71717a" />
          </view>
        </view>
        <view v-else class="empty-copy">课程时长待补充</view>
      </view>

      <!-- 教练卡片 -->
      <view class="detail-section card coach-card">
        <view class="coach-profile">
          <view class="coach-avatar">
            <image src="/static/images/avatar-placeholder.png" mode="aspectFill" />
          </view>
          <view>
            <view class="title-md">{{ course?.teacher || '教练待定' }}</view>
            <view class="meta">{{ course?.category ? '专注' + course.category + '训练' : '课程教练' }}</view>
          </view>
        </view>
      </view>

      <view class="bottom-placeholder"></view>
    </scroll-view>

    <!-- 训后 AI 教练复盘（战报条，结束训练后异步出现） -->
    <view v-if="aiLoading || aiComment" class="ai-review">
      <text class="ai-review-label">AI 教练</text>
      <text class="ai-review-text">{{ aiLoading ? '复盘生成中…' : aiComment }}</text>
    </view>

    <!-- 底部固定操作栏 -->
    <view class="detail-bottom">
      <!-- 训练中显示本场已累计的消耗（每看完一个动作视频就加一份） -->
      <view v-if="activeRecord" class="training-progress">
        <text>已看 {{ doneCount }}/{{ phases.length }} 个动作</text>
        <text class="training-burn">约 {{ burnedCalories }} 千卡</text>
      </view>
      <view
        class="btn-primary start-btn"
        :class="{ started: !!activeRecord, pending: trainingPending }"
        @click="onTraining"
      >
        <sport-icon :name="activeRecord ? 'pause' : 'play'" :size="30" color="#ffffff" />
        {{ trainingLabel }}
      </view>
    </view>

    <!-- 动作演示视频播放弹层 -->
    <view v-if="playingVideo" class="video-mask" @click="closeLessonVideo">
      <view class="video-panel" @click.stop>
        <view class="video-header">
          <text class="video-title">{{ playingName }}</text>
          <view class="video-close" @click="closeLessonVideo"><sport-icon name="x" :size="32" color="#ffffff" /></view>
        </view>
        <video
          id="lesson-video"
          class="lesson-video"
          :src="playingVideo"
          :autoplay="true"
          :show-fullscreen-btn="true"
          :show-play-btn="true"
          :controls="true"
          @error="onVideoError"
          @timeupdate="(e) => session.handleTimeUpdate(e, playingIndex)"
          @ended="onLessonEnded"
        />
      </view>
    </view>

    <!-- 训练完成报告弹窗 -->
    <WorkoutReportModal
      :visible="reportVisible"
      :course-title="displayTitle"
      :duration="reportData.duration"
      :calories="reportData.calories"
      :done-lessons="reportData.doneLessons"
      :total-lessons="reportData.totalLessons"
      :achievements="reportData.achievements"
      :ai-comment="aiComment"
      :ai-loading="aiLoading"
      @close="onReportClose"
      @view-records="openRecords"
    />
  </view>
</template>

<script setup>
import SportIcon from '@/components/sport-icon.vue'
import { ref, computed, onMounted } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import { store } from '@/uni_modules/uni-id-pages/common/store.js'
import { useWorkoutSession } from '@/common/use-workout-session.js'
import { resetThrottle } from '@/common/stats-cache.js'
import WorkoutReportModal from '@/components/workout-report-modal.vue'

const PLACEHOLDER_COVER = '/static/images/cover-placeholder.png'
const userApi = uniCloud.importObject('sport-user', { customUI: true })
const aiApi = uniCloud.importObject('sport-ai', { customUI: true })

const headerTop = ref(60)
onMounted(() => {
  let menuTop = 0
  try {
    if (typeof uni.getMenuButtonBoundingClientRect === 'function') {
      const menu = uni.getMenuButtonBoundingClientRect()
      if (menu && menu.bottom) menuTop = menu.bottom + 8
    }
  } catch (e) {}
  uni.getWindowInfo({
    success: (res) => {
      if (!menuTop) headerTop.value = (res.statusBarHeight || 20) + 44
    }
  })
  if (menuTop) headerTop.value = menuTop
})

const course = ref(null)
const loadFailed = ref(false)
const heroImage = ref(PLACEHOLDER_COVER)
const lessonUrlMap = ref({})
const isFav = ref(false)
const activeRecord = ref(null)
const favoritePending = ref(false)
const trainingPending = ref(false)
const aiComment = ref('')
const aiLoading = ref(false)
const trainingLabel = computed(() => activeRecord.value ? '结束并保存' : '开始训练')
// 开始训练后才允许看动作视频（训练时长与消耗要靠这条记录算）
const trainingActive = computed(() => !!activeRecord.value)
const playingVideo = ref('')
const playingName = ref('')
const playingIndex = ref(-1)
// 训练中已看完的动作：{ 序号: 该动作消耗千卡 }。序号是 phases 里的下标。
const lessonCaloriesMap = ref({})
const doneCount = computed(() => Object.keys(lessonCaloriesMap.value).length)
const burnedCalories = computed(() =>
  Object.values(lessonCaloriesMap.value).reduce((sum, item) => sum + (Number(item) || 0), 0)
)
const lessonDone = (idx) => Object.prototype.hasOwnProperty.call(lessonCaloriesMap.value, String(idx))

// 沉浸式连续跟练状态机：计时、>=85% 进度触发、播完自动休息连播下一个。
// 记消耗回调与 loadCourseState 内同一套 userApi.logLesson 逐动作记账逻辑保持一致。
const reportVisible = ref(false)
const reportData = ref({ duration: 0, calories: 0, doneLessons: 0, totalLessons: 0, achievements: [] })
const session = useWorkoutSession({
  phases: computed(() => phases.value),
  activeRecord: computed(() => activeRecord.value),
  lessonCaloriesMap: computed(() => lessonCaloriesMap.value),
  onLogLesson: async (idx) => {
    const data = await userApi.logLesson(activeRecord.value.id, idx)
    lessonCaloriesMap.value = {
      ...lessonCaloriesMap.value,
      [String(idx)]: Number(data && data.lesson && data.lesson.calories) || 0
    }
  },
  onOpenLesson: (phase, index) => onPlayLesson(phase, index)
})
const onReportClose = () => {
  reportVisible.value = false
  loadCourseState()
}

const mapCourse = (item) => ({
  id: item._id,
  title: item.title || '未命名课程',
  description: item.description || '暂无课程介绍',
  category: item.category || '',
  duration: Number(item.duration) || 0,
  calories: Number(item.calories) || 0,
  teacher: item.teacher || '',
  image: item.cover_images?.[0]?.url || PLACEHOLDER_COVER,
  lessons: Array.isArray(item.lessons) ? item.lessons : []
})

const ensureLogin = () => {
  if (store.userInfo?._id) return true
  uni.showModal({
    title: '请先登录',
    content: '登录后才能收藏课程和保存训练记录。',
    confirmText: '去登录',
    success: (res) => {
      if (!res.confirm) return
      uni.navigateTo({ url: '/uni_modules/uni-id-pages/pages/login/login-withoutpwd' })
    }
  })
  return false
}

const loadCourseState = async () => {
  if (!course.value?.id || !store.userInfo?._id) return
  try {
    const state = await userApi.getCourseState(course.value.id)
    isFav.value = !!state.favorite
    activeRecord.value = state.activeRecord || null
    lessonCaloriesMap.value = state.activeRecord?.lessonCalories || {}
  } catch (e) {
    console.error('[sport-user] getCourseState failed', e)
  }
}

const resolveLessonImageUrls = async (lessons) => {
  const fileIds = []
  const collect = (media) => {
    const raw = Array.isArray(media) ? media[0] : media
    if (!raw) return
    if (typeof raw === 'string') {
      if (raw.startsWith('cloud://')) fileIds.push(raw)
    } else if (raw.fileID) {
      fileIds.push(raw.fileID)
    }
  }
  for (const lesson of lessons || []) {
    collect(lesson?.image)
    collect(lesson?.video)
  }
  const unique = [...new Set(fileIds)]
  if (!unique.length) return
  try {
    const res = await uniCloud.getTempFileURL({ fileList: unique })
    const next = { ...lessonUrlMap.value }
    ;(res.fileList || []).forEach((file, index) => {
      const id = file?.fileID || unique[index]
      if (id && file?.tempFileURL) next[id] = file.tempFileURL
    })
    lessonUrlMap.value = next
  } catch (e) {
    console.error('[course-detail] getTempFileURL failed', e)
  }
}

onLoad(async (options) => {
  const courseId = options?.id ? decodeURIComponent(options.id) : ''
  try {
    const courseApi = uniCloud.importObject('sport-course')
    // 有 id 直接按 id 取单门；没 id 才退回列表取第一门
    const selected = courseId
      ? (await courseApi.getDetail(courseId)).course
      : ((await courseApi.getList()).list || [])[0]
    if (!selected) {
      loadFailed.value = true
      uni.showToast({ title: '未找到该课程', icon: 'none' })
      return
    }
    course.value = mapCourse(selected)
    heroImage.value = course.value.image
    await Promise.all([
      resolveLessonImageUrls(course.value.lessons),
      loadCourseState()
    ])
  } catch (e) {
    loadFailed.value = true
    console.error('[sport-course] getDetail failed', e)
    uni.showToast({ title: '课程加载失败，请稍后重试', icon: 'none' })
  }
})

const displayTitle = computed(() => {
  if (course.value?.title) return course.value.title
  return loadFailed.value ? '课程未找到' : '课程加载中'
})
const displayCategory = computed(() => course.value?.category || '精品课程')
const displayDescription = computed(() => {
  if (course.value?.description) return course.value.description
  return loadFailed.value ? '课程信息加载失败，请返回课程库重试。' : '正在加载课程信息…'
})
const displaySubtitle = computed(() => {
  const text = course.value?.description || ''
  if (!text) return displayDescription.value
  return text.length > 42 ? `${text.slice(0, 42)}…` : text
})

const hasCustomLessons = computed(() => Array.isArray(course.value?.lessons) && course.value.lessons.some((l) => l && l.name))

const phases = computed(() => {
  const lessons = Array.isArray(course.value?.lessons) ? course.value.lessons.filter((l) => l && l.name) : []
  if (lessons.length) {
    return lessons.map((l, i) => ({
      id: String(i + 1).padStart(2, '0'),
      name: l.name,
      time: `${l.duration || 0} 秒`,
      image: lessonImageUrl(l.image),
      video: lessonVideoUrl(l.video)
    }))
  }
  // 没配训练动作的课程退回按时长生成的三阶段流程
  const total = Number(course.value?.duration) || 0
  if (!total) return []
  const warm = Math.max(2, Math.round(total * 0.15))
  const cool = Math.max(2, Math.round(total * 0.15))
  const main = Math.max(0, total - warm - cool)
  return [
    { id: '01', name: '动态热身', time: `${warm} 分钟`, image: '' },
    { id: '02', name: '主训练', time: `${main} 分钟`, image: '' },
    { id: '03', name: '放松拉伸', time: `${cool} 分钟`, image: '' }
  ]
})

// 动作图片兼容云存储 fileID 与直链 url 两种存法
const lessonImageUrl = (image) => {
  if (Array.isArray(image)) image = image[0]
  if (!image) return ''
  const key = typeof image === 'string' ? image : image?.fileID
  return (key && lessonUrlMap.value[key]) || (typeof image === 'string' ? image : (image?.url || image?.path || ''))
}

// 动作视频地址：fileID 换成临时 https，直链原样用；无视频返回空串
const lessonVideoUrl = (video) => {
  if (Array.isArray(video)) video = video[0]
  if (!video) return ''
  if (typeof video === 'string') {
    return lessonUrlMap.value[video] || video
  }
  const key = video.fileID
  return (key && lessonUrlMap.value[key]) || video.url || video.path || ''
}

const onPlayLesson = (phase, index) => {
  if (!phase || !phase.video) {
    uni.showToast({ title: '该动作暂无演示视频', icon: 'none' })
    return
  }
  if (!trainingActive.value) {
    uni.showToast({ title: '请先点击下方的开始训练按钮后才可以观看动作训练视频', icon: 'none', duration: 2500 })
    return
  }
  playingName.value = phase.name || '动作演示'
  playingVideo.value = phase.video
  playingIndex.value = typeof index === 'number' ? index : -1
  // 原生 video 动态插入时 autoplay 不一定生效，主动 play 一次
  setTimeout(() => {
    try {
      uni.createVideoContext('lesson-video').play()
    } catch (e) {}
  }, 100)
}
const closeLessonVideo = () => {
  playingVideo.value = ''
  playingName.value = ''
  playingIndex.value = -1
}

// 视频播完才算看完了这个动作：按动作时长折算消耗，累加到本场训练
const onLessonEnded = async () => {
  const index = playingIndex.value
  if (index < 0 || !activeRecord.value?.id) return
  // 播完交给跟练状态机：记账（内部去重）、自动休息连播下一个、全部完成时开报告。
  const ended = await session.handleEnded(index)
  if (ended?.allDone) return
  // 状态机未接管（未训练中或未触发）时退回原有兜底记账。
  if (lessonDone(index)) return
  try {
    const data = await userApi.logLesson(activeRecord.value.id, index)
    lessonCaloriesMap.value = {
      ...lessonCaloriesMap.value,
      [String(index)]: Number(data?.lesson?.calories) || 0
    }
  } catch (e) {
    // 记录失败不打断训练，结束时云端会按已记下的动作重算
    console.error('[sport-user] logLesson failed', e)
  }
}
const onVideoError = () => {
  uni.showToast({ title: '视频加载失败，请稍后重试', icon: 'none' })
}

const toggleFavorite = async () => {
  if (!course.value?.id || favoritePending.value) return
  if (!ensureLogin()) return
  favoritePending.value = true
  try {
    const { favorite } = await userApi.toggleFavorite(course.value.id)
    isFav.value = favorite
    uni.showToast({ title: favorite ? '已收藏' : '已取消收藏', icon: 'none' })
  } catch (e) {
    console.error('[sport-user] toggleFavorite failed', e)
    uni.showToast({ title: '收藏操作失败', icon: 'none' })
  } finally {
    favoritePending.value = false
  }
}

const onTraining = async () => {
  if (!course.value?.id || trainingPending.value) return
  if (!ensureLogin()) return
  trainingPending.value = true
  try {
    if (!activeRecord.value) {
      const { record } = await userApi.startTraining(course.value.id)
      activeRecord.value = record
      lessonCaloriesMap.value = {}
      session.startClock()
      uni.showToast({ title: '训练已开始，看完动作视频会自动计入消耗', icon: 'none' })
      return
    }
    const { record, newlyAchieved } = await userApi.finishTraining(activeRecord.value.id)
    activeRecord.value = null
    lessonCaloriesMap.value = {}
    resetThrottle()
    // 完成整节课：打开报告弹窗；时长/消耗以云端返回为准，并附带本次新达成的目标成就。
    const doneCount = Array.isArray(record.lesson_logs)
      ? record.lesson_logs.filter(item => item && item.name).length
      : 0
    reportData.value = {
      duration: record.duration,
      calories: record.calories,
      doneLessons: doneCount,
      totalLessons: phases.value.length,
      achievements: Array.isArray(newlyAchieved) ? newlyAchieved : []
    }
    reportVisible.value = true
    uni.showToast({ title: `已保存 ${record.duration} 分钟 · ${record.calories} 千卡`, icon: 'none' })
    // 战报落库后异步拉 AI 教练一句话复盘，不阻塞保存反馈
    aiComment.value = ''
    aiLoading.value = true
    aiApi.reviewWorkout(record.id)
      .then((res) => { aiComment.value = res?.comment || '' })
      .catch((e) => { console.error('[sport-ai] reviewWorkout failed', e) })
      .finally(() => { aiLoading.value = false })
  } catch (e) {
    console.error('[sport-user] training failed', e)
    uni.showToast({ title: '训练记录保存失败', icon: 'none' })
  } finally {
    trainingPending.value = false
  }
}

const openRecords = () => {
  uni.switchTab({ url: '/pages/records/records' })
}

const goBack = () => {
  uni.navigateBack({ delta: 1 })
}
</script>

<style>
.page {
  min-height: 100vh;
  background: var(--canvas);
  display: flex;
  flex-direction: column;
}
.page-scroll {
  flex: 1;
  padding: 32rpx;
}
.bottom-placeholder { height: 220rpx; }

/* 训后 AI 教练复盘条 */
.ai-review {
  position: fixed;
  left: 32rpx;
  right: 32rpx;
  bottom: 190rpx;
  z-index: 15;
  display: flex;
  gap: 16rpx;
  align-items: flex-start;
  padding: 22rpx 26rpx;
  border-radius: var(--radius);
  background: rgba(37, 99, 235, 0.94);
  color: white;
}
.ai-review-label {
  flex-shrink: 0;
  font-size: 22rpx;
  font-weight: 700;
  opacity: 0.85;
  margin-top: 2rpx;
}
.ai-review-text {
  font-size: 24rpx;
  line-height: 1.5;
}

/* Hero */
.detail-hero {
  height: 860rpx;
  position: relative;
  color: white;
  overflow: hidden;
}
.hero-img {
  width: 100%;
  height: 100%;
}
.detail-shade {
  position: absolute;
  inset: 0;
  background: rgba(17, 19, 21, 0.56);
}
.detail-actions {
  position: absolute;
  left: 32rpx;
  right: 32rpx;
  display: flex;
  justify-content: space-between;
}
.glass-action {
  width: 88rpx;
  height: 88rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius);
  color: white;
  background: rgba(12, 27, 58, 0.35);
  border: 2rpx solid rgba(255, 255, 255, 0.3);
}
.glass-action.favorite {
  background: var(--orange);
  border-color: var(--orange);
}
.detail-hero-copy {
  position: absolute;
  left: 40rpx;
  right: 40rpx;
  bottom: 56rpx;
}
.image-tag {
  display: inline-flex;
  padding: 12rpx 24rpx;
  border-radius: var(--radius);
  color: white;
  background: var(--orange);
  margin-bottom: 24rpx;
  font-size: 22rpx;
  font-weight: 700;
}
.detail-title {
  font-size: 60rpx;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.15;
}
.detail-subtitle {
  margin-top: 16rpx;
  color: rgba(255, 255, 255, 0.72);
  font-size: 24rpx;
  line-height: 1.6;
}

/* 统计数据 */
.detail-stats {
  display: flex;
  padding: 28rpx 12rpx;
  margin-bottom: 24rpx;
}
.detail-stats view {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4rpx;
  border-right: 2rpx solid var(--line);
}
.detail-stats view:last-child { border-right: none; }
.blue-color {
  width: 32rpx;
  height: 32rpx;
  margin-bottom: 8rpx;
}
.stat-num {
  max-width: 100%;
  padding: 0 6rpx;
  font-size: 32rpx;
  font-weight: 700;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.stat-label {
  font-size: 20rpx;
  color: var(--muted);
}

/* Section 通用 */
.detail-section {
  padding: 36rpx;
  margin-bottom: 24rpx;
}
.section-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 24rpx;
}
.title-lg {
  font-size: 38rpx;
  font-weight: 800;
  color: var(--ink);
}
.title-md {
  font-size: 28rpx;
  font-weight: 700;
  color: var(--ink);
}
.meta {
  color: var(--muted);
  font-size: 24rpx;
}

/* 课程介绍 */
.body-copy {
  color: #54627d;
  font-size: 26rpx;
  line-height: 1.9;
}

/* 训练流程 */
.lesson-list {
  display: flex;
  flex-direction: column;
}
.lesson-row {
  min-height: 128rpx;
  display: flex;
  align-items: center;
  gap: 24rpx;
  padding: 16rpx;
  border-bottom: 2rpx solid var(--line);
  color: var(--muted);
}
.lesson-row:last-child { border-bottom: none; }
.lesson-row.active {
  color: var(--blue);
  background: var(--blue-soft);
  border-radius: var(--radius);
  border: none;
}
.lesson-thumb {
  width: 72rpx;
  height: 72rpx;
  border-radius: 12rpx;
  flex-shrink: 0;
}
.lesson-index {
  font-size: 28rpx;
  font-weight: 800;
  width: 80rpx;
  flex-shrink: 0;
}
.lesson-info { flex: 1; min-width: 0; }
.empty-copy {
  padding: 40rpx 0;
  text-align: center;
  color: var(--muted);
  font-size: 24rpx;
}

/* 教练卡片 */
.coach-profile {
  display: flex;
  align-items: center;
  gap: 20rpx;
}
.coach-avatar {
  width: 108rpx;
  height: 108rpx;
  border-radius: 50%;
  overflow: hidden;
  flex-shrink: 0;
}
.coach-avatar image {
  width: 100%;
  height: 100%;
}

/* 底部固定栏 */
.detail-bottom {
  position: fixed;
  z-index: 10;
  left: 0;
  right: 0;
  bottom: 0;
  min-height: 148rpx;
  padding: 20rpx 32rpx;
  padding-bottom: calc(20rpx + env(safe-area-inset-bottom));
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: rgba(255, 255, 255, 0.96);
  border-top: 2rpx solid var(--line);
}
.start-btn {
  flex: 1;
  width: 100%;
  min-width: 0;
}
.start-btn.started {
  background: var(--orange);
}
.start-btn.pending {
  opacity: 0.7;
}

/* 可播放的动作行：给一点可点提示 */
.lesson-row.playable:active {
  background: var(--blue-soft);
}
/* 看完的动作：整行点亮，右侧换成对勾 */
.lesson-row.done .title-md {
  color: var(--success);
}
.lesson-burn {
  color: var(--success);
  font-weight: 600;
}

/* 训练中的累计消耗 */
.training-progress {
  display: flex;
  flex-direction: column;
  gap: 4rpx;
  margin-right: 24rpx;
  font-size: 22rpx;
  color: var(--muted);
  white-space: nowrap;
}
.training-burn {
  color: var(--orange);
  font-size: 26rpx;
  font-weight: 700;
}

/* 动作演示视频弹层 */
.video-mask {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  bottom: 0;
  z-index: 999;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 32rpx;
}
.video-panel {
  width: 100%;
  background: #000;
  border-radius: var(--radius);
  overflow: hidden;
}
.video-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20rpx 24rpx;
  background: rgba(255, 255, 255, 0.08);
}
.video-title {
  flex: 1;
  min-width: 0;
  color: #fff;
  font-size: 28rpx;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.video-close {
  color: #fff;
  font-size: 32rpx;
  padding: 0 12rpx;
}
.lesson-video {
  width: 100%;
  height: 420rpx;
}

/* 全局 btn-primary 已在 App.vue 定义 */

/* 跟练进行中原位暗色专注态（法则 1：暗色本身传达训练状态） */
.page.focus-dark {
  background: var(--dark-canvas);
  color: var(--dark-ink);
}
.page.focus-dark .card,
.page.focus-dark .content-sheet,
.page.focus-dark .section-card {
  background: var(--dark-surface);
  border-color: var(--dark-line);
  color: var(--dark-ink);
}
.page.focus-dark .title-lg,
.page.focus-dark .title-md,
.page.focus-dark .lesson-title {
  color: var(--dark-ink);
}
.page.focus-dark .meta,
.page.focus-dark .lesson-meta {
  color: var(--dark-muted);
}
/* 暗色态下原本用日间 token 的数字/正文会失去对比度，这里统一换回 dark token（审查 P1-2） */
.page.focus-dark .stat-num,
.page.focus-dark .lesson-index,
.page.focus-dark .empty-copy {
  color: var(--dark-ink);
}
.page.focus-dark .stat-label,
.page.focus-dark .body-copy,
.page.focus-dark .lesson-row {
  color: var(--dark-muted);
}
.page.focus-dark .lesson-burn {
  color: var(--dark-accent);
}
.page.focus-dark .detail-stats view {
  border-right-color: var(--dark-line);
}
.page.focus-dark .lesson-row.active {
  background: rgba(45, 212, 191, 0.12);
  color: var(--dark-accent);
}
.page.focus-dark .detail-bottom {
  background: var(--dark-surface);
  border-top-color: var(--dark-line);
}
.page.focus-dark .training-progress { color: var(--dark-muted); }
.page.focus-dark .training-burn { color: var(--dark-accent); }

</style>

<template>
  <view class="page">
    <!-- 自定义导航栏 -->
    <view class="nav-bar">
      <view class="nav-status-bar" :style="{ height: statusBarHeight + 'px' }"></view>
      <view class="nav-content">
        <view class="display-title">课程库</view>
        <view class="subtitle">专业课程，科学训练每一天</view>
      </view>
    </view>

    <scroll-view scroll-y class="page-scroll">
      <!-- 搜索框 -->
      <view class="search-box">
        <sport-icon name="search" :size="32" color="#71717a" />
        <input v-model="keyword" class="search-input" placeholder="搜索课程、教练或训练目标" placeholder-class="search-placeholder" />
      </view>

      <!-- 筛选 chips -->
      <scroll-view scroll-x class="filter-row" :show-scrollbar="false">
        <view
          v-for="item in filters"
          :key="item"
          class="filter-chip"
          :class="{ selected: currentFilter === item }"
          @click="currentFilter = item"
        >{{ item }}</view>
      </scroll-view>

      <!-- 列表头部 -->
      <view class="library-head">
        <view>
          <view class="title-lg">{{ currentFilter === '全部' ? '全部课程' : currentFilter + '课程' }}</view>
          <view class="meta">共 {{ filteredCourses.length }} 节精品课程</view>
        </view>
        <view class="sort-action" @click="toggleSort">
          {{ sortLabel }}
          <sport-icon name="chevron-right" :size="28" color="#71717a" />
        </view>
      </view>

      <!-- 课程网格 -->
      <view v-if="!loading" class="library-grid">
        <view
          v-for="course in filteredCourses"
          :key="course.id"
          class="card library-item"
          @click="openDetail(course)"
        >
          <view class="course-image">
            <image :src="course.image" mode="aspectFill" lazy-load @error="course.image = PLACEHOLDER_COVER" />
            <view v-if="course.category" class="image-tag">{{ course.category }}</view>
            <view class="play-orb"><sport-icon name="play" :size="28" color="#ffffff" /></view>
          </view>
          <view class="course-copy">
            <view class="title-md">{{ course.title }}</view>
            <view class="meta">{{ course.meta }}</view>
          </view>
        </view>
      </view>

      <view v-if="loading" class="empty-copy">加载中…</view>
      <view v-else-if="!filteredCourses.length" class="empty-copy">暂无符合条件的课程</view>

      <view class="bottom-placeholder"></view>
    </scroll-view>
  </view>
</template>

<script setup>
import SportIcon from '@/components/sport-icon.vue'
import { ref, computed, onMounted } from 'vue'
import { onLoad } from '@dcloudio/uni-app'

const PLACEHOLDER_COVER = '/static/images/cover-placeholder.png'

const statusBarHeight = ref(20)
onMounted(() => {
  uni.getWindowInfo({ success: (res) => { statusBarHeight.value = res.statusBarHeight || 20 } })
})

const currentFilter = ref('全部')
const filters = ref(['全部'])

const loadFilters = async () => {
  try {
    const res = await uniCloud.database()
      .collection('sport-category')
      .orderBy('sort asc, created_at asc')
      .limit(100)
      .get()
    const names = (res.result.data || []).map((item) => item.name).filter(Boolean)
    if (names.length) filters.value = ['全部', ...names]
  } catch (e) {
    console.error('[sport-category] loadFilters failed', e)
  }
}
const keyword = ref('')
const sortMode = ref('default')
const sortLabel = computed(() => sortMode.value === 'duration' ? '时长优先' : '综合排序')

const toggleSort = () => {
  sortMode.value = sortMode.value === 'duration' ? 'default' : 'duration'
}

const courses = ref([])
const loading = ref(true)

const mapCourse = (item) => ({
  id: item._id,
  title: item.title || '未命名课程',
  description: item.description || '',
  category: item.category || '',
  duration: Number(item.duration) || 0,
  meta: `${item.duration || 0} 分钟 · ${item.calories || 0} 千卡 · ${item.teacher || '教练待定'}`,
  image: item.cover_images?.[0]?.url || PLACEHOLDER_COVER
})

const loadCourses = async () => {
  loadFilters()
  loading.value = true
  try {
    const { list } = await uniCloud.importObject('sport-course').getList()
    courses.value = (list || []).map(mapCourse)
  } catch (e) {
    console.error('[sport-course] getList failed', e)
    uni.showToast({ title: '课程加载失败，请稍后重试', icon: 'none' })
  } finally {
    loading.value = false
  }
}

onLoad(loadCourses)

const filteredCourses = computed(() => {
  const kw = keyword.value.trim()
  const list = courses.value.filter(course =>
    (currentFilter.value === '全部' || course.category === currentFilter.value) &&
    (!kw || course.title.includes(kw) || course.meta.includes(kw) || course.description.includes(kw))
  )
  return sortMode.value === 'duration'
    ? [...list].sort((a, b) => a.duration - b.duration)
    : list
})

const openDetail = (course) => {
  if (!course?.id) return
  uni.navigateTo({ url: `/pages/course-detail/course-detail?id=${encodeURIComponent(course.id)}` })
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
  padding: 0 32rpx 0;
}
.bottom-placeholder { height: 200rpx; }

/* 导航栏 */
.nav-bar {
  background: var(--canvas);
  padding: 0 32rpx 32rpx;
}
.nav-status-bar { width: 100%; }
.nav-content { padding-top: 16rpx; }
.display-title {
  font-size: 48rpx;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--ink);
  line-height: 1.25;
}
.subtitle {
  color: var(--muted);
  font-size: 26rpx;
  margin-top: 12rpx;
}

/* 搜索框 */
.search-box {
  height: 96rpx;
  display: flex;
  align-items: center;
  gap: 20rpx;
  padding: 0 32rpx;
  background: var(--surface);
  border: 2rpx solid var(--line);
  border-radius: var(--radius);
  color: var(--muted);
  font-size: 26rpx;
  margin-bottom: 24rpx;
}
.search-input {
  flex: 1;
  height: 100%;
  font-size: 26rpx;
  color: var(--ink);
}
.search-placeholder {
  color: var(--muted);
  font-size: 26rpx;
}

/* 筛选 chips */
.filter-row {
  white-space: nowrap;
  margin: 0 -32rpx;
  padding: 0 32rpx 16rpx;
  display: flex;
}
.filter-chip {
  display: inline-block;
  padding: 16rpx 36rpx;
  border-radius: var(--radius);
  background: var(--surface);
  border: 2rpx solid var(--line);
  color: var(--muted);
  font-size: 26rpx;
  margin-right: 16rpx;
  flex-shrink: 0;
}
.filter-chip.selected {
  background: var(--blue);
  color: white;
  border-color: var(--blue);
}

/* 列表头部 */
.library-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin: 40rpx 0 24rpx;
}
.library-head .title-lg {
  font-size: 38rpx;
  font-weight: 800;
  color: var(--ink);
}
.library-head .meta {
  margin-top: 6rpx;
  font-size: 22rpx;
}
.sort-action {
  display: flex;
  align-items: center;
  gap: 8rpx;
  color: var(--muted);
  font-size: 24rpx;
}

/* 课程网格 */
.library-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 20rpx;
}
.library-item {
  width: calc(50% - 10rpx);
}
.library-item .course-image {
  height: 360rpx;
  position: relative;
  overflow: hidden;
}
.library-item .course-image image {
  width: 100%;
  height: 100%;
}
.library-item .course-image::after {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(17, 19, 21, 0.56);
}
.library-item .course-copy {
  padding: 24rpx;
}
.library-item .course-copy .meta {
  margin-top: 12rpx;
  font-size: 22rpx;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 课程图片通用 */
.image-tag {
  position: absolute;
  z-index: 2;
  top: 20rpx;
  left: 20rpx;
  padding: 8rpx 16rpx;
  border-radius: var(--radius);
  color: white;
  background: rgba(15, 28, 56, 0.68);
  font-size: 20rpx;
  font-weight: 600;
}
.play-orb {
  position: absolute;
  z-index: 2;
  right: 20rpx;
  bottom: 20rpx;
  width: 64rpx;
  height: 64rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius);
  color: white;
  background: var(--blue);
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
.empty-copy {
  padding: 80rpx 0;
  text-align: center;
  color: var(--muted);
  font-size: 26rpx;
}
</style>

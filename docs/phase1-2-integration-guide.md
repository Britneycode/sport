# 阶段一 & 阶段二剩余 4 处页面接线指南

本 PR 已直接完成：
- 修复 `AI运动健身管理后台/pages/sport-records/list.vue`（正则转义防崩溃、用户下拉、`uni-datetime-picker`、历史空日期防 `Invalid Date`）
- 清理冗余目录 `运动健身/uniCloud-tcb/` 与 `AI运动健身管理后台/pages/index/test.ts`
- 新增 6 个零依赖即插即用模块：`use-user-page.js`、`media.js`、`use-workout-session.js`、`workout-report-modal.vue`、`active-session-bar.vue`、`sport-dashboard.vue`

以下 4 个既有文件只需在本地 HBuilderX 中做极小接线（约 5 分钟）即可全量生效：

## 1. `运动健身/uniCloud-aliyun/cloudfunctions/sport-user/index.obj.js`

1. **`finishTraining` 堵住挂机刷卡路里漏洞**：将 `lessonLogs.length ? ... : ...` 改为判断课程是否配置了带视频的动作：
   ```js
   const course = await getCourse(record.course_id)
   const hasVideoLessons = Array.isArray(course?.lessons) && course.lessons.some(l => l && l.name && l.video)
   const calories = hasVideoLessons
     ? lessonLogs.reduce((sum, item) => sum + (Number(item.calories) || 0), 0)
     : Math.max(1, Math.round(plannedCalories * elapsedMinutes / plannedDuration))
   ```
2. **`getHome` 返回 `activeSession`**：查询 `status: 'in_progress'` 最新 1 条记录，在返回对象中增加：
   ```js
   activeSession: active ? {
     recordId: active._id,
     courseId: active.course_id,
     courseTitle: active.course_title,
     startedAt: toMillis(active.started_at)
   } : null
   ```

## 2. `运动健身/pages/course-detail/course-detail.vue`

1. 引入 `useWorkoutSession` 与 `WorkoutReportModal`：
   ```js
   import { useWorkoutSession } from '@/common/use-workout-session.js'
   import WorkoutReportModal from '@/components/workout-report-modal.vue'
   ```
2. 在 `<video>` 上补充 `@timeupdate="(e) => session.handleTimeUpdate(e, playingIndex)"`，在 `onLessonEnded` 内调用 `session.handleEnded(playingIndex.value)`；开始训练后调用 `session.startClock()`，结束训练后打开 `<WorkoutReportModal />`。

## 3. `运动健身/pages/home/home.vue`

引入 `<ActiveSessionBar :session="stats.activeSession" />` 放在首页顶部统计卡上方，实现「进行中训练悬浮恢复条」。

## 4. `AI运动健身管理后台/pages/index/index.vue`

引入并挂载 `SportDashboard`（`import SportDashboard from './sport-dashboard.vue'`），放在首页模板顶部即可立得业务数据看板。

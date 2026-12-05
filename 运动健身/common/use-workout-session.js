import { ref, computed, onUnmounted } from 'vue'

/**
 * 沉浸式连续跟练状态机：
 * 1. 基于 activeRecord.startedAt 的实时计时器（切后台回来时间不漂移）
 * 2. 视频进度 >= 85% 或播完自动记消耗 + 轻震动反馈（带会话防重锁）
 * 3. 当前动作播完自动进入 10 秒组间休息并无缝连播下一个未完成动作
 */
export function useWorkoutSession({
  phases,
  activeRecord,
  lessonCaloriesMap,
  onLogLesson,
  onOpenLesson,
  restDuration = 10
}) {
  const elapsedSec = ref(0)
  const restSec = ref(0)
  const nextIndex = ref(-1)
  const loggedSet = new Set()
  let clockTimer = null
  let restTimer = null

  const elapsedText = computed(() => {
    const m = String(Math.floor(elapsedSec.value / 60)).padStart(2, '0')
    const s = String(elapsedSec.value % 60).padStart(2, '0')
    return `${m}:${s}`
  })

  const nextLesson = computed(() => {
    const list = phases.value || []
    return nextIndex.value >= 0 ? list[nextIndex.value] || null : null
  })

  const startClock = () => {
    stopClock()
    const tick = () => {
      const started = Number(activeRecord.value?.startedAt || 0)
      elapsedSec.value = started ? Math.max(0, Math.floor((Date.now() - started) / 1000)) : 0
    }
    tick()
    clockTimer = setInterval(tick, 1000)
  }

  const stopClock = () => {
    if (clockTimer) clearInterval(clockTimer)
    clockTimer = null
  }

  const stopRest = () => {
    if (restTimer) clearInterval(restTimer)
    restTimer = null
    restSec.value = 0
  }

  const resetSession = () => {
    stopClock()
    stopRest()
    loggedSet.clear()
    elapsedSec.value = 0
    nextIndex.value = -1
  }

  const isDone = (idx) =>
    Object.prototype.hasOwnProperty.call(lessonCaloriesMap.value || {}, String(idx))

  const findNextPlayable = (fromIdx) => {
    const list = phases.value || []
    for (let i = fromIdx + 1; i < list.length; i++) {
      if (list[i]?.video && !isDone(i)) return i
    }
    return -1
  }

  const triggerLog = async (idx) => {
    if (idx < 0 || !activeRecord.value?.id) return
    if (loggedSet.has(idx) || isDone(idx)) return
    loggedSet.add(idx)
    try {
      await onLogLesson(idx)
      if (typeof uni.vibrateShort === 'function') uni.vibrateShort({ type: 'light' })
    } catch (e) {
      loggedSet.delete(idx)
    }
  }

  const handleTimeUpdate = (e, currentIdx) => {
    const { currentTime = 0, duration = 0 } = e?.detail || {}
    if (duration > 0 && currentTime / duration >= 0.85) {
      triggerLog(currentIdx)
    }
  }

  const handleEnded = async (currentIdx) => {
    await triggerLog(currentIdx)
    const next = findNextPlayable(currentIdx)
    if (next < 0) return { allDone: true }

    nextIndex.value = next
    stopRest()
    restSec.value = restDuration
    restTimer = setInterval(() => {
      restSec.value -= 1
      if (restSec.value <= 0) {
        stopRest()
        onOpenLesson(phases.value[next], next)
      }
    }, 1000)
    return { allDone: false, next }
  }

  const skipRest = () => {
    const idx = nextIndex.value
    stopRest()
    if (idx >= 0 && phases.value?.[idx]) {
      onOpenLesson(phases.value[idx], idx)
    }
  }

  onUnmounted(resetSession)

  return {
    elapsedSec,
    elapsedText,
    restSec,
    nextIndex,
    nextLesson,
    startClock,
    stopClock,
    stopRest,
    resetSession,
    findNextPlayable,
    triggerLog,
    handleTimeUpdate,
    handleEnded,
    skipRest
  }
}

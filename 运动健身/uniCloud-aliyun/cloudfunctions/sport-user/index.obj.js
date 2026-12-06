// 跃动业务云对象：收藏、周目标、打卡、训练记录、身体数据和消息中心
const db = uniCloud.database()
const command = db.command
const aggregateCommand = command.aggregate
const uniIdCommon = require('uni-id-common')

const COLLECTIONS = {
	courses: 'sport-course',
	favorites: 'sport-favorites',
	goals: 'sport-training-goals',
	checkins: 'sport-checkins',
	records: 'sport-training-records',
	bodyMetrics: 'sport-body-metrics',
	messages: 'sport-messages',
	users: 'uni-id-users'
}

const TIMEZONE_OFFSET = 8 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
const LEVEL_STEP = 500
const DEFAULT_WEEKLY_GOAL = 5

function fail(message, errCode = 'SPORT_ERROR') {
	throw { errCode, errMsg: message }
}

// 单次训练的合理上限：课程最长 600 分钟（schema 的 maximum），
// 超过这个数基本是「开了没关」而不是真练了这么久。
// 不设上限时，忘关一晚就会记 720 分钟，直接污染月统计、等级与经验值。
const MAX_TRAIN_MINUTES = 600

// 由开始时间算实际训练分钟：至少 1 分钟，最多 MAX_TRAIN_MINUTES。
// 超上限按上限记（不丢弃这次记录，用户手动结束的意图仍然有效）。
function trainMinutesOf(startedAt, now = Date.now()) {
	const raw = Math.ceil((now - toMillis(startedAt)) / 60000)
	return Math.min(MAX_TRAIN_MINUTES, Math.max(1, raw || 0))
}

// 单个动作的消耗：动作时长 / 课程总时长 * 课程总消耗。
// 课程时长是分钟、动作时长是秒，先统一成秒；课程没填时长或消耗时按 0 处理，
// 不能让除零算出 Infinity 再写进 int 字段（云端会直接拒写）。
function lessonCaloriesOf(seconds, plannedMinutes, plannedCalories) {
	const totalSeconds = Math.max(0, Number(plannedMinutes) || 0) * 60
	const budget = Math.max(0, Number(plannedCalories) || 0)
	const own = Math.max(0, Math.round(Number(seconds) || 0))
	if (!totalSeconds || !budget || !own) return 0
	return Math.max(0, Math.round((budget * own) / totalSeconds))
}

async function ensureUser(ctx) {
	if (ctx.uid) return
	const token = ctx.getUniIdToken()
	if (!token) fail('请先登录', 'SPORT_LOGIN_REQUIRED')
	const result = await ctx.uniId.checkToken(token)
	if (result.errCode) throw result
	ctx.uid = result.uid
	if (result.token && ctx.response) {
		ctx.response.newToken = {
			token: result.token,
			tokenExpired: result.tokenExpired
		}
	}
}

// 训练记录要存一份昵称快照，后台按 user_id 认不出是谁。
// 微信小程序注册时 uni-id 拿不到昵称（昵称字段本来就是空的），
// 这里返回空串会让后台那一列显示成「-」，看起来像是没写进去 —— PDF 15 第 2 节就是这个现象。
// 兜底用「微信用户」，与个人中心 common/display-name.js 的判断保持一致。
async function nicknameOf(uid) {
	try {
		const res = await db.collection(COLLECTIONS.users).doc(uid).field({ nickname: true, username: true }).get()
		const row = res.data && res.data[0]
		const name = ((row && (row.nickname || row.username)) || '').trim()
		return name || '微信用户'
	} catch (e) {
		return '微信用户'
	}
}

function pad(value) {
	return String(value).padStart(2, '0')
}

function localDate(value = Date.now()) {
	return new Date(Number(value) + TIMEZONE_OFFSET)
}

function dateKey(value = Date.now()) {
	const date = localDate(value)
	return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}

function dayStart(key) {
	const [year, month, day] = String(key).split('-').map(Number)
	return Date.UTC(year, month - 1, day) - TIMEZONE_OFFSET
}

function startOfDay(value = Date.now()) {
	return dayStart(dateKey(value))
}

function startOfWeek(value = Date.now()) {
	const date = localDate(value)
	const weekday = date.getUTCDay() || 7
	return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - weekday + 1) - TIMEZONE_OFFSET
}

function startOfMonth(value = Date.now(), monthOffset = 0) {
	const date = localDate(value)
	return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + monthOffset, 1) - TIMEZONE_OFFSET
}

function daysInMonth(value = Date.now()) {
	const date = localDate(value)
	return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()
}

function toMillis(value) {
	if (!value) return 0
	if (value instanceof Date) return value.getTime()
	const parsed = new Date(value).getTime()
	return Number.isNaN(parsed) ? Number(value) || 0 : parsed
}

function formatClock(value) {
	const date = localDate(toMillis(value))
	return `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`
}

function formatRecordTime(value, now = Date.now()) {
	const key = dateKey(value)
	const today = dateKey(now)
	const yesterday = dateKey(startOfDay(now) - DAY_MS)
	if (key === today) return `今天 ${formatClock(value)}`
	if (key === yesterday) return `昨天 ${formatClock(value)}`
	const date = localDate(value)
	return `${date.getUTCMonth() + 1}月${date.getUTCDate()}日 ${formatClock(value)}`
}

function formatBodyDate(value) {
	const date = localDate(value)
	return `${date.getUTCFullYear()}年${date.getUTCMonth() + 1}月${date.getUTCDate()}日`
}

function trendPercent(current, previous) {
	if (!previous) return current > 0 ? '新增' : '—'
	const percent = Math.round(((current - previous) / previous) * 100)
	return `${percent > 0 ? '+' : ''}${percent}%`
}

function checkinSummary(rows, now = Date.now()) {
	const keys = new Set((rows || []).map(item => item.date))
	let current = 0
	let cursor = dateKey(now)
	if (!keys.has(cursor)) {
		cursor = dateKey(startOfDay(now) - DAY_MS)
		if (!keys.has(cursor)) return { current: 0, longest: longestStreak(keys) }
	}
	while (keys.has(cursor)) {
		current += 1
		cursor = dateKey(dayStart(cursor) - DAY_MS)
	}
	return { current, longest: longestStreak(keys) }
}

function longestStreak(keys) {
	const sorted = [...keys].sort()
	let longest = 0
	let run = 0
	let previous = null
	for (const key of sorted) {
		const current = dayStart(key)
		if (previous !== null && current - previous === DAY_MS) {
			run += 1
		} else {
			run = 1
		}
		longest = Math.max(longest, run)
		previous = current
	}
	return longest
}

function courseCover(course) {
	const first = Array.isArray(course.cover_images) ? course.cover_images[0] : null
	return first && first.url ? first.url : ''
}

function compactCourse(course) {
	return {
		id: course._id,
		title: course.title || '未命名课程',
		description: course.description || '',
		category: course.category || '',
		duration: Number(course.duration) || 0,
		calories: Number(course.calories) || 0,
		teacher: course.teacher || '',
		image: courseCover(course),
		meta: `${Number(course.duration) || 0} 分钟 · ${Number(course.calories) || 0} 千卡`
	}
}

function compactRecord(record, now = Date.now()) {
	return {
		id: record._id,
		courseId: record.course_id || '',
		name: record.course_title || '训练课程',
		time: formatRecordTime(record.finished_at || record.started_at, now),
		duration: Number(record.duration_minutes) || 0,
		calories: Number(record.calories) || 0,
		desc: `${Number(record.duration_minutes) || 0} 分钟 · ${Number(record.calories) || 0} 千卡`,
		image: record.cover_url || ''
	}
}

function compactMessage(message) {
	return {
		id: message._id,
		type: message.type,
		title: message.title || '通知',
		content: message.content || '',
		read: !!message.read,
		createdAt: toMillis(message.created_at),
		time: formatRecordTime(message.created_at)
	}
}

function compactBodyMetric(item) {
	return {
		id: item._id,
		weight: Number(item.weight),
		bodyFat: item.body_fat === null || item.body_fat === undefined ? null : Number(item.body_fat),
		waist: item.waist === null || item.waist === undefined ? null : Number(item.waist),
		recordedAt: toMillis(item.recorded_at),
		date: formatBodyDate(item.recorded_at)
	}
}

async function getCourse(courseId) {
	if (!courseId) fail('缺少课程参数', 'SPORT_COURSE_REQUIRED')
	const result = await db.collection(COLLECTIONS.courses).doc(courseId).get()
	const course = result.data && result.data[0]
	if (!course) fail('未找到该课程', 'SPORT_COURSE_NOT_FOUND')
	return course
}

async function getWeeklyGoal(uid) {
	const result = await db.collection(COLLECTIONS.goals).where({ user_id: uid }).limit(1).get()
	const goal = result.data && result.data[0]
	return {
		weeklyTarget: goal ? Number(goal.weekly_target) || DEFAULT_WEEKLY_GOAL : DEFAULT_WEEKLY_GOAL,
		updatedAt: goal ? toMillis(goal.updated_at) : 0
	}
}

async function getCompletedRecords(uid, start, end, order = 'asc', limit = 1000) {
	const result = await db.collection(COLLECTIONS.records)
		.where({
			user_id: uid,
			status: 'completed',
			started_at: command.gte(new Date(start)).and(command.lt(new Date(end)))
		})
		.orderBy('started_at', order)
		.limit(limit)
		.get()
	return result.data || []
}

async function getAllCheckins(uid) {
	const result = await db.collection(COLLECTIONS.checkins)
		.where({ user_id: uid })
		.orderBy('date', 'asc')
		.limit(1000)
		.get()
	return result.data || []
}

async function countUnread(uid) {
	const result = await db.collection(COLLECTIONS.messages)
		.where({ user_id: uid, read: false })
		.count()
	return result.total || 0
}

async function aggregateTotals(uid) {
	const result = await db.collection(COLLECTIONS.records)
		.aggregate()
		.match({ user_id: uid, status: 'completed' })
		.group({
			_id: null,
			totalWorkouts: aggregateCommand.sum(1),
			totalMinutes: aggregateCommand.sum('$duration_minutes'),
			totalCalories: aggregateCommand.sum('$calories')
		})
		.end()
	const row = result.data && result.data[0]
	return {
		totalWorkouts: row ? Number(row.totalWorkouts) || 0 : 0,
		totalMinutes: row ? Number(row.totalMinutes) || 0 : 0,
		totalCalories: row ? Number(row.totalCalories) || 0 : 0
	}
}

async function createMessage(uid, payload) {
	await db.collection(COLLECTIONS.messages).add({
		user_id: uid,
		type: payload.type,
		title: payload.title,
		content: payload.content,
		read: false,
		period_key: payload.periodKey || '',
		created_at: new Date()
	})
}

async function getFavoriteCourses(uid) {
	const favoriteResult = await db.collection(COLLECTIONS.favorites)
		.where({ user_id: uid })
		.orderBy('created_at', 'desc')
		.limit(100)
		.get()
	const favoriteRows = favoriteResult.data || []
	if (!favoriteRows.length) return { count: 0, list: [] }

	const courseIds = favoriteRows.map(item => item.course_id)
	const courseResult = await db.collection(COLLECTIONS.courses)
		.where({ _id: command.in(courseIds) })
		.field({
			title: true,
			description: true,
			cover_images: true,
			duration: true,
			calories: true,
			teacher: true,
			category: true
		})
		.limit(100)
		.get()
	const courseMap = new Map((courseResult.data || []).map(item => [item._id, compactCourse(item)]))

	return {
		count: favoriteRows.length,
		list: favoriteRows.map(item => courseMap.get(item.course_id)).filter(Boolean)
	}
}

module.exports = {
	_before: async function () {
		// ensureUser 会把 checkToken 顺带签发的新 token 暂存在这里，
		// 由 _after 合并进返回值 —— 客户端 SDK 据此更新本地 token。
		this.response = {}
		this.uniId = uniIdCommon.createInstance({
			clientInfo: this.getClientInfo()
		})
		await ensureUser(this)
	},
	_after: function (error, result) {
		// 出错时必须 throw 出去，不能 return —— return 会把异常吞成 null，
		// 客户端拿到的是一次「成功但没数据」的调用，错误码和文案全丢。
		// 官方 uni-id-co 的 _after 也是这个写法。
		if (error) throw error
		return Object.assign(this.response || {}, result || {})
	},

	/**
	 * 首页指标和本周活跃
	 */
	async getHome() {
		const uid = this.uid
		const now = Date.now()
		const weekStart = startOfWeek(now)
		const previousWeekStart = weekStart - 7 * DAY_MS
		const todayStart = startOfDay(now)
		const yesterdayStart = todayStart - DAY_MS
		const tomorrowStart = todayStart + DAY_MS

		const records = await getCompletedRecords(uid, previousWeekStart, now + 1, 'asc')
		const checkins = await getAllCheckins(uid)
		const streak = checkinSummary(checkins, now)
		const unreadCount = await countUnread(uid)

		const sumBetween = (start, end) => records
			.filter(item => {
				const startedAt = toMillis(item.started_at)
				return startedAt >= start && startedAt < end
			})
			.reduce((total, item) => {
				total.minutes += Number(item.duration_minutes) || 0
				total.calories += Number(item.calories) || 0
				return total
			}, { minutes: 0, calories: 0 })

		const today = sumBetween(todayStart, tomorrowStart)
		const yesterday = sumBetween(yesterdayStart, todayStart)
		const week = sumBetween(weekStart, weekStart + 7 * DAY_MS)
		const previousWeek = sumBetween(previousWeekStart, weekStart)

		const weekMinutes = []
		const weekLabels = []
		for (let index = 0; index < 7; index += 1) {
			const day = weekStart + index * DAY_MS
			weekLabels.push(['一', '二', '三', '四', '五', '六', '日'][index])
			weekMinutes.push(sumBetween(day, day + DAY_MS).minutes)
			if (dateKey(day) === dateKey(now)) {
				weekLabels[index] = '今'
			}
		}

		const maxMinutes = Math.max(...weekMinutes, 0)
		const weekBars = weekMinutes.map(value => maxMinutes ? Math.max(8, Math.round((value / maxMinutes) * 92) + 8) : 8)
		const highlight = weekStart <= now && now < weekStart + 7 * DAY_MS
			? Math.floor((todayStart - weekStart) / DAY_MS)
			: -1

		// 进行中的训练会话（供首页悬浮恢复条）：取本人最新一条 in_progress
		const activeRes = await db.collection(COLLECTIONS.records)
			.where({ user_id: uid, status: "in_progress" })
			.orderBy("started_at", "desc")
			.limit(1)
			.get()
		const active = activeRes.data && activeRes.data[0]

		return {
			todayMinutes: today.minutes,
			todayCalories: today.calories,
			todayTrend: trendPercent(today.minutes, yesterday.minutes),
			calorieTrend: trendPercent(today.calories, yesterday.calories),
			continuousDays: streak.current,
			streakDots: Math.min(7, streak.current),
			weekMinutes: week.minutes,
			weekTrendText: previousWeek.minutes
				? `较上周 ${trendPercent(week.minutes, previousWeek.minutes)}`
				: (week.minutes ? '本周开始' : '暂无上周数据'),
			weekLabels,
			weekBars,
			weekHighlight: highlight,
			unreadCount,
			activeSession: active ? {
				recordId: active._id,
				courseId: active.course_id,
				courseTitle: active.course_title,
				startedAt: toMillis(active.started_at)
			} : null
		}
	},

	/**
	 * 训练记录页的月度统计、日历和最近训练
	 */
	async getRecords() {
		const uid = this.uid
		const now = Date.now()
		const today = localDate(now)
		const currentMonthStart = startOfMonth(now)
		const nextMonthStart = startOfMonth(now, 1)
		const previousMonthStart = startOfMonth(now, -1)
		const previousMonthDays = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 0)).getUTCDate()
		const previousMonthEndDay = Math.min(today.getUTCDate() + 1, previousMonthDays + 1)
		const previousMonthSamePoint = Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, previousMonthEndDay) - TIMEZONE_OFFSET

		const currentRecords = await getCompletedRecords(uid, currentMonthStart, nextMonthStart, 'asc')
		const previousRecords = await getCompletedRecords(uid, previousMonthStart, previousMonthSamePoint, 'asc')
		const weeklyRecords = await getCompletedRecords(uid, startOfWeek(now), startOfWeek(now) + 7 * DAY_MS, 'asc')
		const recentResult = await db.collection(COLLECTIONS.records)
			.where({ user_id: uid, status: 'completed' })
			.orderBy('started_at', 'desc')
			.limit(5)
			.get()
		const checkins = await getAllCheckins(uid)
		const streak = checkinSummary(checkins, now)
		const goal = await getWeeklyGoal(uid)

		const currentMinutes = currentRecords.reduce((total, item) => total + (Number(item.duration_minutes) || 0), 0)
		const currentCalories = currentRecords.reduce((total, item) => total + (Number(item.calories) || 0), 0)
		const difference = currentRecords.length - previousRecords.length
		const comparison = difference > 0
			? `比上月同期多 ${difference} 次`
			: difference < 0
				? `比上月同期少 ${Math.abs(difference)} 次`
				: '与上月同期持平'

		const monthGoal = goal.weeklyTarget * 4
		const monthGoalPercent = Math.min(100, Math.round((currentRecords.length / Math.max(1, monthGoal)) * 100))
		const currentMonthKey = `${today.getUTCFullYear()}-${pad(today.getUTCMonth() + 1)}`
		const doneDates = checkins
			.filter(item => String(item.date).startsWith(currentMonthKey))
			.map(item => Number(String(item.date).slice(-2)))
			.filter(Number.isInteger)

		return {
			year: today.getUTCFullYear(),
			month: today.getUTCMonth() + 1,
			today: today.getUTCDate(),
			daysInMonth: daysInMonth(now),
			leadingBlanks: (new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)).getUTCDay() + 6) % 7,
			checked: checkins.some(item => item.date === dateKey(now)),
			doneDates,
			monthCount: currentRecords.length,
			monthMinutes: currentMinutes,
			monthCalories: currentCalories,
			monthComparison: comparison,
			monthGoalPercent,
			monthGoal,
			weeklyGoal: goal.weeklyTarget,
			weeklyCompleted: weeklyRecords.length,
			longestStreak: streak.longest,
			recent: (recentResult.data || []).map(item => compactRecord(item, now))
		}
	},

	/**
	 * 个人中心汇总
	 */
	async getProfile() {
		const uid = this.uid
		const now = Date.now()
		const totals = await aggregateTotals(uid)
		const goal = await getWeeklyGoal(uid)
		const weeklyRecords = await getCompletedRecords(uid, startOfWeek(now), startOfWeek(now) + 7 * DAY_MS, 'asc')
		const checkins = await getAllCheckins(uid)
		const streak = checkinSummary(checkins, now)
		const favorites = await getFavoriteCourses(uid)
		const unreadCount = await countUnread(uid)
		const bodyResult = await db.collection(COLLECTIONS.bodyMetrics)
			.where({ user_id: uid })
			.orderBy('recorded_at', 'desc')
			.limit(1)
			.get()
		const latestBody = bodyResult.data && bodyResult.data[0] ? compactBodyMetric(bodyResult.data[0]) : null

		const experience = totals.totalMinutes * 2 + totals.totalWorkouts * 30 + checkins.length * 10
		const level = Math.floor(experience / LEVEL_STEP) + 1
		const levelExp = experience - (level - 1) * LEVEL_STEP
		const nextLevelExp = LEVEL_STEP - levelExp

		return {
			level,
			levelTitle: '活力达人',
			experience,
			levelExp,
			levelTarget: LEVEL_STEP,
			nextLevelExp,
			levelProgress: Math.round((levelExp / LEVEL_STEP) * 100),
			totalWorkouts: totals.totalWorkouts,
			totalMinutes: totals.totalMinutes,
			totalCalories: totals.totalCalories,
			continuousDays: streak.current,
			longestStreak: streak.longest,
			weeklyGoal: goal.weeklyTarget,
			completedWeeklyTrainings: weeklyRecords.length,
			favoritesCount: favorites.count,
			favoriteCourses: favorites.list,
			unreadCount,
			latestBody
		}
	},

	/**
	 * 云端收藏
	 */
	async toggleFavorite(courseId) {
		const uid = this.uid
		const course = await getCourse(courseId)
		const existing = await db.collection(COLLECTIONS.favorites)
			.where({ user_id: uid, course_id: course._id })
			.limit(1)
			.get()
		if (existing.data && existing.data.length) {
			await db.collection(COLLECTIONS.favorites)
				.where({ user_id: uid, course_id: course._id })
				.remove()
		} else {
			await db.collection(COLLECTIONS.favorites).add({
				user_id: uid,
				course_id: course._id,
				created_at: new Date()
			})
		}
		const favorites = await getFavoriteCourses(uid)
		return { favorite: !existing.data.length, favoritesCount: favorites.count }
	},

	async getCourseState(courseId) {
		const uid = this.uid
		const course = await getCourse(courseId)
		const favoriteResult = await db.collection(COLLECTIONS.favorites)
			.where({ user_id: uid, course_id: course._id })
			.limit(1)
			.get()
		const activeResult = await db.collection(COLLECTIONS.records)
			.where({ user_id: uid, course_id: course._id, status: 'in_progress' })
			.orderBy('started_at', 'desc')
			.limit(1)
			.get()
		const active = activeResult.data && activeResult.data[0]
		const activeLogs = active && Array.isArray(active.lesson_logs) ? active.lesson_logs : []
		return {
			favorite: !!(favoriteResult.data && favoriteResult.data.length),
			activeRecord: active ? {
				id: active._id,
				startedAt: toMillis(active.started_at),
				time: formatRecordTime(active.started_at),
				// 训练中被切走再回来，已看过的动作要显示出来，否则进度看起来全丢了
				lessonCalories: activeLogs.reduce((map, item) => {
					if (!item || item.index === undefined) return map
					map[String(item.index)] = Number(item.calories) || 0
					return map
				}, {})
			} : null
		}
	},

	/**
	 * 每周目标
	 */
	async saveWeeklyGoal(weeklyTarget) {
		const uid = this.uid
		const target = Number(weeklyTarget)
		if (!Number.isInteger(target) || target < 1 || target > 14) {
			fail('每周目标必须是 1 到 14 之间的整数', 'SPORT_GOAL_INVALID')
		}
		const existing = await db.collection(COLLECTIONS.goals).where({ user_id: uid }).limit(1).get()
		if (existing.data && existing.data.length) {
			await db.collection(COLLECTIONS.goals).doc(existing.data[0]._id).update({
				weekly_target: target,
				updated_at: new Date()
			})
		} else {
			await db.collection(COLLECTIONS.goals).add({
				user_id: uid,
				weekly_target: target,
				updated_at: new Date()
			})
		}
		return { weeklyTarget: target }
	},

	/**
	 * 每日打卡
	 */
	async setCheckin(checked) {
		const uid = this.uid
		const key = dateKey()
		if (checked) {
			const existing = await db.collection(COLLECTIONS.checkins)
				.where({ user_id: uid, date: key })
				.limit(1)
				.get()
			if (!existing.data || !existing.data.length) {
				await db.collection(COLLECTIONS.checkins).add({
					user_id: uid,
					date: key,
					created_at: new Date()
				})
			}
		} else {
			await db.collection(COLLECTIONS.checkins).where({ user_id: uid, date: key }).remove()
		}
		const checkins = await getAllCheckins(uid)
		const streak = checkinSummary(checkins, Date.now())
		return { checked: !!checked, date: key, continuousDays: streak.current }
	},

	/**
	 * 开始训练，重复点击同一课程会返回已有进行中记录
	 */
	async startTraining(courseId) {
		const uid = this.uid
		const course = await getCourse(courseId)
		const existing = await db.collection(COLLECTIONS.records)
			.where({ user_id: uid, course_id: course._id, status: 'in_progress' })
			.orderBy('started_at', 'desc')
			.limit(1)
			.get()
		if (existing.data && existing.data.length) {
			const record = existing.data[0]
			return {
				record: {
					id: record._id,
					startedAt: toMillis(record.started_at),
					time: formatRecordTime(record.started_at)
				}
			}
		}

		const now = new Date()
		const result = await db.collection(COLLECTIONS.records).add({
			user_id: uid,
			user_nickname: await nicknameOf(uid),
			course_id: course._id,
			course_title: course.title || '未命名课程',
			cover_url: courseCover(course),
			status: 'in_progress',
			started_at: now,
			train_date: new Date(startOfDay(now.getTime())),
			duration_minutes: 0,
			calories: 0,
			planned_duration: Number(course.duration) || 0,
			planned_calories: Number(course.calories) || 0,
			created_at: now
		})
		return {
			record: {
				id: result.id,
				startedAt: now.getTime(),
				time: formatRecordTime(now)
			}
		}
	},

	/**
	 * 看完一个动作视频后记一条，返回该动作消耗与累计消耗。
	 * 时长取课程里配置的动作时长（不接受客户端传值：那是能被改的），
	 * 同一动作重复计数只保留一条 —— 回看不应该多算卡路里。
	 */
	async logLesson(recordId, index) {
		const uid = this.uid
		if (!recordId) fail('缺少训练记录参数', 'SPORT_RECORD_REQUIRED')
		const position = Number(index)
		if (!Number.isInteger(position) || position < 0) fail('动作序号不正确', 'SPORT_LESSON_INVALID')

		const result = await db.collection(COLLECTIONS.records).doc(recordId).get()
		const record = result.data && result.data[0]
		if (!record || record.user_id !== uid) fail('未找到该训练记录', 'SPORT_RECORD_NOT_FOUND')
		if (record.status !== 'in_progress') fail('该训练已结束，不能再记录动作', 'SPORT_RECORD_COMPLETED')

		const course = await getCourse(record.course_id)
		const lessons = Array.isArray(course.lessons) ? course.lessons.filter(item => item && item.name) : []
		const lesson = lessons[position]
		if (!lesson) fail('未找到该动作', 'SPORT_LESSON_NOT_FOUND')

		const seconds = Math.max(0, Math.round(Number(lesson.duration) || 0))
		const calories = lessonCaloriesOf(seconds, record.planned_duration, record.planned_calories)
		const logs = (Array.isArray(record.lesson_logs) ? record.lesson_logs : [])
			.filter(item => Number(item.index) !== position)
			.concat([{ index: position, name: lesson.name, seconds, calories }])
			.sort((a, b) => Number(a.index) - Number(b.index))

		await db.collection(COLLECTIONS.records).doc(recordId).update({ lesson_logs: logs })
		const total = logs.reduce((sum, item) => sum + (Number(item.calories) || 0), 0)
		return { lesson: logs.find(item => Number(item.index) === position), lessonCount: logs.length, calories: total }
	},

	/**
	 * 结束训练：时长按真实时间，消耗按看过的动作累加（PDF 口径），并生成消息
	 */
	async finishTraining(recordId) {
		const uid = this.uid
		if (!recordId) fail('缺少训练记录参数', 'SPORT_RECORD_REQUIRED')
		const result = await db.collection(COLLECTIONS.records).doc(recordId).get()
		const record = result.data && result.data[0]
		if (!record || record.user_id !== uid) fail('未找到该训练记录', 'SPORT_RECORD_NOT_FOUND')

		if (record.status === 'completed') {
			return { record: compactRecord(record), completed: true }
		}

		const now = Date.now()
		const elapsedMinutes = trainMinutesOf(record.started_at, now)
		const plannedDuration = Math.max(1, Number(record.planned_duration) || 1)
		const plannedCalories = Math.max(0, Number(record.planned_calories) || 0)
		const lessonLogs = (Array.isArray(record.lesson_logs) ? record.lesson_logs : [])
			.filter(item => item && item.name)
		// 有动作明细（用户真的看完了动作并记账）按明细累加消耗；
		// 没有动作明细（挂机 / 一条动作都没看完）退回按训练时长比例估算，不刷明细卡路里。
		const calories = lessonLogs.length
			? lessonLogs.reduce((sum, item) => sum + (Number(item.calories) || 0), 0)
			: Math.max(1, Math.round(plannedCalories * elapsedMinutes / plannedDuration))

		await db.collection(COLLECTIONS.records).doc(recordId).update({
			status: 'completed',
			finished_at: new Date(now),
			duration_minutes: elapsedMinutes,
			calories
		})

		const updated = {
			...record,
			status: 'completed',
			finished_at: new Date(now),
			duration_minutes: elapsedMinutes,
			calories
		}

		await createMessage(uid, {
			type: 'workout',
			title: `训练完成：${record.course_title || '训练课程'}`,
			content: `本次训练 ${elapsedMinutes} 分钟，消耗约 ${calories} 千卡。`
		})

		const goal = await getWeeklyGoal(uid)
		const weekStart = startOfWeek(now)
		const weeklyRecords = await getCompletedRecords(uid, weekStart, now + 1, 'asc')
		// 用 >= 而不是 ===：超过目标（练 6 次、目标 5 次）是最常见的情况，
		// 严格相等会让「本周已达成」这条通知永远发不出去。
		// 去重靠下面的 period_key 检查，这里放行不会重复推送。
		if (weeklyRecords.length >= goal.weeklyTarget) {
			const periodKey = dateKey(weekStart)
			const existingGoalMessage = await db.collection(COLLECTIONS.messages)
				.where({ user_id: uid, type: 'goal', period_key: periodKey })
				.limit(1)
				.get()
			if (!existingGoalMessage.data || !existingGoalMessage.data.length) {
				await createMessage(uid, {
					type: 'goal',
					title: '本周目标已达成',
					content: `本周已完成 ${weeklyRecords.length} 次训练，达到每周 ${goal.weeklyTarget} 次的目标。`,
					periodKey
				})
			}
		}

		return { record: compactRecord(updated, now), completed: true }
	},

	/**
	 * 身体数据
	 */
	async saveBodyMetric(payload = {}) {
		const uid = this.uid
		const numberOrNull = (value, min, max, label) => {
			if (value === '' || value === null || value === undefined) return null
			const parsed = Number(value)
			if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
				fail(`${label}应在 ${min} 到 ${max} 之间`, 'SPORT_BODY_INVALID')
			}
			return Math.round(parsed * 10) / 10
		}
		const weight = numberOrNull(payload.weight, 20, 300, '体重')
		if (weight === null) fail('请填写体重', 'SPORT_BODY_REQUIRED')
		const bodyFat = numberOrNull(payload.bodyFat, 1, 70, '体脂率')
		const waist = numberOrNull(payload.waist, 30, 200, '腰围')
		const now = new Date()

		const data = {
			user_id: uid,
			weight,
			recorded_at: now,
			created_at: now
		}
		if (bodyFat !== null) data.body_fat = bodyFat
		if (waist !== null) data.waist = waist
		const result = await db.collection(COLLECTIONS.bodyMetrics).add(data)
		return {
			id: result.id,
			metric: {
				id: result.id,
				weight,
				bodyFat,
				waist,
				recordedAt: now.getTime(),
				date: formatBodyDate(now)
			}
		}
	},

	async getBodyMetrics(limit = 10) {
		const uid = this.uid
		const safeLimit = Math.min(30, Math.max(1, Number(limit) || 10))
		const result = await db.collection(COLLECTIONS.bodyMetrics)
			.where({ user_id: uid })
			.orderBy('recorded_at', 'desc')
			.limit(safeLimit)
			.get()
		return { list: (result.data || []).map(compactBodyMetric) }
	},

	/**
	 * 消息中心
	 */
	async getMessages(limit = 30) {
		const uid = this.uid
		const safeLimit = Math.min(50, Math.max(1, Number(limit) || 30))
		const result = await db.collection(COLLECTIONS.messages)
			.where({ user_id: uid })
			.orderBy('created_at', 'desc')
			.limit(safeLimit)
			.get()
		const unreadCount = await countUnread(uid)
		return {
			list: (result.data || []).map(compactMessage),
			unreadCount
		}
	},

	async markMessageRead(messageId) {
		const uid = this.uid
		if (!messageId) fail('缺少消息参数', 'SPORT_MESSAGE_REQUIRED')
		const result = await db.collection(COLLECTIONS.messages).doc(messageId).get()
		const message = result.data && result.data[0]
		if (!message || message.user_id !== uid) fail('未找到该消息', 'SPORT_MESSAGE_NOT_FOUND')
		await db.collection(COLLECTIONS.messages).doc(messageId).update({ read: true })
		const unreadCount = await countUnread(uid)
		return { unreadCount }
	},

	async readLatestMessage() {
		const uid = this.uid
		const result = await db.collection(COLLECTIONS.messages)
			.where({ user_id: uid, read: false })
			.orderBy('created_at', 'desc')
			.limit(1)
			.get()
		const message = result.data && result.data[0]
		if (!message) {
			return { message: null, unreadCount: 0 }
		}
		await db.collection(COLLECTIONS.messages).doc(message._id).update({ read: true })
		const unreadCount = await countUnread(uid)
		return { message: compactMessage(message), unreadCount }
	},

	async markAllMessagesRead() {
		const uid = this.uid
		await db.collection(COLLECTIONS.messages)
			.where({ user_id: uid, read: false })
			.update({ read: true })
		return { unreadCount: 0 }
	}
}

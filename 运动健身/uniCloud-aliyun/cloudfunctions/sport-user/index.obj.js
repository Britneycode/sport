// 跃动业务云对象：收藏、周目标、打卡、训练记录、身体数据和消息中心
const db = uniCloud.database()
const command = db.command
const aggregateCommand = command.aggregate
const uniIdCommon = require('uni-id-common')

const COLLECTIONS = {
	courses: 'sport-course',
	favorites: 'sport-favorites',
	goals: 'sport-training-goals',
	plans: 'sport-training-plans',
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
const WEEK_LABELS = ['一', '二', '三', '四', '五', '六', '日']

// 计划列表按 limit(50) 取，超过上限的计划会从列表里消失、用户再也管不到。
// 用创建上限把这个口子堵在源头（上限要小于列表 limit）。
const MAX_PLANS = 20

const PLAN_GOAL_TYPES = {
	weekly_count: { label: '每周训练次数', unit: '次', min: 1, max: 14, badge: '周频达人' },
	weekly_minutes: { label: '每周训练时长', unit: '分钟', min: 10, max: 3000, badge: '耐力先锋' },
	weekly_calories: { label: '每周消耗千卡', unit: '千卡', min: 50, max: 50000, badge: '燃脂王者' },
	streak_days: { label: '连续打卡天数', unit: '天', min: 1, max: 365, badge: '自律标兵' }
}

function computeBmi(heightCm, weightKg) {
	const h = Number(heightCm)
	const w = Number(weightKg)
	if (!Number.isFinite(h) || h < 80 || h > 250 || !Number.isFinite(w) || w < 20 || w > 300) {
		return { bmi: null, bmiLabel: '' }
	}
	const meters = h / 100
	const bmi = Math.round((w / (meters * meters)) * 10) / 10
	let bmiLabel = '正常'
	if (bmi < 18.5) bmiLabel = '偏瘦'
	else if (bmi >= 28) bmiLabel = '肥胖'
	else if (bmi >= 24) bmiLabel = '偏重'
	return { bmi, bmiLabel }
}

function fail(message, errCode = 'SPORT_ERROR') {
	throw { errCode, errMsg: message }
}

// 单次训练的合理上限：课程最长 600 分钟（schema 的 maximum），
// 超过这个数基本是「开了没关」而不是真练了这么久。
const MAX_TRAIN_MINUTES = 600

// 由开始时间算实际训练分钟：至少 1 分钟，最多 MAX_TRAIN_MINUTES。
function trainMinutesOf(startedAt, now = Date.now()) {
	const raw = Math.ceil((now - toMillis(startedAt)) / 60000)
	return Math.min(MAX_TRAIN_MINUTES, Math.max(1, raw || 0))
}

// 单个动作的消耗：动作时长 / 课程总时长 * 课程总消耗。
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

// 训练记录存一份昵称快照，空昵称兜底「微信用户」，与个人中心 display-name.js 保持一致。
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
	if (!first) return ''
	if (typeof first === 'string') return first
	return first.url || first.fileID || ''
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

function compactBodyMetric(item, fallbackHeight = null) {
	const height = item.height === null || item.height === undefined
		? (fallbackHeight === null || fallbackHeight === undefined ? null : Number(fallbackHeight))
		: Number(item.height)
	const weight = Number(item.weight)
	const { bmi, bmiLabel } = computeBmi(height, weight)
	return {
		id: item._id,
		height,
		weight,
		bmi,
		bmiLabel,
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


function validatePlanPayload(payload = {}) {
	const title = String(payload.title || '').trim()
	if (!title) fail('请填写训练计划名称', 'SPORT_PLAN_TITLE_REQUIRED')
	if (title.length > 60) fail('训练计划名称不能超过 60 字', 'SPORT_PLAN_TITLE_TOO_LONG')

	const goalType = String(payload.goalType || payload.goal_type || '').trim()
	const meta = PLAN_GOAL_TYPES[goalType]
	if (!meta) fail('不支持的训练目标类型', 'SPORT_PLAN_TYPE_INVALID')

	const targetValue = Number(payload.targetValue ?? payload.target_value)
	if (!Number.isInteger(targetValue) || targetValue < meta.min || targetValue > meta.max) {
		fail(`${meta.label}目标应为 ${meta.min} 到 ${meta.max} 之间的整数`, 'SPORT_PLAN_TARGET_INVALID')
	}

	const rawStatus = String(payload.status || 'active').trim()
	const status = rawStatus === 'paused' ? 'paused' : 'active'
	const note = String(payload.note || '').trim().slice(0, 200)
	return { title, goalType, targetValue, status, note }
}

function evaluatePlanProgress(plan, metrics) {
	const goalType = plan.goal_type || 'weekly_count'
	const meta = PLAN_GOAL_TYPES[goalType] || PLAN_GOAL_TYPES.weekly_count
	const targetValue = Math.max(1, Number(plan.target_value) || 1)
	let currentValue = 0
	let periodKey = metrics.weekKey
	if (goalType === 'weekly_count') {
		currentValue = Number(metrics.weeklyCount) || 0
	} else if (goalType === 'weekly_minutes') {
		currentValue = Number(metrics.weeklyMinutes) || 0
	} else if (goalType === 'weekly_calories') {
		currentValue = Number(metrics.weeklyCalories) || 0
	} else if (goalType === 'streak_days') {
		currentValue = Number(metrics.continuousDays) || 0
		periodKey = `streak-${targetValue}`
	}
	const achieved = currentValue >= targetValue
	const remaining = Math.max(0, targetValue - currentValue)
	const progressPercent = Math.min(100, Math.round((currentValue / targetValue) * 100))
	return {
		id: plan._id,
		title: plan.title || meta.label,
		goalType,
		typeLabel: meta.label,
		unit: meta.unit,
		badgeTitle: meta.badge,
		targetValue,
		currentValue,
		remaining,
		progressPercent,
		status: plan.status === 'paused' ? 'paused' : 'active',
		note: plan.note || '',
		achieved,
		periodKey,
		achievedAt: plan.achieved_at ? toMillis(plan.achieved_at) : 0,
		achievedDate: plan.achieved_at ? formatBodyDate(plan.achieved_at) : '',
		createdAt: toMillis(plan.created_at),
		updatedAt: toMillis(plan.updated_at)
	}
}

// 把 sport-training-goals.weekly_target 对齐到「最早创建的那个活跃 weekly_count 计划」。
// 不再由本次保存的计划直接覆盖：多个周计划并存时，最后保存的那个会盖掉别的，
// 暂停/删除后也不会回落，首页的「本周计划」就会和计划页对不上。
// 取最早的（而不是最新的）：新增第二个周计划不该悄悄顶掉首页一直显示的那个口径。
async function resyncWeeklyGoal(uid) {
	const result = await db.collection(COLLECTIONS.plans)
		.where({ user_id: uid, status: 'active', goal_type: 'weekly_count' })
		.orderBy('created_at', 'asc')
		.limit(1)
		.get()
	const latest = result.data && result.data[0]
	const rawTarget = latest ? Number(latest.target_value) : DEFAULT_WEEKLY_GOAL
	// 没有活跃周计划（删除/暂停）时回落到默认值，不能让首页一直显示旧目标
	const targetValue = Number.isInteger(rawTarget) && rawTarget >= 1 && rawTarget <= 14
		? rawTarget
		: DEFAULT_WEEKLY_GOAL
	const existing = await db.collection(COLLECTIONS.goals).where({ user_id: uid }).limit(1).get()
	if (existing.data && existing.data.length) {
		await db.collection(COLLECTIONS.goals).doc(existing.data[0]._id).update({
			weekly_target: targetValue,
			updated_at: new Date()
		})
	} else {
		await db.collection(COLLECTIONS.goals).add({
			user_id: uid,
			weekly_target: targetValue,
			updated_at: new Date()
		})
	}
}

async function evaluateAndPersistPlanAchievements(uid, now = Date.now(), context = {}) {
	const weekStart = startOfWeek(now)
	const weekKey = dateKey(weekStart)
	const plansRes = await db.collection(COLLECTIONS.plans)
		.where({ user_id: uid })
		.orderBy('created_at', 'desc')
		.limit(50)
		.get()
	const rawPlans = plansRes.data || []

	const weeklyRecords = context.weeklyRecords || await getCompletedRecords(uid, weekStart, weekStart + 7 * DAY_MS, 'asc')
	const checkins = context.checkins || await getAllCheckins(uid)
	const streak = context.streak || checkinSummary(checkins, now)

	const metrics = {
		weekKey,
		weeklyCount: weeklyRecords.length,
		weeklyMinutes: weeklyRecords.reduce((sum, item) => sum + (Number(item.duration_minutes) || 0), 0),
		weeklyCalories: weeklyRecords.reduce((sum, item) => sum + (Number(item.calories) || 0), 0),
		continuousDays: streak.current
	}

	const list = []
	const newlyAchieved = []
	for (const plan of rawPlans) {
		const item = evaluatePlanProgress(plan, metrics)
		if (item.status === 'active' && item.achieved && plan.achieved_period_key !== item.periodKey) {
			const achievedDateObj = new Date(now)
			await db.collection(COLLECTIONS.plans).doc(plan._id).update({
				achieved_at: achievedDateObj,
				achieved_period_key: item.periodKey,
				updated_at: achievedDateObj
			})
			item.achievedAt = now
			item.achievedDate = formatBodyDate(now)

			const msgPeriodKey = `plan:${plan._id}:${item.periodKey}`
			const existingMsg = await db.collection(COLLECTIONS.messages)
				.where({ user_id: uid, type: 'goal', period_key: msgPeriodKey })
				.limit(1)
				.get()
			if (!existingMsg.data || !existingMsg.data.length) {
				await createMessage(uid, {
					type: 'goal',
					title: `目标成就达成：${item.badgeTitle}`,
					content: `训练计划「${item.title}」已达成（${item.currentValue}/${item.targetValue} ${item.unit}），获得「${item.badgeTitle}」成就徽章！`,
					periodKey: msgPeriodKey
				})
			}
			newlyAchieved.push({
				id: item.id,
				title: item.title,
				badgeTitle: item.badgeTitle,
				typeLabel: item.typeLabel,
				currentValue: item.currentValue,
				targetValue: item.targetValue,
				unit: item.unit
			})
		}
		list.push(item)
	}

	const activePlans = list.filter(item => item.status === 'active')
	// 成就墙按「曾经达成」算：achieved_at 一旦写入就永久保留。
	// 拿「当期是否达标」当判据，会让周频/时长类成就在跨周期后整墙清零，
	// 而消息中心里的达成通知还在，两处对不上。
	const achievedPlans = list
		.filter(item => item.achievedAt)
		.sort((a, b) => b.achievedAt - a.achievedAt)
	const periodAchievedCount = activePlans.filter(item => item.achieved).length
	const achievementRate = activePlans.length
		? Math.round((periodAchievedCount / activePlans.length) * 100)
		: 0
	const primaryPlan = activePlans[0] || list[0] || null
	const achievements = achievedPlans.map(item => ({
		id: item.id,
		title: item.title,
		badgeTitle: item.badgeTitle,
		typeLabel: item.typeLabel,
		achievedDate: item.achievedDate || formatBodyDate(now)
	}))

	return {
		list,
		newlyAchieved,
		achievements,
		summary: {
			totalCount: list.length,
			activeCount: activePlans.length,
			achievedCount: achievedPlans.length,
			periodAchievedCount,
			achievementRate,
			primaryPlan
		}
	}
}

const EMPTY_PLAN_EVAL = () => ({
	list: [],
	newlyAchieved: [],
	achievements: [],
	summary: { totalCount: 0, activeCount: 0, achievedCount: 0, periodAchievedCount: 0, achievementRate: 0, primaryPlan: null }
})

// 读接口（getHome / getRecords / getProfile）里的成就判定只是附带能力：
// 计划表还没部署、或任意一次写失败时降级成空 summary，
// 不能让首页和个人中心跟着整条抛穿。
async function safeEvaluatePlans(uid, now, context = {}) {
	try {
		return await evaluateAndPersistPlanAchievements(uid, now, context)
	} catch (e) {
		console.warn('[sport-user] plan evaluation failed:', e && (e.errCode || e.message))
		return EMPTY_PLAN_EVAL()
	}
}

module.exports = {
	_before: async function () {
		this.response = {}
		this.uniId = uniIdCommon.createInstance({
			clientInfo: this.getClientInfo()
		})
		await ensureUser(this)
	},
	_after: function (error, result) {
		if (error) throw error
		return Object.assign(this.response || {}, result || {})
	},

	/**
	 * 首页指标、本周计划、本周活跃和进行中训练会话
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
		const goal = await getWeeklyGoal(uid)

		const sumBetween = (start, end) => records
			.filter(item => {
				const startedAt = toMillis(item.started_at)
				return startedAt >= start && startedAt < end
			})
			.reduce((total, item) => {
				total.minutes += Number(item.duration_minutes) || 0
				total.calories += Number(item.calories) || 0
				total.count += 1
				return total
			}, { minutes: 0, calories: 0, count: 0 })

		const today = sumBetween(todayStart, tomorrowStart)
		const yesterday = sumBetween(yesterdayStart, todayStart)
		const week = sumBetween(weekStart, weekStart + 7 * DAY_MS)
		const previousWeek = sumBetween(previousWeekStart, weekStart)

		const weekDailyMinutes = []
		const weekLabels = [...WEEK_LABELS]
		for (let index = 0; index < 7; index += 1) {
			const day = weekStart + index * DAY_MS
			weekDailyMinutes.push(sumBetween(day, day + DAY_MS).minutes)
		}

		const maxMinutes = Math.max(...weekDailyMinutes, 0)
		const weekBars = weekDailyMinutes.map(value => maxMinutes ? Math.max(8, Math.round((value / maxMinutes) * 92) + 8) : 8)
		const todayIndex = weekStart <= now && now < weekStart + 7 * DAY_MS
			? Math.floor((todayStart - weekStart) / DAY_MS)
			: -1
		// 本周有训练时高亮峰值日（与任务说明书周六蓝色高亮柱一致），否则高亮今日
		const highlight = maxMinutes > 0 ? weekDailyMinutes.indexOf(maxMinutes) : todayIndex

		// 进行中的训练会话（供首页悬浮恢复条）：取本人最新一条 in_progress
		const activeRes = await db.collection(COLLECTIONS.records)
			.where({ user_id: uid, status: 'in_progress' })
			.orderBy('started_at', 'desc')
			.limit(1)
			.get()
		const active = activeRes.data && activeRes.data[0]

		// 先做成就判定再数未读：达成会写入消息，早数会少 1 条
		const planEval = await safeEvaluatePlans(uid, now, {
			weeklyRecords: records.filter(item => {
				const startedAt = toMillis(item.started_at)
				return startedAt >= weekStart && startedAt < weekStart + 7 * DAY_MS
			}),
			checkins,
			streak
		})
		const unreadCount = await countUnread(uid)

		return {
			todayMinutes: today.minutes,
			todayCalories: today.calories,
			todayTrend: trendPercent(today.minutes, yesterday.minutes),
			calorieTrend: trendPercent(today.calories, yesterday.calories),
			continuousDays: streak.current,
			streakDots: Math.min(7, streak.current),
			weeklyGoal: goal.weeklyTarget,
			weeklyCompleted: week.count,
			weekMinutes: week.minutes,
			weekTrendText: previousWeek.minutes
				? `较上周 ${trendPercent(week.minutes, previousWeek.minutes)}`
				: (week.minutes ? '本周开始' : '暂无上周数据'),
			weekLabels,
			weekBars,
			weekDailyMinutes,
			weekHighlight: highlight,
			unreadCount,
			planSummary: planEval.summary,
			activeSession: active ? {
				recordId: active._id,
				courseId: active.course_id,
				courseTitle: active.course_title,
				startedAt: toMillis(active.started_at)
			} : null
		}
	},

	/**
	 * 训练记录页的月度统计、日历和最近训练（支持按 limit 展开全部）
	 */
	async getRecords(limit = 5) {
		const uid = this.uid
		const now = Date.now()
		const safeLimit = Math.min(50, Math.max(1, Number(limit) || 5))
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
			.limit(safeLimit)
			.get()
		const totalResult = await db.collection(COLLECTIONS.records)
			.where({ user_id: uid, status: 'completed' })
			.count()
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

		const planEval = await safeEvaluatePlans(uid, now, { weeklyRecords, checkins, streak })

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
			planSummary: planEval.summary,
			continuousDays: streak.current,
			longestStreak: streak.longest,
			recentTotal: totalResult.total || 0,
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
		const bodyResult = await db.collection(COLLECTIONS.bodyMetrics)
			.where({ user_id: uid })
			.orderBy('recorded_at', 'desc')
			.limit(10)
			.get()
		const bodyRows = bodyResult.data || []
		const latestHeightRow = bodyRows.find(row => row.height !== null && row.height !== undefined)
		const fallbackHeight = latestHeightRow ? Number(latestHeightRow.height) : null
		const latestBody = bodyRows[0] ? compactBodyMetric(bodyRows[0], fallbackHeight) : null
		const planEval = await safeEvaluatePlans(uid, now, { weeklyRecords, checkins, streak })
		const unreadCount = await countUnread(uid)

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
			latestBody,
			planSummary: planEval.summary,
			achievements: planEval.achievements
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
	 * 训练计划列表与目标成就判定
	 */
	async getTrainingPlans() {
		const uid = this.uid
		const now = Date.now()
		const goal = await getWeeklyGoal(uid)
		const planEval = await evaluateAndPersistPlanAchievements(uid, now)
		return {
			list: planEval.list,
			summary: planEval.summary,
			achievements: planEval.achievements,
			newlyAchieved: planEval.newlyAchieved,
			weeklyGoal: goal.weeklyTarget
		}
	},

	/**
	 * 新增训练计划
	 */
	async createTrainingPlan(payload = {}) {
		const uid = this.uid
		const parsed = validatePlanPayload(payload)
		const total = await db.collection(COLLECTIONS.plans).where({ user_id: uid }).count()
		if ((total.total || 0) >= MAX_PLANS) {
			fail(`最多只能有 ${MAX_PLANS} 个训练计划，请先删除不再使用的计划`, 'SPORT_PLAN_LIMIT')
		}
		const now = new Date()
		const result = await db.collection(COLLECTIONS.plans).add({
			user_id: uid,
			title: parsed.title,
			goal_type: parsed.goalType,
			target_value: parsed.targetValue,
			status: parsed.status,
			note: parsed.note,
			achieved_period_key: '',
			created_at: now,
			updated_at: now
		})
		await resyncWeeklyGoal(uid)
		const planEval = await evaluateAndPersistPlanAchievements(uid, now.getTime())
		return {
			id: result.id,
			plan: planEval.list.find(item => item.id === result.id) || null,
			summary: planEval.summary,
			achievements: planEval.achievements,
			newlyAchieved: planEval.newlyAchieved
		}
	},

	/**
	 * 编辑训练计划
	 */
	async updateTrainingPlan(planId, payload = {}) {
		const uid = this.uid
		if (!planId) fail('缺少训练计划参数', 'SPORT_PLAN_REQUIRED')
		const existingRes = await db.collection(COLLECTIONS.plans).doc(planId).get()
		const existing = existingRes.data && existingRes.data[0]
		if (!existing || existing.user_id !== uid) fail('未找到该训练计划', 'SPORT_PLAN_NOT_FOUND')

		const parsed = validatePlanPayload({
			title: payload.title !== undefined ? payload.title : existing.title,
			goalType: payload.goalType !== undefined ? payload.goalType : (payload.goal_type !== undefined ? payload.goal_type : existing.goal_type),
			targetValue: payload.targetValue !== undefined ? payload.targetValue : (payload.target_value !== undefined ? payload.target_value : existing.target_value),
			status: payload.status !== undefined ? payload.status : existing.status,
			note: payload.note !== undefined ? payload.note : existing.note
		})
		const targetChanged = parsed.goalType !== existing.goal_type || parsed.targetValue !== Number(existing.target_value)
		const now = new Date()
		const updateData = {
			title: parsed.title,
			goal_type: parsed.goalType,
			target_value: parsed.targetValue,
			status: parsed.status,
			note: parsed.note,
			updated_at: now
		}
		if (targetChanged) {
			updateData.achieved_period_key = ''
		}
		await db.collection(COLLECTIONS.plans).doc(planId).update(updateData)
		await resyncWeeklyGoal(uid)
		const planEval = await evaluateAndPersistPlanAchievements(uid, now.getTime())
		return {
			plan: planEval.list.find(item => item.id === planId) || null,
			summary: planEval.summary,
			achievements: planEval.achievements,
			newlyAchieved: planEval.newlyAchieved
		}
	},

	/**
	 * 删除训练计划
	 */
	async deleteTrainingPlan(planId) {
		const uid = this.uid
		if (!planId) fail('缺少训练计划参数', 'SPORT_PLAN_REQUIRED')
		const existingRes = await db.collection(COLLECTIONS.plans).doc(planId).get()
		const existing = existingRes.data && existingRes.data[0]
		if (!existing || existing.user_id !== uid) fail('未找到该训练计划', 'SPORT_PLAN_NOT_FOUND')
		await db.collection(COLLECTIONS.plans).doc(planId).remove()
		await resyncWeeklyGoal(uid)
		const planEval = await evaluateAndPersistPlanAchievements(uid, Date.now())
		return {
			deleted: true,
			id: planId,
			summary: planEval.summary,
			achievements: planEval.achievements
		}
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
		const now = Date.now()
		const checkins = await getAllCheckins(uid)
		const streak = checkinSummary(checkins, now)
		const planEval = checked
			? await evaluateAndPersistPlanAchievements(uid, now, { checkins, streak })
			: { newlyAchieved: [] }
		return { checked: !!checked, date: key, continuousDays: streak.current, newlyAchieved: planEval.newlyAchieved }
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
	 * 看完一个动作视频后记一条，返回该动作消耗与累计消耗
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
	 * 结束训练：时长按真实时间（上限 600 分钟），消耗按动作明细汇总，并生成消息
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
		// 没有动作明细退回按训练时长比例估算。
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

		const planEval = await evaluateAndPersistPlanAchievements(uid, now, { weeklyRecords })
		return { record: compactRecord(updated, now), completed: true, newlyAchieved: planEval.newlyAchieved }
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
		const height = numberOrNull(payload.height, 80, 250, '身高')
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
		if (height !== null) data.height = height
		if (bodyFat !== null) data.body_fat = bodyFat
		if (waist !== null) data.waist = waist
		// 相同数值不重复记一条：面板会把最近一次体重预填进去，
		// 只想补身高时连点两次保存，历史里不该多出一模一样的行。
		const latestRes = await db.collection(COLLECTIONS.bodyMetrics)
			.where({ user_id: uid })
			.orderBy('recorded_at', 'desc')
			.limit(1)
			.get()
		const latest = latestRes.data && latestRes.data[0]
		const sameAsLatest = latest
			&& Number(latest.weight) === weight
			&& (latest.height === null || latest.height === undefined ? null : Number(latest.height)) === height
			&& (latest.body_fat === null || latest.body_fat === undefined ? null : Number(latest.body_fat)) === bodyFat
			&& (latest.waist === null || latest.waist === undefined ? null : Number(latest.waist)) === waist
		const result = sameAsLatest
			? { id: latest._id }
			: await db.collection(COLLECTIONS.bodyMetrics).add(data)
		const { bmi, bmiLabel } = computeBmi(height, weight)
		return {
			id: result.id,
			metric: {
				id: result.id,
				height,
				weight,
				bmi,
				bmiLabel,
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

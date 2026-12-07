const uniIdCommon = require('uni-id-common')
const db = uniCloud.database()
const cmd = db.command

const AI_BASE_URL = process.env.AI_BASE_URL || 'https://api.deepseek.com/v1/chat/completions'
const AI_API_KEY = process.env.AI_API_KEY || ''
const AI_MODEL = process.env.AI_MODEL || 'deepseek-chat'
const DAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

function fail(errMsg, errCode = 'SPORT_AI_ERROR') {
  throw { errCode, errMsg }
}

// 按北京时间（UTC+8）计算当周周一日期，作为缓存主键
function weekKeyOf(now = Date.now()) {
  const bj = new Date(now + 8 * 3600 * 1000)
  const day = bj.getUTCDay() || 7
  bj.setUTCDate(bj.getUTCDate() - day + 1)
  return bj.toISOString().slice(0, 10)
}

async function callLLM(systemPrompt, userPrompt, expectJson = false) {
  if (!AI_API_KEY) return null
  const res = await uniCloud.httpclient.request(AI_BASE_URL, {
    method: 'POST',
    timeout: 12000,
    contentType: 'json',
    dataType: 'json',
    headers: {
      Authorization: `Bearer ${AI_API_KEY}`
    },
    data: {
      model: AI_MODEL,
      temperature: 0.5,
      ...(expectJson ? { response_format: { type: 'json_object' } } : {}),
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]
    }
  })
  return res?.data?.choices?.[0]?.message?.content?.trim() || null
}

// 大模型未配置密钥或超时时的确定性兜底课表，确保 100% 可用
function fallbackPlan(courses, weeklyTarget) {
  const target = Math.min(6, Math.max(1, Number(weeklyTarget) || 3))
  const plan = DAYS.map((day, idx) => {
    const active = idx < target && courses.length > 0
    const c = active ? courses[idx % courses.length] : null
    return active
      ? {
          day,
          rest: false,
          course_id: c._id,
          course_title: c.title,
          reason: `匹配每周 ${target} 次目标，循序渐进`
        }
      : {
          day,
          rest: true,
          course_id: '',
          course_title: '主动恢复日',
          reason: '拉伸放松，让肌肉充分恢复'
        }
  })
  return {
    summary: `已为你按每周 ${target} 次训练目标编排本周课表。`,
    plan
  }
}

module.exports = {
  async _before() {
    this.response = {}
    const uniId = uniIdCommon.createInstance({
      clientInfo: this.getClientInfo()
    })
    const token = this.getUniIdToken()
    if (!token) fail('请先登录后使用 AI 教练', 'SPORT_LOGIN_REQUIRED')
    const check = await uniId.checkToken(token)
    if (check.errCode) fail('登录已过期，请重新登录', 'SPORT_LOGIN_EXPIRED')
    this.uid = check.uid
    if (check.token) {
      this.response.newToken = {
        token: check.token,
        tokenExpired: check.tokenExpired
      }
    }
  },

  _after(error, result) {
    if (error) throw error
    return Object.assign(this.response || {}, result || {})
  },

  /**
   * 获取或生成本周 AI 训练计划（force=true 时强制重新编排）
   */
  async getWeeklyPlan(force = false) {
    const uid = this.uid
    const weekKey = weekKeyOf()

    if (!force) {
      const cached = await db
        .collection('sport-ai-plans')
        .where({ user_id: uid, week_key: weekKey })
        .limit(1)
        .get()
      if (cached.data && cached.data[0]) {
        return { cached: true, ...cached.data[0] }
      }
    }

    const [courseRes, goalRes, bodyRes, recordRes] = await Promise.all([
      db
        .collection('sport-course')
        .where({ status: cmd.nin(['草稿', '已下架']) })
        .field({ _id: true, title: true, category: true, difficulty: true, duration: true, calories: true })
        .limit(50)
        .get(),
      db.collection('sport-training-goals').where({ user_id: uid }).limit(1).get(),
      db
        .collection('sport-body-metrics')
        .where({ user_id: uid })
        .orderBy('recorded_at', 'desc')
        .limit(1)
        .get(),
      db
        .collection('sport-training-records')
        .where({ user_id: uid, status: 'completed' })
        .orderBy('started_at', 'desc')
        .limit(10)
        .get()
    ])

    const courses = courseRes.data || []
    const weeklyTarget = (goalRes.data && goalRes.data[0] && goalRes.data[0].weekly_target) || 3
    const body = (bodyRes.data && bodyRes.data[0]) || null
    const recentTitles = (recordRes.data || [])
      .map((r) => r.course_title)
      .filter(Boolean)
      .slice(0, 5)

    let generated = null
    let fromAI = false
    try {
      const sys =
        '你是专业健身教练。只能从给定 courses 列表中挑选真实存在的 course_id 编排7天计划，严格输出 JSON：{"summary":"50字内本周策略","plan":[{"day":"周一","rest":false,"course_id":"xxx","course_title":"xxx","reason":"20字内理由"}]}，plan 必须包含周一到周日共7条。'
      // 只给模型编排必需的字段，50 门课全字段塞进去既费 token 又稀释重点
      const llmCourses = courses.map((c) => ({
        _id: c._id,
        title: c.title,
        category: c.category,
        duration: c.duration,
        difficulty: c.difficulty
      }))
      const user = JSON.stringify({ weeklyTarget, body, recentTitles, courses: llmCourses })
      const raw = await callLLM(sys, user, true)
      if (raw) {
        const parsed = JSON.parse(raw)
        const courseMap = new Map(courses.map((c) => [c._id, c]))
        if (Array.isArray(parsed.plan) && parsed.plan.length === 7) {
          parsed.plan = parsed.plan.map((item, idx) => {
            const hit = item && !item.rest ? courseMap.get(item.course_id) : null
            if (!hit) {
              return {
                day: DAYS[idx],
                rest: true,
                course_id: '',
                course_title: '主动恢复日',
                reason: (item && item.reason) || '拉伸放松，促进恢复'
              }
            }
            return {
              day: DAYS[idx],
              rest: false,
              course_id: hit._id,
              course_title: hit.title,
              reason: (item && item.reason) || '契合本周目标'
            }
          })
          generated = {
            summary: String(parsed.summary || '已为你定制本周训练计划。').slice(0, 80),
            plan: parsed.plan
          }
          fromAI = true
        }
      }
    } catch (e) {
      console.error('[sport-ai] getWeeklyPlan fallback:', e.message)
    }

    const finalData = generated || fallbackPlan(courses, weeklyTarget)
    const doc = {
      user_id: uid,
      week_key: weekKey,
      summary: finalData.summary,
      plan: finalData.plan,
      created_at: new Date()
    }

    const exist = await db
      .collection('sport-ai-plans')
      .where({ user_id: uid, week_key: weekKey })
      .limit(1)
      .get()
    if (exist.data && exist.data[0]) {
      await db.collection('sport-ai-plans').doc(exist.data[0]._id).update(doc)
    } else {
      await db.collection('sport-ai-plans').add(doc)
    }
    return { cached: false, fromAI, ...doc }
  },

  /**
   * 训后 AI 教练一句话复盘（供战报卡异步拉取）
   */
  async reviewWorkout(recordId) {
    if (!recordId) fail('缺少训练记录 ID', 'SPORT_RECORD_REQUIRED')
    const res = await db.collection('sport-training-records').doc(recordId).get()
    const record = res.data && res.data[0]
    if (!record || record.user_id !== this.uid) {
      fail('未找到该训练记录', 'SPORT_RECORD_NOT_FOUND')
    }

    const lessonCount = Array.isArray(record.lesson_logs) ? record.lesson_logs.length : 0
    const fallback = `漂亮！刚完成《${record.course_title || '本次训练'}》${record.duration_minutes || 1} 分钟，消耗 ${record.calories || 0} 千卡。记得补充水分并做 2 分钟静态拉伸。`

    try {
      const text = await callLLM(
        '你是温暖专业的私人健身教练。根据本次训练数据给出60字以内鼓励+一条具体恢复或进阶建议，口语化，不要用列表或标题。',
        JSON.stringify({
          course: record.course_title,
          minutes: record.duration_minutes,
          calories: record.calories,
          completedLessons: lessonCount
        })
      )
      return { comment: text || fallback, fromAI: !!text }
    } catch (e) {
      console.error('[sport-ai] reviewWorkout fallback:', e.message)
      return { comment: fallback, fromAI: false }
    }
  }
}

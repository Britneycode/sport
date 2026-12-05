<template>
  <view>
    <view class="uni-header">
      <view class="uni-group">
        <input class="uni-search" type="text" v-model="query" @confirm="search" placeholder="搜索用户昵称/课程名称" />
        <button class="uni-button" type="default" size="mini" @click="search">搜索</button>
        <button class="uni-button" type="default" size="mini" @click="openForm('add')">新增记录</button>
      </view>
    </view>

    <view class="uni-container">
      <!-- 汇总卡片：训练天数 / 总时长 / 总消耗 -->
      <view class="record-summary">
        <view class="summary-item">
          <text class="summary-num">{{ summary.days }}</text>
          <text class="summary-label">训练天数</text>
        </view>
        <view class="summary-item">
          <text class="summary-num">{{ summary.minutes }}</text>
          <text class="summary-label">总时长(分钟)</text>
        </view>
        <view class="summary-item">
          <text class="summary-num">{{ summary.calories }}</text>
          <text class="summary-label">总消耗(千卡)</text>
        </view>
      </view>

      <unicloud-db
        ref="udb"
        collection="sport-training-records"
        :where="where"
        page-data="replace"
        orderby="train_date desc, started_at desc"
        :getcount="true"
        :page-size="pageSize"
        v-slot:default="{ data, loading, error }"
        loadtime="manual"
        @load="onqueryload"
      >
        <uni-table ref="table" :loading="loading" :emptyText="error.message || '没有更多数据'" border stripe>
          <uni-tr>
            <uni-th align="center" width="130">训练日期</uni-th>
            <uni-th align="center" width="120">用户昵称</uni-th>
            <uni-th align="center">课程名称</uni-th>
            <uni-th align="center" width="150">开始训练时间</uni-th>
            <uni-th align="center" width="100">时长(分钟)</uni-th>
            <uni-th align="center" width="110">消耗(千卡)</uni-th>
            <uni-th align="center" width="90">状态</uni-th>
            <uni-th align="center" width="130">操作</uni-th>
          </uni-tr>
          <uni-tr v-for="(item, index) in data" :key="item._id || index">
            <uni-td align="center">{{ formatDate(item.train_date) }}</uni-td>
            <uni-td align="center">{{ item.user_nickname || '微信用户' }}</uni-td>
            <uni-td align="center">{{ item.course_title || '-' }}</uni-td>
            <uni-td align="center">{{ formatDateTime(item.started_at) }}</uni-td>
            <uni-td align="center">{{ item.duration_minutes ?? 0 }}</uni-td>
            <uni-td align="center">{{ item.calories ?? 0 }}</uni-td>
            <uni-td align="center">{{ item.status === 'completed' ? '已完成' : '进行中' }}</uni-td>
            <uni-td align="center">
              <view class="uni-group">
                <button class="uni-button" size="mini" type="primary" @click="openForm('edit', item)">修改</button>
                <button class="uni-button" size="mini" type="warn" @click="confirmDelete(item)">删除</button>
              </view>
            </uni-td>
          </uni-tr>
        </uni-table>
        <view class="uni-pagination-box">
          <uni-pagination show-picker :page-size="pageSize" :current="pageCurrent" :total="pageTotal" @change="onPageChanged" />
        </view>
      </unicloud-db>
    </view>

    <uni-popup ref="formPopup" type="dialog">
      <view class="record-form">
        <view class="record-form-title">{{ formMode === 'add' ? '新增训练记录' : '修改训练记录' }}</view>
        <uni-forms ref="formRef" :model="formData" labelWidth="110" label-align="right">
          <uni-forms-item label="选择用户" required>
            <uni-data-select
              v-if="userOptions.length"
              v-model="formData.user_id"
              :localdata="userOptions"
              :clear="true"
              placeholder="从用户列表选择，或在下方手填ID"
              @change="onUserChange"
            />
            <uni-easyinput
              class="mt-6"
              v-model="formData.user_id"
              placeholder="小程序端登录用户的 _id"
              trim="both"
            />
            <text class="form-tip">支持下拉直选用户；保存时昵称留空会自动从用户表补全</text>
          </uni-forms-item>
          <uni-forms-item label="用户昵称">
            <uni-easyinput v-model="formData.user_nickname" placeholder="自动从用户表读取，可手改" trim="both" />
          </uni-forms-item>
          <uni-forms-item label="课程" required>
            <uni-data-select v-model="formData.course_id" :localdata="courseOptions" :clear="true" placeholder="请选择课程" @change="onCourseChange" />
            <text class="form-tip">训练记录必须关联课程（schema 里 course_id 必填）</text>
          </uni-forms-item>
          <uni-forms-item label="课程名称" required>
            <uni-easyinput v-model="formData.course_title" placeholder="如：晨间瑜伽" :maxlength="50" trim="both" />
            <text class="form-tip">选择课程后自动带出，可手改；原课程已删除时保留历史名称即可</text>
          </uni-forms-item>
          <uni-forms-item label="训练日期" required>
            <uni-datetime-picker type="date" v-model="formData.train_date" return-type="string" :clear-icon="false" />
          </uni-forms-item>
          <uni-forms-item label="开始训练时间" required>
            <uni-datetime-picker type="datetime" v-model="formData.started_at" return-type="string" :clear-icon="false" />
          </uni-forms-item>
          <uni-forms-item label="运动时长">
            <uni-easyinput v-model="formData.duration_minutes" type="number" placeholder="分钟，如 45" />
          </uni-forms-item>
          <uni-forms-item label="消耗卡路里">
            <uni-easyinput v-model="formData.calories" type="number" placeholder="千卡，如 300" />
          </uni-forms-item>
          <uni-forms-item label="训练状态">
            <uni-data-checkbox v-model="formData.status" :localdata="statusOptions" />
          </uni-forms-item>
        </uni-forms>
        <view class="uni-dialog-button-group">
          <button class="uni-button" size="mini" @click="closeForm">取消</button>
          <button class="uni-button" size="mini" type="primary" :disabled="submitting" @click="submitForm">
            {{ submitting ? '提交中...' : '确定' }}
          </button>
        </view>
      </view>
    </uni-popup>
  </view>
</template>

<script>
  import { escapeRegExp } from '../../js_sdk/validator/sport-course.js'

  const db = uniCloud.database()
  const pageSize = 20

  const pad = (n) => String(n).padStart(2, '0')
  const toDateStr = (ms) => {
    const d = new Date(ms)
    if (Number.isNaN(d.getTime())) return ''
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  }
  const toDateTimeStr = (ms) => {
    const d = new Date(ms)
    if (Number.isNaN(d.getTime())) return ''
    return `${toDateStr(ms)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  }
  // 当天零点时间戳（与小程序端 startOfDay 对齐到 UTC+8 零点）
  const dayStartOf = (dateStr) => {
    const parts = String(dateStr || '').split('-').map(Number)
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return NaN
    const [y, m, d] = parts
    return Date.UTC(y, m - 1, d) - 8 * 60 * 60 * 1000
  }
  const parseDateTime = (str) => {
    const raw = String(str || '').trim()
    if (!raw) return null
    const iso = raw.length === 16 ? `${raw.replace(' ', 'T')}:00` : raw.replace(' ', 'T')
    const d = new Date(iso)
    return Number.isNaN(d.getTime()) ? null : d
  }

  export default {
    data() {
      return {
        query: '',
        where: {},
        pageSize,
        pageCurrent: 1,
        pageTotal: 0,
        summary: { days: 0, minutes: 0, calories: 0 },
        formMode: 'add',
        editingId: '',
        submitting: false,
        formData: this.blankForm(),
        courseOptions: [],
        userOptions: [],
        statusOptions: [
          { value: 'completed', text: '已完成' },
          { value: 'in_progress', text: '进行中' }
        ]
      }
    },
    onLoad() {
      this.$nextTick(() => {
        this.loadData()
        this.loadSummary()
        this.loadCourseOptions()
        this.loadUserOptions()
      })
    },
    methods: {
      blankForm() {
        const now = Date.now()
        return {
          user_id: '',
          user_nickname: '',
          course_id: '',
          course_title: '',
          train_date: toDateStr(now),
          started_at: toDateTimeStr(now),
          duration_minutes: '',
          calories: '',
          status: 'completed'
        }
      },
      loadData() {
        this.$refs.udb && this.$refs.udb.loadData({ clear: true })
      },
      loadCourseOptions() {
        db.collection('sport-course')
          .field({ title: true })
          .orderBy('sort asc, created_at asc')
          .limit(200)
          .get()
          .then((res) => {
            this.courseOptions = (res.result.data || []).map((item) => ({ value: item._id, text: item.title }))
          })
          .catch(() => {
            this.courseOptions = []
          })
      },
      loadUserOptions() {
        db.collection('uni-id-users')
          .field({ nickname: true, username: true })
          .orderBy('register_date desc')
          .limit(200)
          .get()
          .then((res) => {
            this.userOptions = (res.result.data || []).map((u) => {
              const name = (u.nickname || u.username || '微信用户').trim()
              return { value: u._id, text: `${name} (${u._id.slice(-6)})`, nickname: name }
            })
          })
          .catch(() => {
            this.userOptions = []
          })
      },
      onUserChange(id) {
        const hit = this.userOptions.find((item) => item.value === id)
        if (hit && hit.nickname) this.formData.user_nickname = hit.nickname
      },
      onCourseChange(id) {
        const hit = this.courseOptions.find((item) => item.value === id)
        if (hit) this.formData.course_title = hit.text
      },
      onqueryload(data, ended, pagination) {
        if (pagination) {
          this.pageTotal = pagination.count || 0
          this.pageCurrent = pagination.current || 1
        }
      },
      onPageChanged(e) {
        this.$refs.udb && this.$refs.udb.loadData({ current: e.current })
      },
      // 使用 escapeRegExp 转义用户输入，避免搜 "(" 等元字符导致正则报错
      search() {
        const kw = (this.query || '').trim()
        if (!kw) {
          this.where = {}
        } else {
          const re = new RegExp(escapeRegExp(kw), 'i')
          this.where = db.command.or([{ user_nickname: re }, { course_title: re }])
        }
        this.pageCurrent = 1
        this.loadData()
        this.loadSummary()
      },
      async loadSummary() {
        try {
          const res = await db
            .collection('sport-training-records')
            .where(this.where)
            .field({ train_date: true, duration_minutes: true, calories: true })
            .limit(500)
            .get()
          const rows = res.result.data || []
          const days = new Set()
          let minutes = 0
          let calories = 0
          for (const row of rows) {
            if (row.train_date) {
              const ds = toDateStr(Number(row.train_date))
              if (ds) days.add(ds)
            }
            minutes += Number(row.duration_minutes) || 0
            calories += Number(row.calories) || 0
          }
          this.summary = { days: days.size, minutes, calories }
        } catch (e) {
          this.summary = { days: 0, minutes: 0, calories: 0 }
        }
      },
      formatDate(v) {
        return v ? toDateStr(Number(v)) || '-' : '-'
      },
      formatDateTime(v) {
        return v ? toDateTimeStr(Number(v)).slice(0, 16) || '-' : '-'
      },
      openForm(mode, item) {
        this.formMode = mode
        const now = Date.now()
        if (mode === 'edit' && item) {
          this.editingId = item._id
          this.formData = {
            user_id: item.user_id || '',
            user_nickname: item.user_nickname || '',
            course_id: item.course_id || '',
            course_title: item.course_title || '',
            // 历史脏数据缺日期时兜底当天，避免出现 "-" 导致 Invalid Date
            train_date: (item.train_date && toDateStr(Number(item.train_date))) || toDateStr(now),
            started_at: (item.started_at && toDateTimeStr(Number(item.started_at))) || toDateTimeStr(now),
            duration_minutes: item.duration_minutes ?? '',
            calories: item.calories ?? '',
            status: item.status || 'completed'
          }
        } else {
          this.editingId = ''
          this.formData = this.blankForm()
        }
        this.$refs.formPopup.open()
      },
      closeForm() {
        this.$refs.formPopup.close()
      },
      async submitForm() {
        const f = this.formData
        if (!(f.user_id || '').trim()) {
          uni.showToast({ title: '请选择或填写用户ID', icon: 'none' })
          return
        }
        if (!(f.course_id || '').trim()) {
          uni.showToast({ title: '请选择课程', icon: 'none' })
          return
        }
        if (!(f.course_title || '').trim()) {
          uni.showToast({ title: '请填写课程名称', icon: 'none' })
          return
        }
        const dayStartMs = dayStartOf(f.train_date)
        const startedDate = parseDateTime(f.started_at)
        if (!Number.isFinite(dayStartMs) || !startedDate) {
          uni.showToast({ title: '请选择有效的训练日期与开始时间', icon: 'none' })
          return
        }
        const duration = Number(f.duration_minutes) || 0
        const calories = Number(f.calories) || 0
        if (duration < 0 || calories < 0) {
          uni.showToast({ title: '时长和卡路里不能为负数', icon: 'none' })
          return
        }
        this.submitting = true
        try {
          const userId = f.user_id.trim()
          let nickname = (f.user_nickname || '').trim()
          if (!nickname) {
            try {
              const u = await db.collection('uni-id-users').doc(userId).field({ nickname: true, username: true }).get()
              const row = u.result.data && u.result.data[0]
              nickname = ((row && (row.nickname || row.username)) || '').trim() || '微信用户'
            } catch (e) {
              nickname = '微信用户'
            }
          }
          const payload = {
            user_id: userId,
            user_nickname: nickname,
            course_id: f.course_id.trim(),
            course_title: f.course_title.trim(),
            train_date: new Date(dayStartMs),
            started_at: startedDate,
            duration_minutes: duration,
            calories,
            status: f.status || 'completed'
          }
          if (this.formMode === 'edit') {
            await db.collection('sport-training-records').doc(this.editingId).update(payload)
            uni.showToast({ title: '修改成功' })
          } else {
            await db.collection('sport-training-records').add({ ...payload, created_at: new Date() })
            uni.showToast({ title: '新增成功' })
          }
          this.closeForm()
          this.loadData()
          this.loadSummary()
        } catch (err) {
          uni.showModal({ content: err.message || '请求服务失败', showCancel: false })
        } finally {
          this.submitting = false
        }
      },
      confirmDelete(item) {
        uni.showModal({
          title: '提示',
          content: `确定删除「${item.course_title || '该记录'}」这条训练记录吗？`,
          success: async (res) => {
            if (!res.confirm) return
            try {
              await db.collection('sport-training-records').doc(item._id).remove()
              uni.showToast({ title: '删除成功' })
              this.loadData()
              this.loadSummary()
            } catch (err) {
              uni.showModal({ content: err.message || '删除失败', showCancel: false })
            }
          }
        })
      }
    }
  }
</script>

<style>
  .record-summary {
    display: flex;
    gap: 16px;
    margin-bottom: 16px;
  }
  .summary-item {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 12px 0;
    background: #f5f7fa;
    border-radius: 6px;
  }
  .summary-num {
    font-size: 22px;
    font-weight: 600;
    color: #2979ff;
  }
  .summary-label {
    margin-top: 4px;
    font-size: 12px;
    color: #8a8f99;
  }
  .record-form {
    width: 560px;
    max-width: 90vw;
    padding: 20px;
    background: #fff;
    border-radius: 8px;
  }
  .record-form-title {
    margin-bottom: 16px;
    font-size: 16px;
    font-weight: 600;
  }
  .form-tip {
    margin-top: 4px;
    font-size: 12px;
    color: #8a8f99;
  }
  .mt-6 {
    margin-top: 6px;
  }
</style>

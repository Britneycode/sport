<template>
  <view>
    <view class="uni-header">
      <view class="uni-group">
        <view class="uni-title"></view>
        <view class="uni-sub-title"></view>
      </view>
      <view class="uni-group">
        <input class="uni-search" type="text" v-model="query" @confirm="search" placeholder="按 / 搜索课程名称/老师/地点" />
        <button class="uni-button" type="default" size="mini" @click="search">搜索</button>
        <button class="uni-button" type="default" size="mini" @click="toggleCompact">{{ compactMode ? '完整列' : '精简列' }}</button>
        <button class="uni-button" type="primary" size="mini" @click="navigateTo('./add')">
          新增课程<text class="kbd-hint kbd-hint-inverse">N</text>
        </button>
        <button class="uni-button" type="warn" size="mini" :disabled="!selectedIndexs.length" @click="delTable">批量删除</button>
        <download-excel class="hide-on-phone" :fields="exportExcel.fields" :data="exportExcelData" :type="exportExcel.type" :name="exportExcel.filename">
          <button class="uni-button" type="default" size="mini">导出 Excel</button>
        </download-excel>
      </view>
    </view>
    <view class="uni-container">
      <unicloud-db ref="udb" :collection="collectionList" :field="courseFields" :where="where" page-data="replace"
        :orderby="orderby" :getcount="true" :page-size="options.pageSize" :page-current="options.pageCurrent"
        v-slot:default="{data,pagination,loading,error,options}" :options="options" loadtime="manual" @load="onqueryload">
        <uni-table ref="table" :loading="loading" :emptyText="error.message ? '课程列表加载失败，请重试' : '暂无课程数据'" border stripe type="selection" @selection-change="selectionChange">
          <uni-tr>
            <uni-th align="center" filter-type="search" @filter-change="filterChange($event, 'title')" sortable @sort-change="sortChange($event, 'title')">课程名称</uni-th>
            <uni-th align="center">封面图</uni-th>
            <uni-th v-if="!compactMode" align="center" filter-type="search" @filter-change="filterChange($event, 'description')">课程简介</uni-th>
            <uni-th align="center" filter-type="select" :filter-data="options.filterData.category_localdata" @filter-change="filterChange($event, 'category')">课程分类</uni-th>
            <uni-th align="center" filter-type="select" :filter-data="options.filterData.difficulty_localdata" @filter-change="filterChange($event, 'difficulty')">课程难度</uni-th>
            <uni-th align="center" filter-type="select" :filter-data="options.filterData.status_localdata" @filter-change="filterChange($event, 'status')">发布状态</uni-th>
            <uni-th align="center" filter-type="range" @filter-change="filterChange($event, 'duration')" sortable @sort-change="sortChange($event, 'duration')">时长(分钟)</uni-th>
            <uni-th align="center" filter-type="range" @filter-change="filterChange($event, 'calories')" sortable @sort-change="sortChange($event, 'calories')">消耗(千卡)</uni-th>
            <uni-th align="center">名额上限</uni-th>
            <uni-th v-if="!compactMode" align="center" filter-type="search" @filter-change="filterChange($event, 'class_time')">上课时间</uni-th>
            <uni-th v-if="!compactMode" align="center" filter-type="search" @filter-change="filterChange($event, 'location')">上课地点</uni-th>
            <uni-th v-if="!compactMode" align="center" filter-type="search" @filter-change="filterChange($event, 'teacher')">授课老师</uni-th>
            <uni-th v-if="!compactMode" align="center">价格(元)</uni-th>
            <uni-th v-if="!compactMode" align="center">可见等级</uni-th>
            <uni-th v-if="!compactMode" align="center">排序</uni-th>
            <uni-th v-if="!compactMode" align="center" filter-type="timestamp" @filter-change="filterChange($event, 'created_at')" sortable @sort-change="sortChange($event, 'created_at')">创建时间</uni-th>
            <uni-th align="center">操作</uni-th>
          </uni-tr>
          <uni-tr
            v-for="(item,index) in data"
            :key="item._id || index"
            :class="{ 'kbd-row-active': index === activeRowIndex }"
            @click="activeRowIndex = index"
          >
            <uni-td align="center">{{item.title}}</uni-td>
            <uni-td align="center">
              <image v-if="getCoverUrl(item) && !coverErrorMap[item._id]" :src="getCoverUrl(item)" class="course-cover-thumb" mode="aspectFill" @error="onCoverError(item._id)" @click.stop="previewCover(item)" />
              <text v-else class="status-badge-muted">缺封面</text>
            </uni-td>
            <uni-td v-if="!compactMode" align="center"><view class="course-cell-ellipsis">{{item.description || '-'}}</view></uni-td>
            <uni-td align="center">{{item.category || '-'}}</uni-td>
            <uni-td align="center">{{options.difficulty_valuetotext[item.difficulty] || '-'}}</uni-td>
            <uni-td align="center">
              <text v-if="item.status === '草稿'" class="status-badge-warn">草稿</text>
              <text v-else-if="item.status === '已下架'" class="status-badge-muted">已下架</text>
              <text v-else-if="!item.status" class="status-badge-muted">未设置</text>
              <text v-else>{{options.status_valuetotext[item.status] || item.status}}</text>
            </uni-td>
            <uni-td align="center" class="tabular-nums">{{item.duration}}</uni-td>
            <uni-td align="center" class="tabular-nums">{{item.calories}}</uni-td>
            <uni-td align="center" class="tabular-nums">{{item.capacity === 0 || item.capacity === undefined ? '不限' : item.capacity}}</uni-td>
            <uni-td v-if="!compactMode" align="center">{{item.class_time || '-'}}</uni-td>
            <uni-td v-if="!compactMode" align="center">{{item.location || '-'}}</uni-td>
            <uni-td v-if="!compactMode" align="center">{{item.teacher || '-'}}</uni-td>
            <uni-td v-if="!compactMode" align="center" class="tabular-nums">{{item.price || 0}}</uni-td>
            <uni-td v-if="!compactMode" align="center">{{options.member_level_valuetotext[item.member_level] || '-'}}</uni-td>
            <uni-td v-if="!compactMode" align="center" class="tabular-nums">{{item.sort || 0}}</uni-td>
            <uni-td v-if="!compactMode" align="center" class="tabular-nums">
              <uni-dateformat :threshold="[0, 0]" :date="item.created_at"></uni-dateformat>
            </uni-td>
            <uni-td align="center">
              <view class="uni-group">
                <button @click.stop="navigateTo('./edit?id='+item._id, false)" class="uni-button" size="mini" type="default">修改</button>
                <button @click.stop="navigateTo('./add?copyId='+item._id, false)" class="uni-button" size="mini" type="default">复制</button>
                <button @click.stop="confirmDelete(item._id)" class="uni-button" size="mini" type="warn">删除</button>
              </view>
            </uni-td>
          </uni-tr>
        </uni-table>
        <view class="kbd-shortcut-bar">
          <text class="kbd-shortcut-item"><text class="kbd-hint">/</text> 搜索</text>
          <text class="kbd-shortcut-item"><text class="kbd-hint">J</text><text class="kbd-hint">K</text> 移动行</text>
          <text class="kbd-shortcut-item"><text class="kbd-hint">Enter</text> 编辑选中课程</text>
          <text class="kbd-shortcut-item"><text class="kbd-hint">N</text> 新增课程</text>
          <text class="kbd-shortcut-item"><text class="kbd-hint">{{ modKeyLabel }}+K</text> 指令面板</text>
        </view>
        <view class="uni-pagination-box">
          <uni-pagination show-icon :page-size="pagination.size" v-model="pagination.current" :total="pagination.count" @change="onPageChanged" />
        </view>
      </unicloud-db>
    </view>
  </view>
</template>

<script>
  import { enumConverter, filterToWhere, escapeRegExp, COURSE_LIST_FIELDS } from '../../js_sdk/validator/sport-course.js';
  import { bindAdminKeys, focusSearchSelector, modKeyLabel } from '@/js_sdk/uni-admin/keyboard.js';

  const db = uniCloud.database()

  // 表查询配置
  const dbOrderBy = 'created_at desc' // 排序字段
  const dbSearchFields = ['title', 'teacher', 'description', 'location'] // 模糊搜索字段
  // 分页配置
  const pageSize = 20
  const pageCurrent = 1
  const compactStorageKey = 'sport-course:compact'

  const orderByMapping = {
    "ascending": "asc",
    "descending": "desc"
  }

  export default {
    data() {
      return {
        collectionList: "sport-course",
        courseFields: COURSE_LIST_FIELDS,
        query: '',
        where: {},
        orderby: dbOrderBy,
        orderByFieldName: "",
        selectedIndexs: [],
        activeRowIndex: -1,
        modKeyLabel,
        compactMode: false,
        coverUrlMap: {},
        coverErrorMap: {},
        options: {
          pageSize,
          pageCurrent,
          filterData: {
            "status_localdata": [
              { "value": "草稿", "text": "草稿" },
              { "value": "已上架", "text": "已上架" },
              { "value": "已下架", "text": "已下架" }
            ],
            "difficulty_localdata": [
              { "value": "入门", "text": "入门" },
              { "value": "初级", "text": "初级" },
              { "value": "中级", "text": "中级" },
              { "value": "高级", "text": "高级" }
            ],
            "category_localdata": []
          },
          ...enumConverter
        },
        exportExcel: {
          "filename": "sport-course.xls",
          "type": "xls",
          "fields": {
            "课程名称": "title",
            "课程简介": "description",
            "课程分类": "category",
            "课程难度": "difficulty",
            "发布状态": "status",
            "时长(分钟)": "duration",
            "消耗(千卡)": "calories",
            "名额上限": "capacity",
            "上课时间": "class_time",
            "上课地点": "location",
            "授课老师": "teacher",
            "价格(元)": "price",
            "可见等级": "member_level",
            "排序": "sort",
            "创建时间": "created_at"
          }
        },
        exportExcelData: []
      }
    },
    onLoad() {
      this._filter = {}
      try {
        this.compactMode = uni.getStorageSync(compactStorageKey) === '1'
      } catch (e) {}
      this.loadCategoryFilter()
      this._onCmd = (payload) => {
        if (payload && payload.action === 'refresh') this.loadData(false)
      }
      uni.$on('admin:cmd', this._onCmd)
    },
    onShow() {
      this._unbindKeys = this.bindKeys()
    },
    onHide() {
      if (this._unbindKeys) this._unbindKeys()
      this._unbindKeys = null
    },
    onReady() {
      this.$refs.udb.loadData()
    },
    onUnload() {
      if (this._unbindKeys) this._unbindKeys()
      if (this._onCmd) uni.$off('admin:cmd', this._onCmd)
    },
    methods: {
      bindKeys() {
        return bindAdminKeys({
          onSearchFocus: () => focusSearchSelector(),
          onNextRow: () => {
            const list = (this.$refs.udb && this.$refs.udb.dataList) || []
            if (!list.length) return
            this.activeRowIndex = Math.min(list.length - 1, this.activeRowIndex + 1)
          },
          onPrevRow: () => {
            const list = (this.$refs.udb && this.$refs.udb.dataList) || []
            if (!list.length) return
            this.activeRowIndex = this.activeRowIndex <= 0 ? 0 : this.activeRowIndex - 1
          },
          onEnterRow: () => {
            const list = (this.$refs.udb && this.$refs.udb.dataList) || []
            const item = list[this.activeRowIndex]
            if (!item || !item._id) return false
            this.navigateTo('./edit?id=' + item._id, false)
            return true
          },
          onNew: () => this.navigateTo('./add'),
          onRefresh: () => this.loadData(false),
          onEscape: () => {
            this.activeRowIndex = -1
          }
        })
      },
      // 分类筛选项来自 sport-category 表，与课程表单保持一致
      loadCategoryFilter() {
        db.collection('sport-category').orderBy('sort asc, created_at asc').limit(100).get()
          .then((res) => {
            const localdata = (res.result.data || []).map((item) => ({ value: item.name, text: item.name }))
            this.options.filterData.category_localdata = localdata
          })
          .catch(() => {})
      },
      toggleCompact() {
        this.compactMode = !this.compactMode
        try {
          uni.setStorageSync(compactStorageKey, this.compactMode ? '1' : '0')
        } catch (e) {}
      },
      // 云存储 fileID 换取可用临时链接，避免上传时保存的 url 过期
      resolveCoverUrls(data) {
        const fileIds = []
        for (const item of data || []) {
          const first = (item.cover_images || [])[0]
          if (first && first.fileID && !this.coverUrlMap[first.fileID]) fileIds.push(first.fileID)
        }
        const unique = [...new Set(fileIds)]
        if (!unique.length) return
        uniCloud.getTempFileURL({ fileList: unique }).then(res => {
          const next = { ...this.coverUrlMap }
          ;(res.fileList || []).forEach((file, index) => {
            if (file.tempFileURL && unique[index]) next[unique[index]] = file.tempFileURL
          })
          this.coverUrlMap = next
        }).catch(() => {})
      },
      getCoverUrl(item) {
        const first = Array.isArray(item.cover_images) && item.cover_images[0]
        if (!first) return ''
        if (typeof first === 'string') return first
        if (first.fileID && this.coverUrlMap[first.fileID]) return this.coverUrlMap[first.fileID]
        return first.url || first.path || ''
      },
      onCoverError(id) {
        this.coverErrorMap = { ...this.coverErrorMap, [id]: true }
      },
      previewCover(item) {
        const urls = (item.cover_images || [])
          .map(file => typeof file === 'string' ? file : ((file.fileID && this.coverUrlMap[file.fileID]) || file.url || file.path))
          .filter(Boolean)
        if (urls.length) uni.previewImage({ urls, current: urls[0] })
      },
      onqueryload(data) {
        this.exportExcelData = data
        if (this.activeRowIndex >= (data || []).length) {
          this.activeRowIndex = (data || []).length - 1
        }
        this.resolveCoverUrls(data)
      },
      // 关键词条件：对象式 where（RegExp 由 clientDB 拼），不拼表达式字符串。
      getWhere() {
        const query = this.query.trim()
        if (!query) {
          return null
        }
        const re = new RegExp(escapeRegExp(query), 'i')
        return db.command.or(dbSearchFields.map(name => ({ [name]: re })))
      },
      // 搜索与列筛选合并成同一份 where，避免互相覆盖
      applyWhere() {
        const filterWhere = filterToWhere(this._filter || {}, db.command) || {}
        const keywordWhere = this.getWhere()
        const hasFilter = Object.keys(filterWhere).length > 0
        if (!hasFilter && !keywordWhere) {
          this.where = {}
        } else if (!hasFilter) {
          this.where = keywordWhere
        } else if (!keywordWhere) {
          this.where = filterWhere
        } else {
          this.where = db.command.and([filterWhere, keywordWhere])
        }
        this.$nextTick(() => {
          this.loadData()
        })
      },
      search() {
        this.applyWhere()
      },
      loadData(clear = true) {
        this.$refs.udb.loadData({ clear })
      },
      onPageChanged(e) {
        this.activeRowIndex = -1
        this.selectedIndexs.length = 0
        this.$refs.table.clearSelection()
        this.$refs.udb.loadData({ current: e.current })
      },
      navigateTo(url, clear) {
        uni.navigateTo({
          url,
          events: {
            refreshData: () => {
              this.loadData(clear)
            }
          }
        })
      },
      selectedItems() {
        var dataList = this.$refs.udb.dataList
        return this.selectedIndexs.map(i => dataList[i]._id)
      },
      delTable() {
        this.$refs.udb.remove(this.selectedItems(), {
          success:(res) => {
            this.$refs.table.clearSelection()
          }
        })
      },
      selectionChange(e) {
        this.selectedIndexs = e.detail.index
      },
      confirmDelete(id) {
        this.$refs.udb.remove(id, {
          success:(res) => {
            this.$refs.table.clearSelection()
          }
        })
      },
      sortChange(e, name) {
        this.orderByFieldName = name;
        if (e.order) {
          this.orderby = name + ' ' + orderByMapping[e.order]
        } else {
          this.orderby = ''
        }
        this.$refs.table.clearSelection()
        this.$nextTick(() => {
          this.$refs.udb.loadData()
        })
      },
      filterChange(e, name) {
        this._filter[name] = {
          type: e.filterType,
          value: e.filter
        }
        this.applyWhere()
      }
    }
  }
</script>

<style>
  .course-cover-thumb {
    width: 64px;
    height: 44px;
    border-radius: 6px;
    border: 1px solid #e4e4e7;
  }

  .course-cell-muted {
    font-size: 12px;
    color: #71717a;
  }

  .course-cell-ellipsis {
    max-width: 180px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>

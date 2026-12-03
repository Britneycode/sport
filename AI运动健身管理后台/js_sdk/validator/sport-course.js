// 表单校验规则由 schema2code 生成，不建议直接修改校验规则，而建议通过 schema2code 生成, 详情: https://uniapp.dcloud.net.cn/uniCloud/schema


const validator = {
  "title": {
    "rules": [{ "required": true }, { "format": "string" }, { "minLength": 1 }, { "maxLength": 30 }],
    "title": "课程名称",
    "label": "课程名称"
  },
  "description": {
    "rules": [{ "format": "string" }, { "maxLength": 200 }],
    "title": "课程简介",
    "label": "课程简介"
  },
  "cover_images": {
    "rules": [{ "required": true }, { "format": "array" }],
    "title": "课程封面图",
    "label": "课程封面图"
  },
  "detail_images": {
    "rules": [{ "format": "array" }],
    "title": "课程详情图",
    "label": "课程详情图"
  },
  "duration": {
    "rules": [{ "required": true }, { "format": "int" }, { "minimum": 1 }, { "maximum": 600 }],
    "title": "课程时长",
    "label": "课程时长"
  },
  "calories": {
    "rules": [{ "required": true }, { "format": "int" }, { "minimum": 0 }, { "maximum": 5000 }],
    "title": "预计消耗",
    "label": "预计消耗"
  },
  "difficulty": {
    "rules": [
      { "format": "string" },
      { "range": [
        { "value": "入门", "text": "入门" },
        { "value": "初级", "text": "初级" },
        { "value": "中级", "text": "中级" },
        { "value": "高级", "text": "高级" }
      ] }
    ],
    "title": "课程难度",
    "label": "课程难度"
  },
  "class_time": {
    "rules": [{ "format": "string" }],
    "title": "上课时间",
    "label": "上课时间"
  },
  "location": {
    "rules": [{ "format": "string" }],
    "title": "上课地点",
    "label": "上课地点"
  },
  "teacher": {
    "rules": [{ "format": "string" }],
    "title": "授课老师",
    "label": "授课老师"
  },
  "category": {
    "rules": [{ "format": "string" }],
    "title": "课程分类",
    "label": "课程分类"
  },
  "status": {
    "rules": [
      { "format": "string" },
      { "range": [
        { "value": "草稿", "text": "草稿" },
        { "value": "已上架", "text": "已上架" },
        { "value": "已下架", "text": "已下架" }
      ] }
    ],
    "title": "发布状态",
    "label": "发布状态"
  },
  "sort": {
    "rules": [{ "format": "int" }, { "minimum": 0 }],
    "title": "排序权重",
    "label": "排序权重"
  },
  "capacity": {
    "rules": [{ "format": "int" }, { "minimum": 0 }],
    "title": "名额上限",
    "label": "名额上限"
  },
  "enrolled": {
    "rules": [{ "format": "int" }, { "minimum": 0 }],
    "title": "已报名人数",
    "label": "已报名人数"
  },
  "target_audience": {
    "rules": [{ "format": "string" }, { "maxLength": 100 }],
    "title": "适合人群",
    "label": "适合人群"
  },
  "contraindications": {
    "rules": [{ "format": "string" }, { "maxLength": 200 }],
    "title": "运动禁忌",
    "label": "运动禁忌"
  },
  "equipment": {
    "rules": [{ "format": "string" }, { "maxLength": 100 }],
    "title": "所需器械",
    "label": "所需器械"
  },
  "tags": {
    "rules": [{ "format": "string" }, { "maxLength": 200 }],
    "title": "课程标签",
    "label": "课程标签"
  },
  "teacher_avatar": {
    "rules": [{ "format": "array" }],
    "title": "教练头像",
    "label": "教练头像"
  },
  "teacher_intro": {
    "rules": [{ "format": "string" }, { "maxLength": 200 }],
    "title": "教练简介",
    "label": "教练简介"
  },
  "video_url": {
    "rules": [{ "format": "string" }, { "maxLength": 300 }],
    "title": "动作演示视频",
    "label": "动作演示视频"
  },
  "price": {
    "rules": [{ "format": "int" }, { "minimum": 0 }],
    "title": "课程价格",
    "label": "课程价格"
  },
  "member_level": {
    "rules": [
      { "format": "string" },
      { "range": [
        { "value": "全部用户", "text": "全部用户" },
        { "value": "普通会员", "text": "普通会员" },
        { "value": "VIP会员", "text": "VIP会员" }
      ] }
    ],
    "title": "可见会员等级",
    "label": "可见会员等级"
  },
  "view_count": {
    "rules": [{ "format": "int" }, { "minimum": 0 }],
    "title": "浏览数",
    "label": "浏览数"
  },
  "favorite_count": {
    "rules": [{ "format": "int" }, { "minimum": 0 }],
    "title": "收藏数",
    "label": "收藏数"
  },
  "created_at": {
    "rules": [{ "format": "timestamp" }],
    "title": "创建时间",
    "label": "创建时间"
  }
}

// category 不在此转换：分类值来自 sport-category 表，写死会让新增分类显示不出来
const enumConverter = {
  "difficulty_valuetotext": {
    "入门": "入门",
    "初级": "初级",
    "中级": "中级",
    "高级": "高级"
  },
  "status_valuetotext": {
    "草稿": "草稿",
    "已上架": "已上架",
    "已下架": "已下架"
  },
  "member_level_valuetotext": {
    "全部用户": "全部用户",
    "普通会员": "普通会员",
    "VIP会员": "VIP会员"
  }
}

// 把用户输入里的正则元字符转义掉。
// 不转义时：搜「深蹲(进阶)」会抛 Invalid regular expression: Unterminated group，
// 搜索按钮点了没反应（错误在表单校验里被吞）。
function escapeRegExp(text) {
  const SPECIAL = ['.', '*', '+', '?', '^', '$', '{', '}', '(', ')', '|', '[', ']', String.fromCharCode(92)]
  let out = ''
  for (const ch of String(text)) {
    out += SPECIAL.includes(ch) ? String.fromCharCode(92) + ch : ch
  }
  return out
}

function filterToWhere(filter, command) {
  let where = {}
  for (let field in filter) {
    let { type, value } = filter[field]
    switch (type) {
      case "search":
        if (typeof value === 'string' && value.length) {
          // 对象式 where：value 是 RegExp，由 clientDB 拼条件；
          // 不要拼成 "new RegExp(...).test(field)" 字符串，那是表达式注入面。
          where[field] = new RegExp(escapeRegExp(value), 'i')
        }
        break;
      case "select":
        if (value.length) {
          let selectValue = []
          for (let s of value) {
            selectValue.push(command.eq(s))
          }
          where[field] = command.or(selectValue)
        }
        break;
      case "range":
        if (value.length) {
          let gt = value[0]
          let lt = value[1]
          where[field] = command.and([command.gte(gt), command.lte(lt)])
        }
        break;
      case "date":
        if (value.length) {
          let [s, e] = value
          let startDate = new Date(s)
          let endDate = new Date(e)
          where[field] = command.and([command.gte(startDate), command.lte(endDate)])
        }
        break;
      case "timestamp":
        if (value.length) {
          let [startDate, endDate] = value
          where[field] = command.and([command.gte(startDate), command.lte(endDate)])
        }
        break;
    }
  }
  return where
}

// 查询字段清单集中维护：详情页取全量，列表页只取展示/筛选/导出所需字段
const COURSE_DETAIL_FIELDS = 'title,description,cover_images,detail_images,difficulty,status,duration,calories,class_time,location,teacher,category,capacity,enrolled,target_audience,contraindications,equipment,tags,teacher_avatar,teacher_intro,video_url,price,member_level,sort,view_count,favorite_count,lessons,created_at'
const COURSE_LIST_FIELDS = 'title,description,cover_images,difficulty,status,duration,calories,capacity,class_time,location,teacher,category,price,member_level,sort,created_at'

export { validator, enumConverter, filterToWhere, escapeRegExp, COURSE_DETAIL_FIELDS, COURSE_LIST_FIELDS }

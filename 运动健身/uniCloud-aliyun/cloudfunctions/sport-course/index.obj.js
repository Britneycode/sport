// 云对象教程: https://uniapp.dcloud.net.cn/uniCloud/cloud-obj
const db = uniCloud.database()

const COURSE_FIELDS = {
	title: true,
	description: true,
	cover_images: true,
	detail_images: true,
	duration: true,
	calories: true,
	class_time: true,
	location: true,
	teacher: true,
	category: true,
	lessons: true,
	status: true,
	sort: true,
	created_at: true
}

// 小程序只展示已上架的课程：草稿/已下架不能出现在列表、也不能凭 id 直接打开。
// 历史数据没有 status 字段，按「已上架」处理，所以用 nin 而不是 eq。
const PUBLISHED = { status: db.command.nin(['草稿', '已下架']) }
const LIST_LIMIT = 200

module.exports = {
	_before: function () { // 通用预处理器

	},
	/**
	 * 获取课程列表
	 * @returns {object} { list: 课程数组 }
	 */
	async getList() {
		// sort 小的靠前（后台「排序权重」），同权重时新的靠前
		const { data } = await db.collection('sport-course')
			.where(PUBLISHED)
			.field(COURSE_FIELDS)
			.orderBy('sort', 'asc')
			.orderBy('created_at', 'desc')
			.limit(LIST_LIMIT)
			.get()

		return { list: data }
	},
	/**
	 * 按 _id 获取单门课程
	 * 课程详情页用它，避免为了一门课把整表拉回来在前端 find
	 * @param {string} courseId 课程 _id
	 * @returns {object} { course: 课程对象，查不到时为 null }
	 */
	async getDetail(courseId) {
		if (!courseId || typeof courseId !== 'string') {
			return { course: null }
		}
		// 已下架/草稿的课程不给 id 就打开：小程序端拿到的 id 可能来自历史分享
		const { data } = await db.collection('sport-course')
			.where({ ...PUBLISHED, _id: courseId })
			.field(COURSE_FIELDS)
			.get()

		return { course: (data && data[0]) || null }
	}
}

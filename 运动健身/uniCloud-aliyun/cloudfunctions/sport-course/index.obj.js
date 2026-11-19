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
	created_at: true
}

module.exports = {
	_before: function () { // 通用预处理器

	},
	/**
	 * 获取课程列表
	 * @returns {object} { list: 课程数组 }
	 */
	async getList() {
		const { data } = await db.collection('sport-course')
			.field(COURSE_FIELDS)
			.orderBy('created_at', 'asc')
			.limit(100)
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
		const { data } = await db.collection('sport-course')
			.doc(courseId)
			.field(COURSE_FIELDS)
			.get()

		return { course: (data && data[0]) || null }
	}
}

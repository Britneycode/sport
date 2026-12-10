// 训练动作视频：后台能传、库里能存、小程序能播，三处缺一处都等于功能没做。
// 用法：node scripts/check-lesson-video.mjs   （退出码 1 = 有问题）
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (...p) => readFileSync(join(ROOT, ...p), 'utf8');

const errors = [];
const assert = (ok, msg) => { if (!ok) errors.push(msg); };

// ---- 1) 两份 schema 的 lessons.items 都要有 video ----
const stripComments = (raw) =>
  raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

for (const side of [
  ['后台端', 'AI运动健身管理后台'],
  ['小程序端', '运动健身'],
]) {
  const [label, dir] = side;
  const doc = JSON.parse(
    stripComments(read(dir, 'uniCloud-aliyun', 'database', 'sport-course.schema.json')),
  );
  const lessonProps = doc?.properties?.lessons?.items?.properties || {};
  assert(
    !!lessonProps.video,
    `${label} sport-course.schema.json 的 lessons.items 缺 video 字段（库里存不下视频）`,
  );
  assert(
    !!lessonProps.image && !!lessonProps.name && !!lessonProps.duration,
    `${label} lessons.items 原有字段被改动`,
  );
}

// ---- 2) 后台表单：能选视频、能存进 payload ----
const form = read('AI运动健身管理后台', 'pages', 'sport-course', 'course-form.vue');
assert(
  /file-mediatype="video"/.test(form),
  '后台课程表单没有 video 类型的文件选择器（无法上传视频）',
);
assert(
  /v-model="lesson\.video"/.test(form),
  '后台课程表单的选视频组件没绑到 lesson.video',
);
assert(
  /addLesson[\s\S]{0,200}video:\s*\[\]/.test(form),
  '新增动作时没有初始化 video 字段（回填/提交会缺字段）',
);
assert(
  /const normalizedVideo = normalizeFiles\(videos\)\[0\][\s\S]{0,80}item\.video = normalizedVideo/.test(form),
  'buildLessons 没把视频写进提交数据（选了也传不上去）',
);
assert(
  /videos\.some\(isUploading\)/.test(form),
  '视频还在上传时没有拦截提交（会存进半截数据）',
);

// ---- 2.5) 后台表单：上传后能预览（PDF13 明确要求）----
// uni-file-picker 的 video 分支只渲染文件名、没有预览能力（已核实 upload-file.vue），
// 所以必须自己有 <video> 播放器，否则用户传完看不到内容。
assert(
  /<video[\s\S]{0,220}:src="videoPreviewUrl\(lesson\)"/.test(form),
  '后台表单没有视频预览播放器（uni-file-picker 的 video 分支不带预览）',
);
assert(
  /const videoPreviewUrl = \(lesson\)[\s\S]{0,400}videoUrlMap\.value\[v\.fileID\]/.test(form),
  'videoPreviewUrl 没有把 fileID 换成临时地址（cloud:// 浏览器播不了）',
);
assert(
  /getTempFileURL\(\{ fileList/.test(form),
  '后台表单没有调用 getTempFileURL 解析视频地址',
);
assert(
  !/videoStyles/.test(form),
  '残留 videoStyles：video 类型根本不读 image-styles，是死代码',
);

// ---- 3) 小程序详情页：能播 ----
const detail = read('运动健身', 'pages', 'course-detail', 'course-detail.vue');
assert(
  /<video[\s\S]{0,400}:src="playingVideo"/.test(detail),
  '小程序详情页没有绑定 playingVideo 的 video 组件（无法播放）',
);
// 云存储视频是 cloud:// fileID，必须经 getTempFileURL 换成 https 才能播；
// 只断言「函数存在」抓不住把转换删掉 —— 要断言转换那一行本身在。
assert(
  /const lessonVideoUrl = \(video\)[\s\S]{0,300}lessonUrlMap\.value\[key\]/.test(detail),
  'lessonVideoUrl 没有把 fileID 换成临时链接（cloud:// 地址小程序播不了）',
);
assert(
  /collect\(lesson\?\.video\)/.test(detail),
  'getTempFileURL 没收集视频 fileID（云存储视频拿不到可播地址）',
);
assert(
  /video: lessonVideoUrl\(l\.video\)/.test(detail),
  '训练动作没把视频地址带到渲染数据上',
);
// 参数从 (phase) 变成 (phase, idx)：要带序号，播完才能知道记的是哪个动作
assert(
  /@click="onPlayLesson\(phase, idx\)"/.test(detail),
  '动作行没有点击播放的入口（需要带 idx，播完按序号记消耗）',
);
assert(
  /const onPlayLesson[\s\S]{0,400}playingVideo\.value = phase\.video/.test(detail),
  'onPlayLesson 没把视频地址赋给播放器',
);

// 有视频的动作要有「可播放」蓝色图标提示（开始训练后才亮起），
// 未开始训练时要置灰 —— 两种状态都得有，不然用户不知道能不能点。
assert(
  /phase\.video && trainingActive[\s\S]{0,120}(play-blue\.png|<sport-icon[^>]*name="play"|name="play")/.test(detail),
  '有视频且已开始训练时没有蓝色可播放图标',
);
assert(
  /trainingActive = computed\(\(\) => !!activeRecord\.value\)/.test(detail),
  '缺少 trainingActive：无法判断是否已开始训练',
);
assert(
  /if \(!trainingActive\.value\)[\s\S]{0,200}请先点击下方的开始训练按钮/.test(detail),
  '未开始训练时点了视频没有给出「请先开始训练」提示',
);
assert(
  /v-else-if="phase\.video"[\s\S]{0,80}name="play"[\s\S]{0,80}color="#71717a"/.test(detail),
  '未开始训练时视频图标没有使用弱化色',
);

if (errors.length) {
  console.error('训练动作视频检查失败：');
  for (const e of errors) console.error(`  ✗ ${e}`);
  process.exit(1);
}
console.log('训练动作视频检查通过（schema / 后台上传 / 小程序播放 三处齐全）');

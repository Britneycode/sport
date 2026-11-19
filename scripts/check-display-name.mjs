// 验证「个人中心顶部显示什么名字」的判断。
//
// 背景：微信小程序端注册时 uni-id 拿不到昵称（login-by-weixin.js 里
// `type === 'register' && weixinPlatform !== 'mp'` 才去拉昵称），
// 所以小程序用户 nickname 本来就是空的，但登录是成功的。
// 把「昵称为空」显示成「未登录」是 bug。
//
// 用法：node scripts/check-display-name.mjs   （退出码 1 = 有问题）
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC_PATH = join(ROOT, '运动健身', 'common', 'display-name.js');

const errors = [];
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

// 加载 ESM 源码：把 export 换成返回值，用 vm 跑
const loadDisplayName = () => {
  const src = readFileSync(SRC_PATH, 'utf8');
  const sandbox = { module: { exports: {} } };
  vm.createContext(sandbox);
  vm.runInContext(src.replace(/export\s+function/g, 'function') + '\n;module.exports = { displayNameOf };', sandbox, {
    filename: SRC_PATH,
  });
  return sandbox.module.exports;
};

const runChecks = async () => {
  const results = [];
  const check = async (name, fn) => {
    try {
      await fn();
      results.push({ name, ok: true });
    } catch (e) {
      results.push({ name, ok: false, msg: e.message });
    }
  };

  const { displayNameOf } = loadDisplayName();

  await check('未登录（有 token 但没有 _id）显示「未登录」', () => {
    const r = displayNameOf({});
    assert(r.text === '未登录', `期望「未登录」，实际「${r.text}」`);
    assert(r.canSetNickname === false, '未登录不该提示设置昵称');
  });

  await check('已登录且有昵称：显示昵称', () => {
    const r = displayNameOf({ _id: 'u1', nickname: '小明' });
    assert(r.text === '小明', `期望「小明」，实际「${r.text}」`);
    assert(r.canSetNickname === false, '有昵称不该提示设置昵称');
  });

  await check('已登录但昵称为空：显示「微信用户」而不是「未登录」', () => {
    const r = displayNameOf({ _id: 'u1', nickname: '' });
    assert(r.text === '微信用户', `期望「微信用户」，实际「${r.text}」`);
    assert(r.text !== '未登录', '昵称为空被误报成未登录');
  });

  await check('已登录但 nickname 字段不存在：显示「微信用户」', () => {
    const r = displayNameOf({ _id: 'u1' });
    assert(r.text === '微信用户', `期望「微信用户」，实际「${r.text}」`);
    assert(r.canSetNickname === true, '应该引导去设置昵称');
  });

  await check('昵称只有空白字符：按空昵称处理', () => {
    const r = displayNameOf({ _id: 'u1', nickname: '   ' });
    assert(r.text === '微信用户', `期望「微信用户」，实际「${r.text}」`);
  });

  await check('nickname 为 null：不崩', () => {
    const r = displayNameOf({ _id: 'u1', nickname: null });
    assert(r.text === '微信用户', `期望「微信用户」，实际「${r.text}」`);
  });

  await check('传 undefined：不崩', () => {
    const r = displayNameOf(undefined);
    assert(r.text === '未登录', `期望「未登录」，实际「${r.text}」`);
  });

  await check('有 _id 但昵称为空 ⇒ canSetNickname 为 true', () => {
    const r = displayNameOf({ _id: 'u1' });
    assert(r.canSetNickname === true, '该提示设置昵称却没提示');
  });

  // 接线检查：纯函数对了还不够，页面必须真的用它。
  // 页面若改回 `nickname || '未登录'`，上面的断言全绿但 bug 回来了。
  await check('profile 页真的用了 displayNameOf，没退回旧写法', () => {
    const page = readFileSync(
      join(ROOT, '运动健身', 'pages', 'profile', 'profile.vue'),
      'utf8',
    );
    assert(/import\s+\{\s*displayNameOf\s*\}/.test(page), 'profile.vue 没导入 displayNameOf');
    assert(/displayName\.text/.test(page), 'profile.vue 模板没用 displayName.text');
    assert(
      !/nickname\s*\|\|\s*['"]未登录['"]/.test(page),
      'profile.vue 还在用 nickname || "未登录"，会把「昵称为空」误报成未登录',
    );
    assert(
      /displayName\.canSetNickname/.test(page),
      'profile.vue 没渲染「点此设置昵称」引导',
    );
  });

  return results;
};

const results = await runChecks();
console.log('显示名判断自检：');
for (const r of results) {
  console.log(`  ${r.ok ? '✓' : '✗'} ${r.name}`);
  if (!r.ok) errors.push(`${r.name}\n    ${r.msg}`);
}

if (errors.length) {
  console.error('\n显示名判断自检失败：\n');
  errors.forEach((e, i) => console.error(`${i + 1}. ${e}\n`));
  process.exit(1);
}
console.log('\n显示名判断自检全部通过');

/**
 * 个人中心顶部显示的名字。
 *
 * 为什么不能直接用 nickname || '未登录'：
 * 微信小程序端注册时 uni-id 拿不到昵称（login-by-weixin.js 里
 * `type === 'register' && weixinPlatform !== 'mp'` 才去拉昵称），
 * 所以小程序用户的 nickname 本来就是空的，但登录是成功的。
 * 把「昵称为空」显示成「未登录」会误导用户。
 */

/**
 * @param {object} userInfo uni-id-pages 的 store.userInfo
 * @returns {{ text: string, canSetNickname: boolean }}
 *   text — 顶部要显示的名字
 *   canSetNickname — 是否是「已登录但没设昵称」，用于引导去设置
 */
export function displayNameOf(userInfo) {
  const info = userInfo || {}
  const nickname = (info.nickname || '').trim()

  if (!info._id) {
    return { text: '未登录', canSetNickname: false }
  }
  if (nickname) {
    return { text: nickname, canSetNickname: false }
  }
  return { text: '微信用户', canSetNickname: true }
}

/**
 * 统一处理 uniCloud 云存储 cloud:// fileID 转临时 https 链接，
 * 兼容 { url, fileID } 对象、数组与裸字符串，避免各页面重复写解析逻辑。
 */
export function extractFileId(media) {
  const item = Array.isArray(media) ? media[0] : media
  if (!item) return ''
  if (typeof item === 'string') return item.startsWith('cloud://') ? item : ''
  return typeof item.fileID === 'string' && item.fileID.startsWith('cloud://') ? item.fileID : ''
}

export async function resolveCloudUrls(mediaList, cacheMap = {}) {
  const fileIds = []
  for (const media of mediaList || []) {
    const id = extractFileId(media)
    if (id && !cacheMap[id]) fileIds.push(id)
  }
  const unique = [...new Set(fileIds)]
  if (!unique.length) return cacheMap
  try {
    const res = await uniCloud.getTempFileURL({ fileList: unique })
    const next = { ...cacheMap }
    ;(res.fileList || []).forEach((file, idx) => {
      const id = file?.fileID || unique[idx]
      if (id && file?.tempFileURL) next[id] = file.tempFileURL
    })
    return next
  } catch (e) {
    console.error('[media] getTempFileURL failed', e)
    return cacheMap
  }
}

export function pickMediaUrl(media, urlMap = {}) {
  const item = Array.isArray(media) ? media[0] : media
  if (!item) return ''
  if (typeof item === 'string') return urlMap[item] || item
  const key = item.fileID
  return (key && urlMap[key]) || item.url || item.path || ''
}

// H5 keyboard-first navigation helper for admin list & form views.
// Guards against firing single-key shortcuts while typing or when Command Palette is open.

const isEditableTarget = (target) => {
  if (!target || !target.tagName) return false;
  const tag = String(target.tagName).toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if (target.isContentEditable) return true;
  return false;
};

// 快捷键提示里的修饰键：Mac 显示 ⌘，其他平台显示 Ctrl
export const modKeyLabel = (() => {
  if (typeof navigator === 'undefined') return 'Ctrl';
  const platform = navigator.platform || navigator.userAgent || '';
  return /Mac|iPhone|iPad|iPod/i.test(platform) ? '⌘' : 'Ctrl';
})();

/**
 * Bind standard admin list keyboard shortcuts (H5 only).
 * Returns an unbind function; bind in onShow and unbind in onHide so a
 * hidden page left in the uni-app page stack cannot answer shortcuts.
 *
 * Supported keys:
 *  - '/'           : focus search input
 *  - 'j'/'ArrowDown': move active row down
 *  - 'k'/'ArrowUp'  : move active row up
 *  - 'Enter'       : open/edit active row
 *  - 'n'           : create new item
 *  - 'Cmd/Ctrl+Z'  : trigger undo callback (if available)
 *  - 'Cmd/Ctrl+S'  : trigger save callback (if available)
 *  - 'Escape'      : close dialog / blur search / clear active row
 */
export function bindAdminKeys(handlers = {}) {
  // #ifdef H5
  if (typeof window === 'undefined') return () => {};

  const onKeyDown = (e) => {
    if (e.defaultPrevented || window.__SPORT_CMD_PALETTE_OPEN__) return;

    const key = e.key;
    const mod = e.metaKey || e.ctrlKey;

    if (mod && key.toLowerCase() === 's' && handlers.onSave) {
      e.preventDefault();
      handlers.onSave(e);
      return;
    }

    if (key === 'Escape' && handlers.onEscape) {
      handlers.onEscape(e);
      return;
    }

    // 输入态交还浏览器原生行为（含 Ctrl/Cmd+Z 撤销文字）
    if (isEditableTarget(e.target)) return;

    if (mod && key.toLowerCase() === 'z' && !e.shiftKey && handlers.onUndo) {
      if (handlers.onUndo(e) === true) {
        e.preventDefault();
      }
      return;
    }

    if (mod || e.altKey) return;

    if (key === '/' && handlers.onSearchFocus) {
      e.preventDefault();
      handlers.onSearchFocus(e);
      return;
    }

    if ((key === 'j' || key === 'J' || key === 'ArrowDown') && handlers.onNextRow) {
      e.preventDefault();
      handlers.onNextRow(e);
      return;
    }

    if ((key === 'k' || key === 'K' || key === 'ArrowUp') && handlers.onPrevRow) {
      e.preventDefault();
      handlers.onPrevRow(e);
      return;
    }

    if (key === 'Enter' && handlers.onEnterRow) {
      if (handlers.onEnterRow(e) === true) {
        e.preventDefault();
      }
      return;
    }

    if ((key === 'n' || key === 'N') && handlers.onNew) {
      e.preventDefault();
      handlers.onNew(e);
      return;
    }

    if ((key === 'r' || key === 'R') && handlers.onRefresh) {
      e.preventDefault();
      handlers.onRefresh(e);
    }
  };

  window.addEventListener('keydown', onKeyDown);
  return () => window.removeEventListener('keydown', onKeyDown);
  // #endif
  return () => {};
}

export function focusSearchSelector(selector = '.uni-search input, input.uni-search') {
  // #ifdef H5
  if (typeof document === 'undefined') return;
  const el = document.querySelector(selector);
  if (el && typeof el.focus === 'function') {
    el.focus();
    if (typeof el.select === 'function') el.select();
  }
  // #endif
}

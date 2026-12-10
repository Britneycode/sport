<script>
	import uniIdPageInit from '@/uni_modules/uni-id-pages/init.js';
	export default {
		onLaunch: async function() {
			try {
				await uniIdPageInit()
			} catch (e) {
				console.error('[uni-id-pages] init failed', e)
			}
		},
		onShow: function() {
			console.log('App Show')
		},
		onHide: function() {
			console.log('App Hide')
		}
	}
</script>

<style>
	/* 全局设计系统 Token（依据 DESIGN.md：昼间高对比运动工具风） */
	page {
		--accent: #0f766e;
		--accent-dark: #115e59;
		--accent-soft: #f0fdfa;
		--blue: #0f766e;
		--blue-dark: #115e59;
		--blue-soft: #f0fdfa;
		--orange: #0f766e;
		--orange-soft: #f0fdfa;
		--ink: #18181b;
		--ink-secondary: #52525b;
		--muted: #71717a;
		--line: #e4e4e7;
		--surface: #ffffff;
		--well: #f1f3f5;
		--canvas: #f7f8fa;
		--success: #0f766e;
		--warn: #b45309;
		--warn-soft: #fffbeb;
		--error: #dc2626;
		--error-soft: #fef2f2;
		--dark-canvas: #111315;
		--dark-surface: #1a1d21;
		--dark-ink: #f4f4f5;
		--dark-muted: #a1a1aa;
		--dark-line: #27272a;
		--dark-accent: #2dd4bf;
		--radius: 16rpx;
		font-family: 'DM Sans', 'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', -apple-system, BlinkMacSystemFont, sans-serif;
		color: var(--ink);
		background: var(--canvas);
		font-size: 28rpx;
		line-height: 1.6;
	}

	page,
	view,
	text,
	image,
	button,
	input,
	textarea,
	scroll-view,
	swiper,
	swiper-item,
	picker,
	form,
	label,
	navigator {
		box-sizing: border-box;
	}

	image {
		display: block;
	}

	.tabular {
		font-variant-numeric: tabular-nums;
	}

	.icon {
		display: inline-block;
		width: 36rpx;
		height: 36rpx;
		flex-shrink: 0;
		vertical-align: middle;
	}

	.section-title {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 24rpx;
	}
	.section-title .title-lg {
		font-size: 34rpx;
		font-weight: 600;
		letter-spacing: -0.01em;
		color: var(--ink);
	}
	.section-title .text-action {
		color: var(--accent);
		font-size: 26rpx;
		font-weight: 600;
		display: inline-flex;
		align-items: center;
		gap: 6rpx;
	}

	.title-md {
		font-size: 28rpx;
		font-weight: 600;
		color: var(--ink);
	}
	.meta {
		color: var(--ink-secondary);
		font-size: 26rpx;
	}

	.progress-track {
		height: 8rpx;
		border-radius: 4rpx;
		overflow: hidden;
		background: var(--well);
	}
	.progress-fill {
		height: 100%;
		border-radius: 4rpx;
		background: var(--accent);
		transition: width 220ms cubic-bezier(0.22, 1, 0.36, 1);
	}

	.btn-primary {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 12rpx;
		min-height: 88rpx;
		padding: 0 40rpx;
		border-radius: var(--radius);
		background: var(--accent);
		color: #ffffff;
		font-size: 28rpx;
		font-weight: 600;
		transition: background-color 150ms cubic-bezier(0.22, 1, 0.36, 1), transform 100ms cubic-bezier(0.22, 1, 0.36, 1);
	}
	.btn-primary:active {
		transform: scale(0.98);
		background: var(--accent-dark);
	}
	.btn-orange {
		background: var(--accent);
	}

	.card {
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		overflow: hidden;
	}
</style>

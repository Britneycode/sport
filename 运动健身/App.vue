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
	/* 全局主题变量 */
	page {
		--blue: #2161f5;
		--blue-dark: #1748bd;
		--blue-soft: #edf3ff;
		--orange: #ff7a1a;
		--orange-soft: #fff1e7;
		--ink: #14213d;
		--muted: #71809d;
		--line: #e8edf5;
		--surface: #ffffff;
		--canvas: #f6f8fc;
		--success: #21b77a;
		--shadow: 0 8px 32px rgba(28, 53, 105, 0.08);
		--radius: 16rpx;
		font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue', sans-serif;
		color: var(--ink);
		background: var(--canvas);
		font-size: 28rpx;
		line-height: 1.5;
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

	/* 图标通用样式 */
	.icon {
		display: inline-block;
		width: 36rpx;
		height: 36rpx;
		flex-shrink: 0;
		vertical-align: middle;
	}

	/* 通用 section title */
	.section-title {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 24rpx;
	}
	.section-title .title-lg {
		font-size: 38rpx;
		font-weight: 800;
		color: var(--ink);
	}
	.section-title .text-action {
		color: var(--blue);
		font-size: 24rpx;
		font-weight: 600;
		display: flex;
		align-items: center;
		gap: 4rpx;
	}

	.title-md {
		font-size: 28rpx;
		font-weight: 700;
		color: var(--ink);
	}
	.meta {
		color: var(--muted);
		font-size: 24rpx;
	}

	/* 进度条 */
	.progress-track {
		height: 12rpx;
		border-radius: 12rpx;
		overflow: hidden;
		background: rgba(113, 128, 157, 0.18);
	}
	.progress-fill {
		height: 100%;
		border-radius: 12rpx;
		background: var(--blue);
	}

	/* 渐变按钮 */
	.btn-primary {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 16rpx;
		padding: 26rpx 48rpx;
		border-radius: var(--radius);
		background: var(--blue);
		color: #fff;
		font-size: 28rpx;
		font-weight: 700;
		box-shadow: 0 16rpx 40rpx rgba(33, 97, 245, 0.28);
	}
	.btn-orange {
		background: var(--orange);
		box-shadow: 0 16rpx 40rpx rgba(255, 122, 26, 0.28);
	}

	/* 卡片通用 */
	.card {
		background: var(--surface);
		border: 1rpx solid var(--line);
		border-radius: var(--radius);
		overflow: hidden;
	}
</style>

import { useState, type ReactNode } from 'react'

type Tab = 'home' | 'courses' | 'records' | 'profile'
type IconName =
  | 'home'
  | 'play'
  | 'chart'
  | 'user'
  | 'search'
  | 'bell'
  | 'clock'
  | 'fire'
  | 'chevron'
  | 'arrow'
  | 'heart'
  | 'check'
  | 'calendar'
  | 'target'
  | 'bolt'
  | 'book'
  | 'settings'
  | 'help'
  | 'logout'
  | 'pause'

const photos = {
  hero: 'https://images.unsplash.com/photo-1778828450059-f39d5bbb01af?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=85&w=1400',
  strength:
    'https://images.unsplash.com/photo-1784798228092-659924b1a15b?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=900',
  stretch:
    'https://images.unsplash.com/photo-1675762647949-1b25f669a687?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=900',
  core: 'https://images.unsplash.com/photo-1778828494365-c798ff9cce2c?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=900',
  hiit: 'https://images.unsplash.com/photo-1608217002058-2e45c33b6c2c?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=900',
  profile:
    'https://images.unsplash.com/photo-1617286033750-ae0d935b15e0?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=600',
  coach:
    'https://images.unsplash.com/photo-1758521959295-38ef00565e7c?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=600',
}

const navItems: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'home', label: '首页', icon: 'home' },
  { id: 'courses', label: '课程库', icon: 'play' },
  { id: 'records', label: '训练记录', icon: 'chart' },
  { id: 'profile', label: '个人中心', icon: 'user' },
]

function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, ReactNode> = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
    play: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18.5Z" /><path d="m10 9 5 3-5 3Z" /></>,
    chart: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    fire: <path d="M13 3s1 4-2 6c-2-3-5-2-5-2s-3 5 0 10a7 7 0 0 0 12 0c3-6-2-10-2-10s0 4-3 5c1-5 0-9 0-9Z" />,
    chevron: <path d="m9 6 6 6-6 6" />,
    arrow: <path d="m15 18-6-6 6-6" />,
    heart: <path d="M20.8 5.8a5.5 5.5 0 0 0-7.8 0L12 6.9l-1.1-1.1a5.5 5.5 0 1 0-7.8 7.8L12 22l8.8-8.4a5.5 5.5 0 0 0 0-7.8Z" />,
    check: <path d="m5 12 4 4L19 6" />,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    target: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" /><path d="m15 9 6-6" /></>,
    bolt: <path d="m13 2-8 12h7l-1 8 8-12h-7Z" />,
    book: <><path d="M4 4h11a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3Z" /><path d="M18 20a3 3 0 0 0-3-3H4" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H3v-4h.2a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6 1.7 1.7 0 0 0 10 3V3h4v.2a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z" /></>,
    help: <><circle cx="12" cy="12" r="9" /><path d="M9.8 9a2.3 2.3 0 1 1 3.5 2c-1 .6-1.3 1-1.3 2M12 17h.01" /></>,
    logout: <><path d="M10 5H5v14h5M14 8l4 4-4 4M8 12h10" /></>,
    pause: <><path d="M9 7v10M15 7v10" /></>,
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

function Action({
  children,
  onClick,
  className = '',
  ariaLabel,
}: {
  children: ReactNode
  onClick?: () => void
  className?: string
  ariaLabel?: string
}) {
  return (
    <div
      className={`action ${className}`}
      role="button"
      tabIndex={0}
      aria-label={ariaLabel}
      onClick={onClick}
      onKeyDown={(event) => {
        if ((event.key === 'Enter' || event.key === ' ') && onClick) onClick()
      }}
    >
      {children}
    </div>
  )
}

function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <div className="section-title">
      <div className="title-lg">{title}</div>
      {action && <Action className="text-action" onClick={onAction}>{action}<Icon name="chevron" size={16} /></Action>}
    </div>
  )
}

function CourseCard({
  title,
  meta,
  image,
  level,
  onOpen,
}: {
  title: string
  meta: string
  image: string
  level: string
  onOpen: () => void
}) {
  return (
    <Action className="course-card" onClick={onOpen}>
      <div className="course-image">
        <img src={image} alt={`${title}课程封面`} />
        <div className="image-tag">{level}</div>
        <div className="play-orb"><Icon name="play" size={18} /></div>
      </div>
      <div className="course-copy">
        <div className="title-md">{title}</div>
        <div className="meta">{meta}</div>
      </div>
    </Action>
  )
}

function MiniChart() {
  return (
    <div className="mini-chart">
      {[42, 62, 48, 78, 66, 92, 74].map((value, index) => (
        <div className="bar-wrap" key={value + index}>
          <div className={`chart-bar bar-${index}`} style={{ height: `${value}%` }} />
          <div className="chart-label">{['一', '二', '三', '四', '五', '六', '日'][index]}</div>
        </div>
      ))}
    </div>
  )
}

function Home({ openCourses, openDetail }: { openCourses: () => void; openDetail: () => void }) {
  return (
    <>
      <div className="page-header">
        <div>
          <div className="eyebrow">6月18日 · 星期二</div>
          <div className="display-title">早上好，林晓</div>
          <div className="subtitle">今天也要保持热爱，动起来吧</div>
        </div>
        <Action className="icon-action notification" ariaLabel="查看通知"><Icon name="bell" /></Action>
      </div>

      <section className="hero-card">
        <img src={photos.hero} alt="蓝色灯光下的现代健身房与训练器械" />
        <div className="hero-overlay" />
        <div className="hero-content">
          <div className="hero-kicker">今日训练 · 第 3 天</div>
          <div className="hero-title">全身燃脂进阶</div>
          <div className="hero-meta"><Icon name="clock" size={16} /> 28 分钟 <span /> <Icon name="fire" size={16} /> 约 260 千卡</div>
          <Action className="primary-button hero-button" onClick={openDetail}><Icon name="play" size={18} /> 开始训练</Action>
        </div>
        <div className="hero-progress">
          <div className="progress-copy"><span>本周计划</span><strong>3 / 5</strong></div>
          <div className="progress-track"><div className="progress-fill progress-60" /></div>
        </div>
      </section>

      <div className="metrics-grid">
        <div className="metric-card">
          <div className="metric-icon blue"><Icon name="clock" /></div>
          <div><div className="metric-value">46<span>分钟</span></div><div className="meta">今日训练</div></div>
          <div className="trend">+12%</div>
        </div>
        <div className="metric-card">
          <div className="metric-icon orange"><Icon name="fire" /></div>
          <div><div className="metric-value">368<span>千卡</span></div><div className="meta">今日消耗</div></div>
          <div className="trend">+8%</div>
        </div>
        <div className="metric-card wide-metric">
          <div className="metric-icon light"><Icon name="bolt" /></div>
          <div><div className="metric-value">7<span>天</span></div><div className="meta">连续打卡</div></div>
          <div className="streak-dots">{[1,2,3,4,5,6,7].map((n) => <span key={n} className={n < 7 ? 'active' : ''} />)}</div>
        </div>
      </div>

      <div className="content-grid">
        <div className="content-column">
          <SectionTitle title="为你推荐" action="查看全部" onAction={openCourses} />
          <div className="course-grid">
            <CourseCard title="核心力量激活" meta="24 分钟 · 中等 · 4.9 分" image={photos.strength} level="核心塑形" onOpen={openDetail} />
            <CourseCard title="晨间舒展瑜伽" meta="18 分钟 · 初级 · 4.8 分" image={photos.stretch} level="柔韧恢复" onOpen={openDetail} />
          </div>
        </div>
        <div className="content-column">
          <SectionTitle title="本周活跃" action="详情" />
          <div className="chart-card">
            <div className="chart-head"><div><div className="metric-value">186<span>分钟</span></div><div className="meta">累计训练时长</div></div><div className="trend">较上周 +16%</div></div>
            <MiniChart />
          </div>
        </div>
      </div>
    </>
  )
}

const courses = [
  { title: '全身燃脂进阶', meta: '28 分钟 · 中等 · 4.9 分', image: photos.hero, level: '热门' },
  { title: '核心力量激活', meta: '24 分钟 · 中等 · 4.9 分', image: photos.strength, level: '核心塑形' },
  { title: '晨间舒展瑜伽', meta: '18 分钟 · 初级 · 4.8 分', image: photos.stretch, level: '柔韧恢复' },
  { title: '高效 HIIT 冲刺', meta: '20 分钟 · 进阶 · 4.7 分', image: photos.hiit, level: '高效燃脂' },
  { title: '背部线条雕刻', meta: '32 分钟 · 中等 · 4.8 分', image: photos.core, level: '力量训练' },
  { title: '下肢力量提升', meta: '36 分钟 · 进阶 · 4.9 分', image: photos.strength, level: '腿臀塑形' },
]

function Courses({ openDetail }: { openDetail: () => void }) {
  const [filter, setFilter] = useState('全部')
  return (
    <>
      <div className="page-header">
        <div><div className="display-title">课程库</div><div className="subtitle">专业课程，科学训练每一天</div></div>
      </div>
      <div className="search-box"><Icon name="search" size={18} /><span>搜索课程、教练或训练目标</span></div>
      <div className="filter-row">
        {['全部', '燃脂', '塑形', '增肌', '瑜伽', '拉伸'].map((item) => (
          <Action key={item} className={`filter-chip ${filter === item ? 'selected' : ''}`} onClick={() => setFilter(item)}>{item}</Action>
        ))}
      </div>
      <div className="library-head">
        <div><div className="title-lg">{filter === '全部' ? '全部课程' : `${filter}课程`}</div><div className="meta">共 48 节精品课程</div></div>
        <Action className="sort-action">综合排序 <Icon name="chevron" size={16} /></Action>
      </div>
      <div className="library-grid">
        {courses.map((course) => <CourseCard {...course} key={course.title} onOpen={openDetail} />)}
      </div>
    </>
  )
}

function Records() {
  const [checked, setChecked] = useState(false)
  return (
    <>
      <div className="page-header">
        <div><div className="display-title">训练记录</div><div className="subtitle">每一次坚持，都值得被记录</div></div>
        <Action className="icon-action" ariaLabel="日历"><Icon name="calendar" /></Action>
      </div>
      <div className="record-hero">
        <div>
          <div className="record-label">本月训练</div>
          <div className="record-number">12<span>次</span></div>
          <div className="record-comparison">比上月同期多 3 次</div>
        </div>
        <div className="ring"><div><strong>68%</strong><span>月目标</span></div></div>
      </div>
      <div className="stats-four">
        <div><strong>286</strong><span>训练分钟</span></div>
        <div><strong>2,460</strong><span>消耗千卡</span></div>
        <div><strong>7</strong><span>最长连续</span></div>
        <div><strong>4.8</strong><span>平均评分</span></div>
      </div>
      <SectionTitle title="六月打卡" action="2025年6月" />
      <div className="calendar-card">
        <div className="week-row">{['一','二','三','四','五','六','日'].map((day) => <span key={day}>{day}</span>)}</div>
        <div className="date-grid">
          {[...Array(30)].map((_, index) => {
            const n = index + 1
            const done = [2,3,5,7,9,10,12,14,15,17].includes(n)
            return <div key={n} className={`date-cell ${done ? 'done' : ''} ${n === 18 ? 'today' : ''}`}><span>{n}</span>{done && <Icon name="check" size={12} />}</div>
          })}
        </div>
      </div>
      <SectionTitle title="最近训练" action="查看全部" />
      <div className="timeline">
        {[
          ['今天 07:30', '核心力量激活', '24 分钟 · 186 千卡', photos.strength],
          ['6月17日 19:20', '晨间舒展瑜伽', '18 分钟 · 92 千卡', photos.stretch],
          ['6月15日 18:45', '高效 HIIT 冲刺', '20 分钟 · 214 千卡', photos.hiit],
        ].map((item) => <div className="record-item" key={item[0]}><img src={item[3]} alt="" /><div className="record-item-copy"><div className="meta">{item[0]}</div><div className="title-md">{item[1]}</div><div className="meta">{item[2]}</div></div><div className="record-check"><Icon name="check" size={16} /></div></div>)}
      </div>
      <Action className={`checkin-button ${checked ? 'checked' : ''}`} onClick={() => setChecked(!checked)}><Icon name="check" /> {checked ? '今日已打卡' : '完成今日打卡'}</Action>
    </>
  )
}

function Profile() {
  return (
    <>
      <div className="profile-banner">
        <div className="profile-top">
          <div className="avatar"><img src={photos.profile} alt="林晓的头像" /></div>
          <div>
            <div className="profile-name">林晓</div>
            <div className="profile-level">活力达人 Lv.8</div>
          </div>
          <Action className="icon-action profile-settings" ariaLabel="设置"><Icon name="settings" /></Action>
        </div>
        <div className="level-progress">
          <div className="progress-copy"><span>距 Lv.9 还需 380 经验</span><strong>1,620 / 2,000</strong></div>
          <div className="progress-track"><div className="progress-fill progress-80" /></div>
        </div>
      </div>
      <div className="profile-numbers">
        <div><strong>68</strong><span>累计训练</span></div><div><strong>24</strong><span>连续天数</span></div><div><strong>12.6k</strong><span>消耗千卡</span></div>
      </div>
      <div className="goal-card">
        <div className="goal-icon"><Icon name="target" /></div>
        <div className="goal-copy">
          <div className="title-md">我的训练目标</div>
          <div className="meta">每周训练 5 次 · 已完成 3 次</div>
          <div className="progress-track"><div className="progress-fill progress-60" /></div>
        </div>
        <Icon name="chevron" />
      </div>
      <div className="menu-card">
        {[
          ['book','我的收藏','12 节课程'],
          ['calendar','训练计划','燃脂进阶计划'],
          ['chart','身体数据','最近更新 2 天前'],
          ['bell','消息通知',''],
          ['help','帮助与反馈',''],
        ].map(([icon,label,value]) => <Action className="menu-row" key={label}><div className="menu-icon"><Icon name={icon as IconName} /></div><span>{label}</span><em>{value}</em><Icon name="chevron" size={18} /></Action>)}
      </div>
      <Action className="logout"><Icon name="logout" /> 退出登录</Action>
    </>
  )
}

function CourseDetail({ onBack }: { onBack: () => void }) {
  const [favorite, setFavorite] = useState(false)
  const [started, setStarted] = useState(false)
  return (
    <div className="detail-page">
      <div className="detail-hero">
        <img src={photos.hero} alt="全身燃脂进阶课程" />
        <div className="detail-shade" />
        <div className="detail-actions"><Action className="glass-action" onClick={onBack} ariaLabel="返回"><Icon name="arrow" /></Action><Action className={`glass-action ${favorite ? 'favorite' : ''}`} onClick={() => setFavorite(!favorite)} ariaLabel="收藏"><Icon name="heart" /></Action></div>
        <div className="detail-hero-copy"><div className="image-tag">燃脂进阶</div><div className="detail-title">全身燃脂进阶</div><div className="detail-subtitle">高效激活全身肌群，让每一分钟都充满力量</div></div>
      </div>
      <div className="detail-body">
        <div className="detail-main">
          <div className="detail-stats">
            <div><Icon name="clock" /><strong>28</strong><span>分钟</span></div>
            <div><Icon name="fire" /><strong>260</strong><span>千卡</span></div>
            <div><Icon name="bolt" /><strong>中等</strong><span>难度</span></div>
            <div><Icon name="play" /><strong>18.6k</strong><span>已练</span></div>
          </div>
          <section className="detail-section">
            <SectionTitle title="课程介绍" />
            <div className="body-copy">这是一套专为有基础的训练者设计的全身燃脂课程。通过高效间歇动作组合，提升心率并强化核心稳定性，帮助你在短时间内达到理想训练效果。</div>
            <div className="feature-row"><span><Icon name="check" size={16} /> 无需器械</span><span><Icon name="check" size={16} /> 居家可练</span><span><Icon name="check" size={16} /> 全程跟练</span></div>
          </section>
          <section className="detail-section">
            <SectionTitle title="课程安排" action="共 6 组" />
            <div className="lesson-list">
              {[
                ['01','动态热身','3 分钟','完成'],
                ['02','开合跳组合','4 分钟',''],
                ['03','深蹲提膝','5 分钟',''],
                ['04','核心登山跑','5 分钟',''],
                ['05','波比跳冲刺','6 分钟',''],
                ['06','舒缓拉伸','5 分钟',''],
              ].map((item, index) => <div className={`lesson-row ${index === 0 ? 'active' : ''}`} key={item[0]}><div className="lesson-index">{item[0]}</div><div><div className="title-md">{item[1]}</div><div className="meta">{item[2]}</div></div>{item[3] ? <div className="lesson-done"><Icon name="check" size={16} /></div> : <Icon name="play" size={18} />}</div>)}
            </div>
          </section>
        </div>
        <aside className="coach-card">
          <div className="coach-profile"><div className="coach-avatar"><img src={photos.coach} alt="穿着完整运动服的 Mia 教练" /></div><div><div className="title-md">Mia 教练</div><div className="meta">ACE 认证体能教练 · 6年经验</div></div></div>
          <div className="coach-quote">“保持动作标准，比盲目追求速度更重要。”</div>
          <div className="plan-note"><Icon name="calendar" /><div><strong>已加入「21天燃脂计划」</strong><span>今天是计划第 3 天</span></div></div>
        </aside>
      </div>
      <div className="detail-bottom">
        <div className="bottom-copy"><span>上次训练</span><strong>6月15日 · 完成 92%</strong></div>
        <Action className={`primary-button start-button ${started ? 'started' : ''}`} onClick={() => setStarted(!started)}><Icon name={started ? 'pause' : 'play'} /> {started ? '训练进行中' : '开始训练'}</Action>
      </div>
    </div>
  )
}

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('home')
  const [detailOpen, setDetailOpen] = useState(false)

  const changeTab = (tab: Tab) => {
    setActiveTab(tab)
    setDetailOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (detailOpen) return <CourseDetail onBack={() => setDetailOpen(false)} />

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><Icon name="bolt" /></div><div><strong>跃动</strong><span>MOVE FIT</span></div></div>
        <nav className="side-nav">
          {navItems.map((item) => <Action key={item.id} className={`nav-item ${activeTab === item.id ? 'active' : ''}`} onClick={() => changeTab(item.id)}><Icon name={item.icon} /><span>{item.label}</span></Action>)}
        </nav>
        <div className="side-plan">
          <div className="plan-symbol"><Icon name="target" /></div>
          <strong>本周目标</strong><span>再完成 2 次训练</span>
          <div className="progress-track"><div className="progress-fill progress-60" /></div>
        </div>
        <div className="side-user"><div className="tiny-avatar"><img src={photos.profile} alt="" /></div><div><strong>林晓</strong><span>活力达人 Lv.8</span></div><Icon name="chevron" size={16} /></div>
      </aside>
      <main className="main-content">
        {activeTab === 'home' && <Home openCourses={() => changeTab('courses')} openDetail={() => setDetailOpen(true)} />}
        {activeTab === 'courses' && <Courses openDetail={() => setDetailOpen(true)} />}
        {activeTab === 'records' && <Records />}
        {activeTab === 'profile' && <Profile />}
      </main>
      <nav className="bottom-nav">
        {navItems.map((item) => <Action key={item.id} className={`bottom-item ${activeTab === item.id ? 'active' : ''}`} onClick={() => changeTab(item.id)}><Icon name={item.icon} /><span>{item.label}</span></Action>)}
      </nav>
    </div>
  )
}

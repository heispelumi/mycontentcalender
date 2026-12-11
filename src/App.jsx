import { useMemo, useRef, useState } from 'react'
import useLocalStorage from './useLocalStorage.js'
import { PlatformLogo, PlatformBadge } from './PlatformLogo.jsx'
import { Icon } from './Icon.jsx'
import FocusTimer, { IDLE_TIMER, formatMinutes } from './FocusTimer.jsx'
import {
  WeekHistory, ResolveOverdueModal, UrgencyBanner, getUrgency, WeeklyReviewModal, pendingReviewWeek,
} from './AccountabilityTools.jsx'
import {
  STATUSES, DEFAULT_PLATFORMS, todayKey, toKey, fromKey, addDays, startOfWeek,
  formatNice, uid, isOverdue, isAtRisk, setTrackingStart, daysBetween, DEFAULT_START, postedInWeek, computeStreak, platformColor, platformInitial,
} from './utils.js'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const NAV = [
  { id: 'calendar', label: 'Calendar' },
  { id: 'list', label: 'All posts' },
  { id: 'settings', label: 'Settings' },
]

const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export default function App() {
  const [posts, setPosts] = useLocalStorage('cc.posts', [])
  const [settings, setSettings] = useLocalStorage('cc.settings', {
    weeklyGoal: 3,
    platforms: DEFAULT_PLATFORMS,
    startDate: DEFAULT_START,
  })
  const startDate = settings.startDate || DEFAULT_START
  setTrackingStart(startDate)
  const [reviews, setReviews] = useLocalStorage('cc.reviews', [])
  const [sessions, setSessions] = useLocalStorage('cc.sessions', [])
  const [timer, setTimer] = useLocalStorage('cc.timer', IDLE_TIMER)
  const [view, setView] = useState('calendar')
  const [editing, setEditing] = useState(null) // post object or null

  // Moving an unpublished post to a later date counts as pushing it back.
  const withPush = (old, next) =>
    old && next.date > old.date && old.status !== 'posted' && old.status !== 'skipped'
      ? { ...next, pushed: (old.pushed || 0) + 1 }
      : next

  const savePost = (post) => {
    setPosts((prev) => {
      const old = prev.find((p) => p.id === post.id)
      return old ? prev.map((p) => (p.id === post.id ? withPush(old, post) : p)) : [...prev, post]
    })
    setEditing(null)
  }
  const movePost = (id, date) =>
    setPosts((prev) => prev.map((p) => (p.id === id ? withPush(p, { ...p, date }) : p)))
  const deletePost = (id) => {
    setPosts((prev) => prev.filter((p) => p.id !== id))
    setEditing(null)
  }
  const updatePost = (id, patch) =>
    setPosts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)))

  const planning = todayKey() < startDate
  const reviewWeek = planning ? null : pendingReviewWeek(reviews)
  const hasOverdue = !planning && posts.some(isOverdue)
  const urgency = getUrgency(posts, settings.weeklyGoal, startDate)

  const newPost = (date = todayKey()) =>
    setEditing({
      id: uid(), title: '', date, platform: settings.platforms[0] || '',
      status: 'idea', caption: '', notes: '', isNew: true,
    })

  return (
    <div className={`layout urgency-${urgency.level}`}>
      <header className="sitebar">
        <div className="sitebar-inner">
          <div className="brand" onClick={() => setView('calendar')}>
            <span className="brand-main">Content</span>
            <span className="brand-script">calendar</span>
          </div>
          <nav className="nav">
            {NAV.map((n) => (
              <button key={n.id} className={view === n.id ? 'active' : ''} onClick={() => setView(n.id)}>
                {n.label}
              </button>
            ))}
          </nav>
          <button className="primary with-icon" onClick={() => newPost(todayKey() < startDate ? startDate : todayKey())}><Icon name="plus" size={18} />New post</button>
        </div>
      </header>

      <main className="main">
      <header className="hero">
        <p className="eyebrow">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        <h1>{todayKey() < startDate
          ? <>{greeting()}. You start posting on {fromKey(startDate).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}. Let’s plan ahead.</>
          : <>{greeting()}. Let’s stay consistent, one post at a time.</>}</h1>
      </header>

      <UrgencyBanner urgency={urgency} posts={posts} />

      <Accountability posts={posts} goal={settings.weeklyGoal} startDate={startDate} reviews={reviews} onMarkPosted={(id) => updatePost(id, { status: 'posted' })} onOpen={setEditing} />

      {view === 'calendar' && (
        <CalendarView posts={posts} startDate={startDate} platforms={settings.platforms} onAdd={newPost} onOpen={setEditing} onMove={movePost} />
      )}
      {view === 'list' && (
        <ListView posts={posts} platforms={settings.platforms} onOpen={setEditing} onStatus={(id, status) => updatePost(id, { status })} />
      )}
      {view === 'settings' && (
        <SettingsView settings={settings} setSettings={setSettings} posts={posts} setPosts={setPosts} />
      )}

      </main>

      {hasOverdue && (
        <ResolveOverdueModal
          posts={posts}
          onResolve={(id, patch, isPush) =>
            setPosts((prev) => prev.map((p) => (p.id === id ? (isPush ? withPush(p, { ...p, ...patch }) : { ...p, ...patch }) : p)))}
        />
      )}
      {!hasOverdue && reviewWeek && (
        <WeeklyReviewModal
          week={reviewWeek}
          posts={posts}
          goal={settings.weeklyGoal}
          onSave={(review) => setReviews((prev) => [...prev, review])}
          onPlanNext={() => setView('calendar')}
        />
      )}

      {editing && (
        <PostModal
          post={editing}
          platforms={settings.platforms}
          onSave={savePost}
          onDelete={deletePost}
          onClose={() => setEditing(null)}
          minutesSpent={sessions.filter((x) => x.postId === editing.id).reduce((n, x) => n + x.minutes, 0)}
          onFocus={editing.isNew ? null : () => {
            setEditing(null)
            if (!timer.endAt) setTimer({ ...timer, postId: editing.id, open: true, justFinished: false })
            else setTimer({ ...timer, open: true })
          }}
        />
      )}

      <FocusTimer
        timer={timer}
        setTimer={setTimer}
        posts={posts}
        sessions={sessions}
        onLog={(session) => setSessions((prev) => [...prev, session])}
      />
    </div>
  )
}

/* ---------------- Goal ring ---------------- */

function GoalRing({ posts, goal, startDate }) {
  if (todayKey() < startDate) {
    const days = daysBetween(todayKey(), startDate)
    return (
      <div className="goal-ring countdown">
        <strong className="count">{days}</strong>
        <span>day{days === 1 ? '' : 's'} until</span>
        <p>you start posting</p>
      </div>
    )
  }
  const done = postedInWeek(posts, startOfWeek(new Date()))
  const pct = goal ? Math.min(1, done / goal) : 0
  const r = 42
  const c = 2 * Math.PI * r
  return (
    <div className="goal-ring">
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r={r} className="ring-bg" />
        <circle
          cx="50" cy="50" r={r}
          className={`ring-fg ${pct >= 1 ? 'done' : ''}`}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
        />
      </svg>
      <div className="ring-label">
        <strong>{done}/{goal}</strong>
        <span>this week</span>
      </div>
      <p>{pct >= 1 ? 'Goal reached' : `${Math.max(0, goal - done)} to go`}</p>
    </div>
  )
}

/* ---------------- Accountability panel ---------------- */

function Accountability({ posts, goal, startDate, reviews, onMarkPosted, onOpen }) {
  const today = todayKey()
  const planning = today < startDate
  const weekStart = startOfWeek(new Date())
  const doneThisWeek = postedInWeek(posts, weekStart)
  const streak = computeStreak(posts, goal)
  const overdue = posts.filter(isOverdue).sort((a, b) => a.date.localeCompare(b.date))
  const dueToday = posts.filter((p) => p.date === today && p.status !== 'posted')
  const past = posts.filter((p) => p.date <= today && p.date >= startDate)
  const rate = past.length ? Math.round((past.filter((p) => p.status === 'posted').length / past.length) * 100) : 0
  const pct = goal ? Math.min(100, Math.round((doneThisWeek / goal) * 100)) : 0
  const daysLeft = 6 - new Date().getDay()
  const atRisk = posts.filter((p) => isAtRisk(p)).sort((a, b) => a.date.localeCompare(b.date))
  const monthPrefix = today.slice(0, 7)
  const pushedThisMonth = posts.filter((p) => p.date.startsWith(monthPrefix)).reduce((n, p) => n + (p.pushed || 0), 0)
  const lastReview = reviews[reviews.length - 1]

  // Planning-mode numbers: the first 4 weeks after launch
  const launchEnd = toKey(addDays(fromKey(startDate), 27))
  const launchPosts = posts.filter((p) => p.date >= startDate && p.date <= launchEnd)
  const launchTarget = goal * 4
  const readyCount = launchPosts.filter((p) => p.status === 'ready').length
  const draftingCount = launchPosts.filter((p) => p.status === 'drafting').length
  const firstWeekEnd = toKey(addDays(startOfWeek(fromKey(startDate)), 6))
  const firstWeek = posts.filter((p) => p.date >= startDate && p.date <= firstWeekEnd).length
  const ideas = posts.filter((p) => p.status === 'idea').length
  const planPct = launchTarget ? Math.min(100, Math.round((launchPosts.length / launchTarget) * 100)) : 0

  let message, tone = ''
  if (planning) {
    if (firstWeek < goal) message = `Plan your first week: ${firstWeek} of ${goal} posts scheduled between ${formatNice(startDate)} and ${formatNice(firstWeekEnd)}.`
    else if (launchPosts.length < launchTarget) message = `First week is planned. Keep going: ${launchTarget - launchPosts.length} more posts to fill your first four weeks.`
    else { message = 'Your first four weeks are fully planned. Now get them drafted and ready.'; tone = 'good' }
  } else if (goal && doneThisWeek >= goal) { message = 'Weekly goal reached. Keep the momentum going.'; tone = 'good' }
  else if (overdue.length) { message = `You have ${overdue.length} overdue post${overdue.length > 1 ? 's' : ''}. Post it or reschedule it.`; tone = 'warn' }
  else if (goal) message = `${goal - doneThisWeek} more to reach your goal, ${daysLeft} day${daysLeft === 1 ? '' : 's'} left this week.`

  return (
    <section className="accountability">
      <h2 className="section-title">{planning ? 'Launch planning' : 'Your accountability'}</h2>
      <div className="acc-grid">
        <GoalRing posts={posts} goal={goal} startDate={startDate} />
        {planning ? (
          <div className="stats">
            <Stat icon="calendar" label="Planned for first 4 weeks" value={launchPosts.length} suffix={` / ${launchTarget}`} pct={planPct} />
            <Stat icon="check" label="Ready to publish" value={readyCount} />
            <Stat icon="edit" label="In drafting" value={draftingCount} />
            <Stat icon="bulb" label="Ideas in backlog" value={ideas} />
          </div>
        ) : (
          <div className="stats six">
            <Stat icon="trend" label="Posted this week" value={doneThisWeek} suffix={` / ${goal}`} pct={pct} />
            <Stat icon="flame" label="Week streak" value={streak} suffix={` week${streak === 1 ? '' : 's'}`} />
            <Stat icon={overdue.length ? 'clock' : 'check'} label="Overdue" value={overdue.length} danger={overdue.length > 0} />
            <Stat icon="target" label="Follow-through" value={rate} suffix="%" />
            <Stat icon="alert" label="At risk (due in 2 days, not ready)" value={atRisk.length} warn={atRisk.length > 0} />
            <Stat icon="arrowRight" label="Pushed back this month" value={pushedThisMonth} warn={pushedThisMonth >= 3} />
          </div>
        )}
      </div>
      {!planning && <WeekHistory posts={posts} goal={goal} reviews={reviews} />}
      {lastReview?.focus && !planning && (
        <p className="focus-reminder"><strong>Your focus this week:</strong> {lastReview.focus}</p>
      )}
      {message && <p className={`nudge ${tone}`}>{message}</p>}

      {(dueToday.length > 0 || overdue.length > 0 || atRisk.length > 0) && (
        <div className="todo">
          {[...overdue, ...dueToday, ...atRisk.filter((p) => p.date !== today)].map((p) => (
            <div key={p.id} className={`todo-item ${isOverdue(p) ? 'overdue' : isAtRisk(p) ? 'at-risk' : ''}`}>
              <span className="todo-date">{p.date === today ? 'Today' : formatNice(p.date)}</span>
              {isAtRisk(p) && <span className="tag-risk">{p.status === 'idea' ? 'still an idea' : 'still drafting'}</span>}
              <button className="link" onClick={() => onOpen(p)}>{p.title || 'Untitled'}</button>
              <PlatformPill name={p.platform} />
              <button className="small success with-icon" onClick={() => onMarkPosted(p.id)}><Icon name="check" size={15} />Posted</button>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function Stat({ icon, label, value, suffix, pct, danger, warn }) {
  return (
    <div className={`stat ${danger ? 'danger' : ''} ${warn ? 'warn' : ''}`}>
      <div className="stat-icon"><Icon name={icon} /></div>
      <div>
        <span className="label">{label}</span>
        <span className="value">{value}{suffix && <small>{suffix}</small>}</span>
        {pct !== undefined && <div className="bar"><div style={{ width: `${pct}%` }} className={pct >= 100 ? 'full' : ''} /></div>}
      </div>
    </div>
  )
}

/* ---------------- Calendar ---------------- */

function CalendarView({ posts, platforms, startDate, onAdd, onOpen, onMove }) {
  const [cursor, setCursor] = useState(() => {
    const d = todayKey() < startDate ? fromKey(startDate) : new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [dragOver, setDragOver] = useState(null)

  const days = useMemo(() => {
    const first = addDays(cursor, -cursor.getDay()) // Sunday-start
    const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate()
    const cells = Math.ceil((cursor.getDay() + daysInMonth) / 7) * 7
    return Array.from({ length: cells }, (_, i) => addDays(first, i))
  }, [cursor])

  const byDate = useMemo(() => {
    const map = {}
    posts.forEach((p) => (map[p.date] ||= []).push(p))
    return map
  }, [posts])

  const monthPrefix = toKey(cursor).slice(0, 7)
  const monthPosts = posts.filter((p) => p.date.startsWith(monthPrefix))
  const legendPlatforms = [...new Set([...platforms, ...monthPosts.map((p) => p.platform)])]

  const today = todayKey()
  const shift = (n) => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + n, 1))

  return (
    <section className="calendar">
      <div className="cal-header">
        <span className="year-pill">{cursor.getFullYear()}</span>
        <h2 className="month">{cursor.toLocaleDateString(undefined, { month: 'long' })}</h2>
        <div className="cal-nav">
          <button className="icon" onClick={() => shift(-1)} aria-label="Previous month">‹</button>
          <button className="ghost" onClick={() => { const d = new Date(); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)) }}>Today</button>
          {todayKey() < startDate && (
            <button className="ghost" onClick={() => { const d = fromKey(startDate); setCursor(new Date(d.getFullYear(), d.getMonth(), 1)) }}>Start date</button>
          )}
          <button className="icon" onClick={() => shift(1)} aria-label="Next month">›</button>
        </div>
        <span className="spacer" />
        <div className="cal-title">
          <strong>Monthly Social Media</strong>
          <span>Content Calendar</span>
        </div>
      </div>

      <div className="grid">
        {WEEKDAYS.map((d) => <div key={d} className="weekday"><span className="full">{d}</span><span className="short">{d.slice(0, 3)}</span></div>)}
        {days.map((d) => {
          const key = toKey(d)
          const inMonth = d.getMonth() === cursor.getMonth()
          const list = byDate[key] || []
          const dayPlatforms = [...new Set(list.map((p) => p.platform))]
          return (
            <div
              key={key}
              className={`day ${inMonth ? '' : 'muted'} ${key === today ? 'today' : ''} ${key === startDate ? 'launch' : ''} ${dragOver === key ? 'dragover' : ''}`}
              onDoubleClick={() => onAdd(key)}
              onDragOver={(e) => { e.preventDefault(); setDragOver(key) }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(e) => { e.preventDefault(); setDragOver(null); onMove(e.dataTransfer.getData('text/plain'), key) }}
            >
              <div className="day-top">
                <span className="num">{d.getDate()}{key === startDate && <span className="launch-tag">Day 1</span>}</span>
                <div className="badges">
                  {dayPlatforms.slice(0, 3).map((pl) => (
                    <PlatformBadge key={pl} name={pl} />
                  ))}
                </div>
              </div>
              <ul className="day-posts">
                {list.map((p) => (
                  <li
                    key={p.id}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', p.id)}
                    onClick={() => onOpen(p)}
                    className={`status-${p.status} ${isOverdue(p) ? 'overdue' : ''} ${isAtRisk(p) ? 'at-risk' : ''}`}
                    style={{ '--pc': platformColor(p.platform) }}
                    title={`${p.title} — ${p.platform} (${p.status})${isOverdue(p) ? ' — OVERDUE' : ''}${isAtRisk(p) ? ' — AT RISK' : ''}${p.pushed ? ` — pushed back ${p.pushed}x` : ''}`}
                  >
                    <PlatformLogo name={p.platform} size={12} className="bullet-logo" />
                    <span className="t">{p.title || 'Untitled'}</span>
                    {p.status === 'posted' ? <span className="mark"><Icon name="check" size={12} /></span> : isOverdue(p) ? <span className="mark">!</span> : <i className={`sdot status-${p.status}`} />}
                  </li>
                ))}
              </ul>
              <button className="add" title="Add post" onClick={(e) => { e.stopPropagation(); onAdd(key) }}>+</button>
            </div>
          )
        })}
      </div>

      <div className="cal-footer">
        <div className="footer-block platforms-block">
          <h3>Platforms</h3>
          <div className="platform-legend">
            {legendPlatforms.map((pl) => {
              const count = monthPosts.filter((p) => p.platform === pl).length
              return (
                <div key={pl} className="plat" style={{ '--pc': platformColor(pl) }}>
                  <PlatformBadge name={pl} size={40} />
                  <div>
                    <strong>{pl}</strong>
                    <span>{count} post{count === 1 ? '' : 's'} this month</span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
        <div className="footer-block status-block">
          <h3>Status</h3>
          <ul className="status-legend">
            {STATUSES.filter((s) => s.id !== 'posted').map((s) => <li key={s.id}><i className={`sdot status-${s.id}`} />{s.label}</li>)}
            <li><span className="mark ok"><Icon name="check" size={13} /></span>Posted</li>
            <li><span className="mark bad">!</span>Overdue</li>
            <li className="hint">Click + to add · drag to reschedule</li>
          </ul>
        </div>
      </div>
    </section>
  )
}

/* ---------------- List ---------------- */

function ListView({ posts, platforms, onOpen, onStatus }) {
  const [status, setStatus] = useState('all')
  const [platform, setPlatform] = useState('all')
  const [q, setQ] = useState('')
  const [showPast, setShowPast] = useState(false)

  const today = todayKey()
  const filtered = posts
    .filter((p) => status === 'all' || p.status === status)
    .filter((p) => platform === 'all' || p.platform === platform)
    .filter((p) => !q || `${p.title} ${p.caption} ${p.notes}`.toLowerCase().includes(q.toLowerCase()))
    .filter((p) => showPast || p.date >= today || isOverdue(p))
    .sort((a, b) => a.date.localeCompare(b.date))

  return (
    <section className="list">
      <div className="filters">
        <input placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All statuses</option>
          {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <select value={platform} onChange={(e) => setPlatform(e.target.value)}>
          <option value="all">All platforms</option>
          {platforms.map((p) => <option key={p}>{p}</option>)}
        </select>
        <label className="check"><input type="checkbox" checked={showPast} onChange={(e) => setShowPast(e.target.checked)} /> Show past posted</label>
      </div>
      {filtered.length === 0 && <p className="empty">No posts here yet. Hit “+ New post” to plan one.</p>}
      <table>
        <tbody>
          {filtered.map((p) => (
            <tr key={p.id} className={isOverdue(p) ? 'overdue' : ''}>
              <td className="nowrap">
                {formatNice(p.date)}
                {isOverdue(p) && <span className="tag-overdue">overdue</span>}
                {isAtRisk(p) && <span className="tag-risk">at risk</span>}
                {p.late && <span className="tag-muted">posted late</span>}
                {p.pushed > 0 && <span className="tag-muted">pushed {p.pushed}x</span>}
              </td>
              <td><button className="link" onClick={() => onOpen(p)}>{p.title || 'Untitled'}</button></td>
              <td><PlatformPill name={p.platform} /></td>
              <td>
                <select className={`status-select status-${p.status}`} value={p.status} onChange={(e) => onStatus(p.id, e.target.value)}>
                  {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

/* ---------------- Settings ---------------- */

function SettingsView({ settings, setSettings, posts, setPosts }) {
  const [newPlatform, setNewPlatform] = useState('')
  const fileRef = useRef()

  const exportData = () => {
    const blob = new Blob([JSON.stringify({ posts, settings }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `content-calendar-backup-${todayKey()}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const importData = (e) => {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result)
        if (!Array.isArray(data.posts)) throw new Error()
        if (confirm(`Replace your current ${posts.length} posts with ${data.posts.length} from the backup?`)) {
          setPosts(data.posts)
          if (data.settings) setSettings(data.settings)
        }
      } catch {
        alert('That file is not a valid backup.')
      }
      e.target.value = ''
    }
    reader.readAsText(file)
  }

  const addPlatform = () => {
    const name = newPlatform.trim()
    if (!name || settings.platforms.includes(name)) return
    setSettings({ ...settings, platforms: [...settings.platforms, name] })
    setNewPlatform('')
  }

  return (
    <section className="settings">
      <div className="card">
        <h3>Posting start date</h3>
        <p>The day you start publishing. Before this date you’re in planning mode: nothing counts as overdue and streaks start from here.</p>
        <input
          type="date" value={settings.startDate || DEFAULT_START}
          onChange={(e) => e.target.value && setSettings({ ...settings, startDate: e.target.value })}
        />
      </div>

      <div className="card">
        <h3>Weekly goal</h3>
        <p>How many posts do you commit to publishing each week?</p>
        <input
          type="number" min="0" max="50" value={settings.weeklyGoal}
          onChange={(e) => setSettings({ ...settings, weeklyGoal: Math.max(0, Number(e.target.value)) })}
        />
      </div>

      <div className="card">
        <h3>Platforms</h3>
        <div className="platforms">
          {settings.platforms.map((p) => (
            <span key={p} className="pill removable" style={{ '--pc': platformColor(p) }}>
              <PlatformLogo name={p} size={14} />
              {p}
              <button onClick={() => setSettings({ ...settings, platforms: settings.platforms.filter((x) => x !== p) })}>×</button>
            </span>
          ))}
        </div>
        <div className="row">
          <input placeholder="Add platform…" value={newPlatform} onChange={(e) => setNewPlatform(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addPlatform()} />
          <button onClick={addPlatform}>Add</button>
        </div>
      </div>

      <div className="card">
        <h3>Backup</h3>
        <p>Your data lives only in this browser. Export a backup now and then so you never lose it.</p>
        <div className="row">
          <button className="with-icon" onClick={exportData}><Icon name="down" size={16} />Export backup</button>
          <button className="with-icon" onClick={() => fileRef.current.click()}><Icon name="up" size={16} />Import backup</button>
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={importData} />
        </div>
      </div>
    </section>
  )
}

/* ---------------- Modal ---------------- */

function PostModal({ post, platforms, onSave, onDelete, onClose, minutesSpent, onFocus }) {
  const [form, setForm] = useState(post)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const submit = (e) => {
    e.preventDefault()
    const { isNew, ...clean } = form
    onSave({ ...clean, title: clean.title.trim() || 'Untitled' })
  }

  const platformOptions = platforms.includes(form.platform) || !form.platform ? platforms : [...platforms, form.platform]

  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" onSubmit={submit}>
        <div className="modal-title-row">
          <h2>{post.isNew ? 'New post' : 'Edit post'}</h2>
          {onFocus && (
            <button type="button" className="small with-icon" onClick={onFocus}>
              <Icon name="clock" size={15} />Focus on this post
            </button>
          )}
        </div>
        {!post.isNew && <p className="time-spent">Time spent so far: <strong>{formatMinutes(minutesSpent)}</strong></p>}
        <label>Title<input autoFocus value={form.title} onChange={set('title')} placeholder="e.g. 5 tips for…" /></label>
        <div className="row">
          <label>Date<input type="date" required value={form.date} onChange={set('date')} /></label>
          <label>Platform
            <select value={form.platform} onChange={set('platform')}>
              {platformOptions.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
        </div>
        <label>Status
          <div className="status-pick">
            {STATUSES.map((s) => (
              <button type="button" key={s.id} className={`status-${s.id} ${form.status === s.id ? 'picked' : ''}`} onClick={() => setForm({ ...form, status: s.id })}>
                {s.label}
              </button>
            ))}
          </div>
        </label>
        <label>Caption / script<textarea rows="4" value={form.caption} onChange={set('caption')} /></label>
        <label>Notes<textarea rows="2" value={form.notes} onChange={set('notes')} placeholder="Hashtags, links, assets needed…" /></label>
        <div className="modal-actions">
          {!post.isNew && (
            <button type="button" className="danger" onClick={() => confirm('Delete this post?') && onDelete(post.id)}>Delete</button>
          )}
          <span className="spacer" />
          <button type="button" className="ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="primary">Save</button>
        </div>
      </form>
    </div>
  )
}

function PlatformPill({ name }) {
  return (
    <span className="pill" style={{ '--pc': platformColor(name) }}>
      <PlatformLogo name={name} size={13} />{name}
    </span>
  )
}

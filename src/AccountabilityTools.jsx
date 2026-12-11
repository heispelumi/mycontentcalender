import { useEffect, useState } from 'react'
import { Icon } from './Icon.jsx'
import { PlatformLogo } from './PlatformLogo.jsx'
import {
  todayKey, toKey, addDays, formatNice, isOverdue, trackedWeeks, weekSummary, startOfWeek,
} from './utils.js'

/* ---------- Commitment ---------- */

export function CommitmentCard({ commitment, onSave }) {
  const [editing, setEditing] = useState(!commitment)
  const [text, setText] = useState(commitment || '')

  if (editing) {
    return (
      <div className="commitment editing">
        <label>
          <span className="commit-label">Why are you doing this? Write it down. You’ll see it every time you open this app.</span>
          <textarea
            rows="2" value={text} onChange={(e) => setText(e.target.value)}
            placeholder="e.g. I’m posting 3 times a week so clients can find me and see my work, instead of waiting for referrals."
          />
        </label>
        <div className="row-end">
          {commitment && <button className="ghost" onClick={() => { setText(commitment); setEditing(false) }}>Cancel</button>}
          <button className="primary" disabled={!text.trim()} onClick={() => { onSave(text.trim()); setEditing(false) }}>Commit to this</button>
        </div>
      </div>
    )
  }
  return (
    <div className="commitment">
      <Icon name="quote" size={22} />
      <p>{commitment}</p>
      <button className="link" onClick={() => setEditing(true)}>Edit</button>
    </div>
  )
}

/* ---------- Week history strip ---------- */

export function WeekHistory({ posts, goal, reviews }) {
  const weeks = trackedWeeks().slice(-10)
  if (!weeks.length) return null
  const current = toKey(startOfWeek(new Date()))
  const max = Math.max(goal, ...weeks.map((w) => weekSummary(posts, w, goal).posted), 1)

  return (
    <div className="history">
      <div className="history-head">
        <h3>Week by week</h3>
        <span>{weeks.filter((w) => toKey(w) !== current && weekSummary(posts, w, goal).hit).length} of {weeks.filter((w) => toKey(w) !== current).length} finished weeks hit</span>
      </div>
      <div className="bars">
        {weeks.map((w) => {
          const s = weekSummary(posts, w, goal)
          const isCurrent = s.weekStart === current
          const review = reviews.find((r) => r.weekStart === s.weekStart)
          const state = isCurrent ? 'current' : s.hit ? 'hit' : 'miss'
          return (
            <div key={s.weekStart} className={`bar-col ${state}`} title={`${formatNice(s.weekStart)}: ${s.posted}/${goal} posted${review?.blocker ? ` — “${review.blocker}”` : ''}`}>
              <span className="bar-num">{s.posted}</span>
              <div className="bar-track">
                <div className="bar-goal" style={{ bottom: `${(goal / max) * 100}%` }} />
                <div className="bar-fill" style={{ height: `${(s.posted / max) * 100}%` }} />
              </div>
              <span className="bar-label">{w.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ---------- Overdue: must be resolved ---------- */

export function ResolveOverdueModal({ posts, onResolve }) {
  const overdue = posts.filter(isOverdue).sort((a, b) => a.date.localeCompare(b.date))
  const [mode, setMode] = useState({}) // id -> 'reschedule' | 'skip'
  const [values, setValues] = useState({})
  if (!overdue.length) return null

  const tomorrow = toKey(addDays(new Date(), 1))
  const set = (id, v) => setValues({ ...values, [id]: { ...values[id], ...v } })

  return (
    <div className="backdrop blocking">
      <div className="modal resolve">
        <div className="modal-icon danger"><Icon name="alert" size={24} /></div>
        <h2>{overdue.length} post{overdue.length > 1 ? 's' : ''} slipped</h2>
        <p className="modal-sub">Deal with {overdue.length > 1 ? 'these' : 'this'} before you plan anything new. Be honest with yourself.</p>

        {overdue.map((p) => {
          const m = mode[p.id]
          const v = values[p.id] || {}
          return (
            <div key={p.id} className="resolve-item">
              <div className="resolve-head">
                <PlatformLogo name={p.platform} size={16} />
                <strong>{p.title || 'Untitled'}</strong>
                <span className="resolve-date">was due {formatNice(p.date)}</span>
              </div>

              {!m && (
                <div className="resolve-actions">
                  <button className="small" onClick={() => onResolve(p.id, { status: 'posted' })}>I posted it on time</button>
                  <button className="small" onClick={() => onResolve(p.id, { status: 'posted', date: todayKey(), late: true })}>Posting it now</button>
                  <button className="small" onClick={() => setMode({ ...mode, [p.id]: 'reschedule' })}>Reschedule</button>
                  <button className="small danger" onClick={() => setMode({ ...mode, [p.id]: 'skip' })}>Skip it</button>
                </div>
              )}

              {m === 'reschedule' && (
                <div className="resolve-form">
                  <input type="date" min={todayKey()} value={v.date || tomorrow} onChange={(e) => set(p.id, { date: e.target.value })} />
                  <input placeholder="Why did it slip? (required)" value={v.reason || ''} onChange={(e) => set(p.id, { reason: e.target.value })} />
                  <button className="primary small" disabled={!v.reason?.trim()}
                    onClick={() => onResolve(p.id, { date: v.date || tomorrow, slipReason: v.reason.trim() }, true)}>Move it</button>
                  <button className="ghost small" onClick={() => setMode({ ...mode, [p.id]: undefined })}>Back</button>
                </div>
              )}

              {m === 'skip' && (
                <div className="resolve-form">
                  <input placeholder="Why are you skipping it? (required)" value={v.reason || ''} onChange={(e) => set(p.id, { reason: e.target.value })} />
                  <button className="danger small" disabled={!v.reason?.trim()}
                    onClick={() => onResolve(p.id, { status: 'skipped', skipReason: v.reason.trim() })}>Skip it</button>
                  <button className="ghost small" onClick={() => setMode({ ...mode, [p.id]: undefined })}>Back</button>
                </div>
              )}
            </div>
          )
        })}
        <p className="modal-foot">Skipped posts count against your follow-through rate.</p>
      </div>
    </div>
  )
}

/* ---------- Weekly review ---------- */

export const pendingReviewWeek = (reviews) => {
  const today = todayKey()
  const ended = trackedWeeks().filter((w) => toKey(addDays(w, 6)) < today)
  const last = ended[ended.length - 1]
  if (!last) return null
  return reviews.some((r) => r.weekStart === toKey(last)) ? null : last
}

export function WeeklyReviewModal({ week, posts, goal, onSave, onPlanNext }) {
  const s = weekSummary(posts, week, goal)
  const next = weekSummary(posts, addDays(week, 7), goal)
  const [blocker, setBlocker] = useState('')
  const [focus, setFocus] = useState('')
  const needsBlocker = !s.hit

  const save = (planNext) => {
    onSave({ ...s, blocker: blocker.trim(), focus: focus.trim(), reviewedOn: todayKey() })
    if (planNext) onPlanNext()
  }

  return (
    <div className="backdrop blocking">
      <div className="modal review">
        <p className="eyebrow">Weekly review · {formatNice(s.weekStart)} to {formatNice(s.weekEnd)}</p>
        <h2>{s.hit ? 'You hit your goal.' : 'You missed your goal.'}</h2>

        <div className="review-score">
          <div><strong>{s.posted}</strong><span>posted</span></div>
          <div><strong>{goal}</strong><span>goal</span></div>
          <div><strong>{s.planned}</strong><span>planned</span></div>
          <div><strong>{s.skipped}</strong><span>skipped</span></div>
        </div>

        <label>{needsBlocker ? 'What got in the way? (required)' : 'What made this week work?'}
          <textarea rows="2" value={blocker} onChange={(e) => setBlocker(e.target.value)} />
        </label>
        <label>One thing you’ll do differently next week
          <textarea rows="2" value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="e.g. Batch-write captions on Sunday evening" />
        </label>

        <div className={`next-week ${next.planned < goal ? 'warn' : 'good'}`}>
          Next week: {next.planned} of {goal} posts planned.
          {next.planned < goal && ` You need ${goal - next.planned} more.`}
        </div>

        <div className="modal-actions">
          <span className="spacer" />
          {next.planned < goal ? (
            <button className="primary with-icon" disabled={needsBlocker && !blocker.trim()} onClick={() => save(true)}>
              Save and plan next week <Icon name="arrowRight" size={16} />
            </button>
          ) : (
            <button className="primary" disabled={needsBlocker && !blocker.trim()} onClick={() => save(false)}>Save review</button>
          )}
        </div>
      </div>
    </div>
  )
}

/* ---------- Urgency: warning and danger as the deadline approaches ---------- */

const endOfWeek = () => {
  const s = startOfWeek(new Date())
  return new Date(s.getFullYear(), s.getMonth(), s.getDate() + 7) // next Sunday 00:00
}

const timeLeft = (target) => {
  const ms = Math.max(0, target - Date.now())
  const d = Math.floor(ms / 86400000)
  const h = Math.floor((ms % 86400000) / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`
}

export const getUrgency = (posts, goal, startDate) => {
  const today = todayKey()

  // Before launch: count down to the start date.
  if (today < startDate) {
    const start = new Date(...startDate.split('-').map((n, i) => (i === 1 ? n - 1 : +n)))
    const days = Math.ceil((start - Date.now()) / 86400000)
    const firstWeekEnd = toKey(addDays(startOfWeek(start), 6))
    const firstWeek = posts.filter((p) => p.date >= startDate && p.date <= firstWeekEnd)
    const ready = firstWeek.filter((p) => p.status === 'ready' || p.status === 'posted').length
    const planned = firstWeek.length
    const deadline = start
    let level = 'calm', title, detail
    if (ready >= goal) {
      level = 'good'; title = 'Your first week is ready to go.'
      detail = `${ready} posts ready for launch week.`
    } else if (days <= 3 || (days <= 7 && planned < goal)) {
      level = 'danger'; title = `Launch is ${days <= 1 ? 'tomorrow' : `in ${days} days`} and your first week isn’t ready.`
      detail = `${ready} of ${goal} launch-week posts are ready. ${planned < goal ? `${goal - planned} still not even planned.` : 'Finish the drafts now.'}`
    } else if (days <= 7 || (days <= 14 && planned < goal)) {
      level = 'warning'; title = `${days} days until launch. Get your first week ready.`
      detail = `${planned} of ${goal} planned, ${ready} ready.`
    } else {
      title = `${days} days until you start posting.`
      detail = planned < goal ? `Plan your first week: ${planned} of ${goal} scheduled.` : `First week planned. ${ready} of ${goal} ready.`
    }
    return { level, title, detail, deadline, label: 'until launch' }
  }

  // Tracking: count down to the end of the week (Saturday midnight).
  const weekFrom = toKey(startOfWeek(new Date()))
  const weekTo = toKey(addDays(startOfWeek(new Date()), 6))
  const inWeek = posts.filter((p) => p.date >= weekFrom && p.date <= weekTo)
  const posted = inWeek.filter((p) => p.status === 'posted').length
  const remaining = Math.max(0, goal - posted)
  const daysLeft = 7 - new Date().getDay() // including today
  const scheduledLeft = inWeek.filter((p) => p.date >= today && p.status !== 'posted' && p.status !== 'skipped').length
  const unplanned = Math.max(0, remaining - scheduledLeft)
  const deadline = endOfWeek()

  let level = 'calm', title, detail
  if (remaining === 0) {
    level = 'good'; title = 'Weekly goal reached.'
    detail = `${posted} posted this week. Anything extra is a bonus.`
  } else if (daysLeft <= 1 || remaining >= daysLeft) {
    level = 'danger'
    title = daysLeft <= 1 ? `Last day. You still owe ${remaining} post${remaining > 1 ? 's' : ''}.` : `${remaining} posts left and only ${daysLeft} days to do it.`
    detail = unplanned ? `${unplanned} of them aren’t even scheduled. Post something today.` : 'Everything is scheduled. Don’t let it slip.'
  } else if (daysLeft <= 3 || unplanned > 0) {
    level = 'warning'
    title = `${remaining} post${remaining > 1 ? 's' : ''} to go, ${daysLeft} days left.`
    detail = unplanned ? `${unplanned} not scheduled yet. Put ${unplanned > 1 ? 'them' : 'it'} on the calendar now.` : 'The week is running out. Stay on it.'
  } else {
    title = `On track: ${remaining} post${remaining > 1 ? 's' : ''} to go, ${daysLeft} days left.`
    detail = `${scheduledLeft} scheduled for the rest of the week.`
  }
  return { level, title, detail, deadline, label: 'left this week', posted, goal, weekFrom }
}

export function UrgencyBanner({ urgency, posts }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30000)
    return () => clearInterval(id)
  }, [])

  const { level, title, detail, deadline, label, weekFrom } = urgency
  const levelName = { good: 'Done', calm: 'On track', warning: 'Warning', danger: 'Danger' }[level]

  return (
    <div className={`urgency ${level}`}>
      <div className="urgency-icon"><Icon name={level === 'good' ? 'check' : level === 'calm' ? 'clock' : 'alert'} size={26} /></div>
      <div className="urgency-text">
        <span className="urgency-level">{levelName}</span>
        <strong>{title}</strong>
        <span>{detail}</span>
      </div>
      {weekFrom && <WeekDots posts={posts} weekFrom={weekFrom} />}
      <div className="urgency-clock">
        <strong>{timeLeft(deadline)}</strong>
        <span>{label}</span>
      </div>
    </div>
  )
}

function WeekDots({ posts, weekFrom }) {
  const today = todayKey()
  const start = new Date(...weekFrom.split('-').map((n, i) => (i === 1 ? n - 1 : +n)))
  return (
    <div className="week-dots">
      {Array.from({ length: 7 }, (_, i) => {
        const key = toKey(addDays(start, i))
        const day = posts.filter((p) => p.date === key)
        const posted = day.some((p) => p.status === 'posted')
        const planned = day.some((p) => p.status !== 'posted' && p.status !== 'skipped')
        const state = posted ? 'posted' : key < today ? 'past' : planned ? 'planned' : 'empty'
        return (
          <div key={key} className={`wd ${state} ${key === today ? 'is-today' : ''}`} title={formatNice(key)}>
            <i />
            <span>{'SMTWTFS'[i]}</span>
          </div>
        )
      })}
    </div>
  )
}

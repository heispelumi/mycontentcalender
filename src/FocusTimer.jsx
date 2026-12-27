import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon.jsx'
import { PlatformLogo } from './PlatformLogo.jsx'
import { todayKey, toKey, startOfWeek, formatNice, uid, platformsOf } from './utils.js'

const PRESETS = [25, 45, 60]

export const IDLE_TIMER = { duration: 25, postId: '', endAt: null, remaining: null, open: false }

export const formatMinutes = (m) => {
  if (!m) return '0m'
  const h = Math.floor(m / 60)
  const r = Math.round(m % 60)
  return h ? `${h}h${r ? ` ${r}m` : ''}` : `${r}m`
}

const formatClock = (ms) => {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

const beep = () => {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    ;[0, 0.35, 0.7].forEach((t) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = 880
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t)
      g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.28)
      o.connect(g).connect(ctx.destination)
      o.start(ctx.currentTime + t)
      o.stop(ctx.currentTime + t + 0.3)
    })
  } catch { /* audio unavailable */ }
}

export default function FocusTimer({ timer, setTimer, posts, sessions, onLog }) {
  const [, tick] = useState(0)
  const [custom, setCustom] = useState('')
  const running = !!timer.endAt
  const paused = !running && timer.remaining != null
  const remaining = running ? timer.endAt - Date.now() : paused ? timer.remaining : timer.duration * 60000
  const post = posts.find((p) => p.id === timer.postId)
  const completing = useRef(false)

  const log = (minutes) => {
    if (minutes < 1) return
    onLog({ id: uid(), postId: timer.postId, minutes: Math.round(minutes), date: todayKey() })
  }

  // Tick while running; finish when time is up (also if it ended while the app was closed).
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => {
      if (Date.now() >= timer.endAt) {
        if (completing.current) return
        completing.current = true
        log(timer.duration)
        beep()
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('Focus session done', { body: post ? `Nice work on “${post.title}”.` : `${timer.duration} minutes logged.` })
        }
        setTimer((t) => ({ ...t, endAt: null, remaining: null, open: true, justFinished: true }))
      } else tick((n) => n + 1)
    }, 1000)
    completing.current = false
    return () => clearInterval(id)
  }, [running, timer.endAt]) // eslint-disable-line react-hooks/exhaustive-deps

  // Show the countdown in the browser tab.
  useEffect(() => {
    const base = 'My Content Calendar'
    document.title = running ? `${formatClock(remaining)} · Focus` : base
    return () => { document.title = base }
  })

  const start = () => {
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission()
    const ms = paused ? timer.remaining : timer.duration * 60000
    setTimer({ ...timer, endAt: Date.now() + ms, remaining: null, justFinished: false })
  }
  const pause = () => setTimer({ ...timer, endAt: null, remaining: timer.endAt - Date.now() })
  const stopAndLog = () => {
    const elapsed = timer.duration - remaining / 60000
    log(elapsed)
    setTimer({ ...timer, endAt: null, remaining: null })
  }
  const reset = () => setTimer({ ...timer, endAt: null, remaining: null, justFinished: false })
  const setDuration = (m) => !running && !paused && setTimer({ ...timer, duration: m, justFinished: false })

  const weekFrom = toKey(startOfWeek(new Date()))
  const weekMinutes = sessions.filter((s) => s.date >= weekFrom).reduce((n, s) => n + s.minutes, 0)
  const todayMinutes = sessions.filter((s) => s.date === todayKey()).reduce((n, s) => n + s.minutes, 0)
  const postMinutes = post ? sessions.filter((s) => s.postId === post.id).reduce((n, s) => n + s.minutes, 0) : 0
  const workable = posts
    .filter((p) => p.status !== 'posted' && p.status !== 'skipped' && p.date >= todayKey())
    .sort((a, b) => a.date.localeCompare(b.date))
  const progress = 1 - remaining / (timer.duration * 60000)

  return (
    <>
      <button
        className={`timer-fab ${running ? 'running' : ''} ${paused ? 'paused' : ''}`}
        onClick={() => setTimer({ ...timer, open: !timer.open })}
      >
        <Icon name="clock" size={20} />
        {running || paused ? formatClock(remaining) : 'Focus timer'}
      </button>

      {timer.open && (
        <div className="timer-panel">
          <div className="timer-top">
            <h3>Focus timer</h3>
            <button className="ghost small" onClick={() => setTimer({ ...timer, open: false })}>Close</button>
          </div>

          {timer.justFinished && <p className="timer-done">Session complete. {timer.duration} minutes logged.</p>}

          <div className="timer-clock">
            <svg viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="45" className="tc-bg" />
              <circle cx="50" cy="50" r="45" className="tc-fg"
                strokeDasharray={2 * Math.PI * 45} strokeDashoffset={2 * Math.PI * 45 * (1 - (running || paused ? progress : 0))} />
            </svg>
            <span>{formatClock(remaining)}</span>
          </div>

          <div className="timer-presets">
            {PRESETS.map((m) => (
              <button key={m} className={timer.duration === m ? 'picked' : ''} disabled={running || paused} onClick={() => setDuration(m)}>{m} min</button>
            ))}
            <input
              type="number" min="1" max="240" placeholder="Custom" value={custom} disabled={running || paused}
              onChange={(e) => { setCustom(e.target.value); const n = Number(e.target.value); if (n > 0) setDuration(Math.min(240, n)) }}
            />
          </div>

          <label className="timer-post">Working on
            <select value={timer.postId} disabled={running} onChange={(e) => setTimer({ ...timer, postId: e.target.value })}>
              <option value="">General content work</option>
              {post && !workable.includes(post) && <option value={post.id}>{post.title}</option>}
              {workable.map((p) => <option key={p.id} value={p.id}>{formatNice(p.date)} · {p.title || 'Untitled'} ({platformsOf(p).join(', ')})</option>)}
            </select>
          </label>
          {post && (
            <p className="timer-post-info">{platformsOf(post).map((pl) => <PlatformLogo key={pl} name={pl} size={13} />)} {formatMinutes(postMinutes)} spent on this post so far</p>
          )}

          <div className="timer-actions">
            {!running && <button className="primary" onClick={start}>{paused ? 'Resume' : 'Start'}</button>}
            {running && <button className="primary" onClick={pause}>Pause</button>}
            {(running || paused) && <button onClick={stopAndLog}>Stop and log</button>}
            {(running || paused) && <button className="ghost" onClick={reset}>Discard</button>}
          </div>

          <div className="timer-stats">
            <div><strong>{formatMinutes(todayMinutes)}</strong><span>today</span></div>
            <div><strong>{formatMinutes(weekMinutes)}</strong><span>this week</span></div>
            <div><strong>{sessions.filter((s) => s.date >= weekFrom).length}</strong><span>sessions this week</span></div>
          </div>
        </div>
      )}
    </>
  )
}

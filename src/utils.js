// Dates are stored as "YYYY-MM-DD" strings in local time to avoid timezone drift.

export const pad = (n) => String(n).padStart(2, '0')

export const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export const fromKey = (key) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const todayKey = () => toKey(new Date())

export const addDays = (date, n) => {
  const d = new Date(date)
  d.setDate(d.getDate() + n)
  return d
}

// Weeks start on Sunday (matches the calendar grid)
export const startOfWeek = (date) => {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  return addDays(d, -d.getDay())
}

// Accountability counts from your earliest post (set by the app on each render).
// You start posting on this date. Nothing before it counts as overdue,
// and goals, streaks, reviews and warnings all begin here.
export const POSTING_START = '2027-01-11'
let TRACK_START = POSTING_START
export const setTrackingStart = (key) => { TRACK_START = key || POSTING_START }
export const getTrackingStart = () => TRACK_START

export const daysBetween = (fromKeyStr, toKeyStr) =>
  Math.round((fromKey(toKeyStr) - fromKey(fromKeyStr)) / 86400000)

export const formatNice = (key) =>
  fromKey(key).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

export const STATUSES = [
  { id: 'idea', label: 'Idea' },
  { id: 'drafting', label: 'Drafting' },
  { id: 'ready', label: 'Ready' },
  { id: 'posted', label: 'Posted' },
  { id: 'skipped', label: 'Skipped' },
]

export const DEFAULT_PLATFORMS = ['Instagram', 'TikTok', 'LinkedIn', 'X / Twitter', 'YouTube', 'Facebook', 'Blog']

const PLATFORM_COLORS = {
  instagram: '#FF5FA2',
  tiktok: '#8EF0E0',
  linkedin: '#A9C8FF',
  'x / twitter': '#FFE066',
  'twitter (x)': '#FFE066',
  x: '#FFE066',
  twitter: '#FFE066',
  youtube: '#FF8A80',
  facebook: '#B9A2FF',
  blog: '#FFC59E',
}
const FALLBACK = ['#F9A8D4', '#C4B5FD', '#99F6E4', '#FDE68A', '#FCA5A5', '#A5F3FC']

export const platformInitial = (name = '') => {
  const t = name.trim()
  if (/^x\b/i.test(t) || /\(x\)/i.test(t)) return 'X'
  return (t[0] || '?').toUpperCase()
}

export const platformColor = (name = '') => {
  const key = name.toLowerCase().trim()
  if (PLATFORM_COLORS[key]) return PLATFORM_COLORS[key]
  let h = 0
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return FALLBACK[h % FALLBACK.length]
}

export const isOverdue = (post) =>
  post.status !== 'posted' && post.status !== 'skipped' && post.date < todayKey() && post.date >= TRACK_START

// Due within `buffer` days but still an idea or draft.
export const isAtRisk = (post, buffer = 2) => {
  if (post.status !== 'idea' && post.status !== 'drafting') return false
  const t = todayKey()
  return post.date >= t && post.date <= toKey(addDays(new Date(), buffer))
}

// Every Sunday-start week from the tracking start up to and including the current one.
export const trackedWeeks = () => {
  const weeks = []
  const now = startOfWeek(new Date())
  for (let w = startOfWeek(fromKey(TRACK_START)); w <= now; w = addDays(w, 7)) weeks.push(w)
  return weeks
}

export const weekSummary = (posts, weekStart, goal) => {
  const from = toKey(weekStart)
  const to = toKey(addDays(weekStart, 6))
  const inWeek = posts.filter((p) => p.date >= from && p.date <= to)
  const posted = inWeek.filter((p) => p.status === 'posted').length
  return {
    weekStart: from, weekEnd: to, planned: inWeek.length, posted,
    skipped: inWeek.filter((p) => p.status === 'skipped').length,
    goal, hit: posted >= goal,
  }
}

// Posts marked "posted" inside a given Monday-start week
export const postedInWeek = (posts, weekStart) => {
  const from = toKey(weekStart)
  const to = toKey(addDays(weekStart, 6))
  return posts.filter((p) => p.status === 'posted' && p.date >= from && p.date <= to).length
}

// Consecutive weeks hitting the weekly goal. The current week counts once it's met;
// if not met yet, the streak isn't broken until the week ends.
export const computeStreak = (posts, goal) => {
  if (!goal) return 0
  const first = startOfWeek(fromKey(TRACK_START))
  let week = startOfWeek(new Date())
  let streak = 0
  if (week < first) return 0
  if (postedInWeek(posts, week) >= goal) streak++
  week = addDays(week, -7)
  while (week >= first && postedInWeek(posts, week) >= goal) {
    streak++
    week = addDays(week, -7)
  }
  return streak
}

// A post can go to several platforms. Older posts only have `platform`.
export const platformsOf = (post) =>
  post.platforms?.length ? post.platforms : post.platform ? [post.platform] : []

// Caption length limits per platform (characters).
const CAPTION_LIMITS = {
  instagram: 2200, tiktok: 4000, linkedin: 3000, 'x / twitter': 280, 'twitter (x)': 280, x: 280, twitter: 280,
  youtube: 5000, facebook: 63206, threads: 500, pinterest: 500,
}
export const captionLimit = (name = '') => CAPTION_LIMITS[name.toLowerCase().trim()] || null

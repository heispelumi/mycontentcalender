import {
  siInstagram, siTiktok, siX, siYoutube, siFacebook, siPinterest, siThreads, siSnapchat, siWordpress,
} from 'simple-icons'

// LinkedIn is not shipped in simple-icons, so it's drawn here.
const LinkedIn = (
  <>
    <rect x="0" y="0" width="24" height="24" rx="4" />
    <g fill="#fff">
      <circle cx="6.9" cy="6.8" r="1.9" />
      <rect x="5.2" y="9.6" width="3.4" height="9.6" />
      <path d="M10.6 9.6h3.2v1.5c.5-.9 1.7-1.8 3.4-1.8 3.4 0 3.9 2.2 3.9 5v4.9h-3.4v-4.4c0-1.2 0-2.6-1.6-2.6s-1.9 1.3-1.9 2.5v4.5h-3.4z" />
    </g>
  </>
)

const Blog = (
  <g fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 20h4L19 9l-4-4L4 16z" />
    <path d="M13.5 6.5l4 4" />
  </g>
)

const fromSimple = (icon) => ({ node: <path d={icon.path} />, color: `#${icon.hex}` })

export const getPlatformLogo = (name = '') => {
  const n = name.toLowerCase()
  if (n.includes('instagram')) return fromSimple(siInstagram)
  if (n.includes('tiktok')) return fromSimple(siTiktok)
  if (n.includes('linkedin')) return { node: LinkedIn, color: '#0A66C2' }
  if (/^x\b|\(x\)|twitter/.test(n)) return fromSimple(siX)
  if (n.includes('youtube')) return fromSimple(siYoutube)
  if (n.includes('facebook')) return fromSimple(siFacebook)
  if (n.includes('pinterest')) return fromSimple(siPinterest)
  if (n.includes('threads')) return fromSimple(siThreads)
  if (n.includes('snapchat')) return { node: <path d={siSnapchat.path} />, color: '#111111', bg: '#FFFC00' }
  if (n.includes('wordpress')) return fromSimple(siWordpress)
  if (n.includes('blog')) return { node: Blog, color: '#111111' }
  return null
}

// Just the logo glyph, in brand colour. Falls back to the first letter.
export function PlatformLogo({ name, size = 14, className = '' }) {
  const logo = getPlatformLogo(name)
  if (!logo) {
    return <span className={`logo-letter ${className}`} style={{ fontSize: size * 0.8 }}>{(name.trim()[0] || '?').toUpperCase()}</span>
  }
  return (
    <svg className={`platform-logo ${className}`} width={size} height={size} viewBox="0 0 24 24"
      fill={logo.color} style={{ color: logo.color }} role="img" aria-label={name}>
      {logo.node}
    </svg>
  )
}

// Logo inside a round white badge.
export function PlatformBadge({ name, size = 26 }) {
  const logo = getPlatformLogo(name)
  return (
    <span className="badge" title={name} style={{ width: size, height: size, background: logo?.bg }}>
      <PlatformLogo name={name} size={Math.round(size * 0.54)} />
    </span>
  )
}

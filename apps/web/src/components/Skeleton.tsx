/**
 * Loading skeletons: grey shimmer blocks shaped like the content that is
 * coming, so slow-3G loads feel calm instead of blank. Pure CSS (no JS
 * animation), honours prefers-reduced-motion, and is announced once to
 * screen readers via the visually hidden label.
 */
export function Skeleton({ lines = 3, card = false, label = 'লোড হচ্ছে' }: { lines?: number; card?: boolean; label?: string }) {
  return (
    <div className={`skeleton ${card ? 'skeleton-card' : ''}`} role="status" aria-live="polite" data-testid="skeleton">
      <span className="sr-only">{label}</span>
      {card && <div className="sk-block" />}
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="sk-line" style={{ width: `${i === lines - 1 ? 60 : 100 - i * 8}%` }} />
      ))}
    </div>
  )
}

/** Full-section fallback for lazy-loaded screens. */
export function ScreenSkeleton({ lang }: { lang: 'bn' | 'en' }) {
  const label = lang === 'bn' ? 'লোড হচ্ছে' : 'Loading'
  return (
    <section className="section-block">
      <Skeleton lines={2} label={label} />
      <div className="sk-grid"><Skeleton card lines={2} label={label} /><Skeleton card lines={2} label={label} /></div>
    </section>
  )
}

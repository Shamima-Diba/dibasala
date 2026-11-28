import { useEffect, useState } from 'react'

/**
 * Reactive connectivity flag. `navigator.onLine === false` is reliable for
 * "definitely offline"; `true` only means a network interface exists, so the
 * sync layer still treats fetch failures as offline.
 */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' ? true : navigator.onLine !== false)
  useEffect(() => {
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down) }
  }, [])
  return online
}

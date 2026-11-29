import { useCallback, useEffect, useState } from 'react'
import { getCooldownUntil, setCooldownUntil } from '../lib/storage.js'

// Countdown until the next fight is allowed. Kept in storage, so it survives a
// page refresh. The server enforces the real limit; this is the display.
//   secondsLeft: whole seconds remaining (0 when ready)
//   active:      true while counting down
//   start(s):    starts (or restarts) the countdown at s seconds from now
export function useCooldown() {
  const [until, setUntil] = useState(getCooldownUntil)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (until <= Date.now()) return undefined
    const id = setInterval(() => {
      const time = Date.now()
      setNow(time)
      if (time >= until) {
        clearInterval(id)
        setCooldownUntil(0)
      }
    }, 250)
    return () => clearInterval(id)
  }, [until])

  const start = useCallback((seconds) => {
    if (!(seconds > 0)) return
    const time = Date.now()
    const next = time + seconds * 1000
    setCooldownUntil(next)
    setNow(time)
    setUntil(next)
  }, [])

  const secondsLeft = Math.max(0, Math.ceil((until - now) / 1000))
  return { secondsLeft, active: secondsLeft > 0, start }
}

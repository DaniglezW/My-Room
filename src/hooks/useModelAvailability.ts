import { useEffect, useState } from 'react'
import { ROOM_MODEL_URL } from '@/config/roomModel'

export function useModelAvailability(url = ROOM_MODEL_URL) {
  const [ready, setReady] = useState(false)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    let cancelled = false

    async function check() {
      setChecking(true)
      try {
        const response = await fetch(url, { method: 'HEAD' })
        if (!cancelled) setReady(response.ok)
      } catch {
        if (!cancelled) setReady(false)
      } finally {
        if (!cancelled) setChecking(false)
      }
    }

    void check()
    return () => {
      cancelled = true
    }
  }, [url])

  return { ready, checking }
}

import { useEffect, useState } from 'react'
import { today } from '../helpers/dates.ts'

const MINUTE = 60_000

export function useToday() {
  const [date, setDate] = useState(today)
  useEffect(() => {
    const refresh = () => setDate(today())
    const timer = setInterval(refresh, MINUTE)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return date
}

import { useEffect, useState } from 'react'
import { today } from './dates.ts'

/** An app on the home screen can stay open for days, so the date is read again when it returns. */
export function useToday() {
  const [date, setDate] = useState(today)
  useEffect(() => {
    const refresh = () => setDate(today())
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [])
  return date
}

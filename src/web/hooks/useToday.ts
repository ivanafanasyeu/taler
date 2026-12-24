import { useCallback, useEffect, useState } from 'react'
import { today } from '../helpers/dates.ts'
import { useOnReturn } from './useOnReturn.ts'

const MINUTE = 60_000

export function useToday() {
  const [date, setDate] = useState(today)
  const refresh = useCallback(() => setDate(today()), [])
  useOnReturn(refresh)
  useEffect(() => {
    const timer = setInterval(refresh, MINUTE)
    return () => clearInterval(timer)
  }, [refresh])
  return date
}

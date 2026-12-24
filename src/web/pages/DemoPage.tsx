import { useState } from 'react'
import { today } from '../helpers/dates.ts'
import { demoFinances } from '../api/demoFinances.ts'
import { createMemoryApi } from '../api/memoryApi.ts'
import { HomePage } from './HomePage.tsx'

export function DemoPage() {
  const [api] = useState(() => createMemoryApi(demoFinances(today())))
  return <HomePage api={api} note="Demo with invented data. Changes are lost when you reload." />
}

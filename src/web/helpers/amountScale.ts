const MAX_STEPS = 6

function* roundSteps() {
  for (let power = 1; ; power *= 10) yield* [power, 2 * power, 5 * power]
}

/** Round numbers for the side of the chart. The first and last enclose every amount. */
export function amountScale(lowest: number, highest: number): number[] {
  const margin = lowest === highest ? Math.max(1, Math.abs(lowest) / 10) : 0
  for (const step of roundSteps()) {
    const first = Math.floor((lowest - margin) / step)
    const last = Math.ceil((highest + margin) / step)
    if (last - first <= MAX_STEPS) {
      return Array.from({ length: last - first + 1 }, (_, index) => (first + index) * step)
    }
  }
  return []
}

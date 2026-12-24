import { Alert, Button, Center, Loader, Stack } from '@mantine/core'
import type { ReactNode } from 'react'
import type { FinancesStore } from '../../hooks/financesStore.ts'
import type { LoadedFinances } from '../../hooks/useFinancesStore.ts'

interface WaitForFinancesProps {
  finances: LoadedFinances
  children: (store: FinancesStore) => ReactNode
}

export function WaitForFinances({ finances, children }: WaitForFinancesProps) {
  const { store, error, retry } = finances
  if (store) return children(store)
  if (!error) {
    return (
      <Center py="xl">
        <Loader />
      </Center>
    )
  }
  return (
    <Stack>
      <Alert color="red">{error}</Alert>
      <Button onClick={retry}>Try again</Button>
    </Stack>
  )
}

import { Button } from '@mantine/core'
import { IconArrowDown, IconArrowUp } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import type { DateOrder } from '../../helpers/itemList.ts'

interface OrderButtonProps {
  order: DateOrder
  onClick: () => void
  children: ReactNode
}

export function OrderButton({ order, onClick, children }: OrderButtonProps) {
  const Arrow = order === 'newest' ? IconArrowDown : IconArrowUp
  return (
    <Button
      size="compact-sm"
      variant="subtle"
      ml={-8}
      rightSection={<Arrow size={16} aria-hidden />}
      onClick={onClick}
    >
      {children}
    </Button>
  )
}

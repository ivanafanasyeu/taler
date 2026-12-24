import { Box, Stack, Switch, Text } from '@mantine/core'
import type { Id } from '../../../shared/model.ts'
import { showAccount, showInMainCurrency, showTotal, type Outlook } from '../../helpers/outlook.ts'
import type { LineColors } from '../../hooks/useLineColors.ts'
import { ValueRow } from './ValueRow.tsx'

const SWITCH_WIDTH = 38
const COMPACT_ACCOUNTS = 6

interface DayValuesProps {
  outlook: Outlook
  colors: LineColors
  day: number
  /** Keeps each name on one line and shows only the first accounts. */
  compact?: boolean
  onCount?: (accountId: Id, inTotal: boolean) => void
}

export function DayValues({ outlook, colors, day, compact, onCount }: DayValuesProps) {
  const { total, everythingOn, accounts, usedRates } = outlook
  const shown = compact ? accounts.slice(0, COMPACT_ACCOUNTS) : accounts
  const hidden = accounts.length - shown.length
  const noSwitch = onCount && accounts.length > 0 && <Box w={SWITCH_WIDTH} flex="none" />
  return (
    <Stack component="ul" gap={compact ? 4 : 'xs'} m={0} p={0} style={{ listStyle: 'none' }}>
      <ValueRow
        strong
        compact={compact}
        color={colors.total}
        name="Total"
        value={showTotal(total, day)}
      >
        {noSwitch}
      </ValueRow>
      {everythingOn && (
        <ValueRow
          dashed
          compact={compact}
          color={colors.everythingOn}
          name="Total with everything on"
          value={showTotal(everythingOn, day)}
        >
          {noSwitch}
        </ValueRow>
      )}
      {shown.map((line, i) => (
        <ValueRow
          key={line.account.id}
          compact={compact}
          color={colors.accounts[i] ?? colors.total}
          name={line.account.name}
          value={showAccount(line, day)}
          detail={showInMainCurrency(line, day, usedRates)}
        >
          {onCount && (
            <Switch
              size="sm"
              w={SWITCH_WIDTH}
              style={{ alignSelf: 'flex-start' }}
              aria-label={`Count ${line.account.name} in the total`}
              checked={line.account.inTotal}
              onChange={(event) => onCount(line.account.id, event.currentTarget.checked)}
            />
          )}
        </ValueRow>
      ))}
      {hidden > 0 && (
        <Text component="li" size="xs" c="dimmed">
          and {hidden} more
        </Text>
      )}
    </Stack>
  )
}

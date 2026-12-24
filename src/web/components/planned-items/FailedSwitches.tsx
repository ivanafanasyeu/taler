import { Affix, Notification } from '@mantine/core'

const nameList = new Intl.ListFormat('en-GB')

function describeFailedSwitches(names: string[]) {
  const quoted = nameList.format(names.map((name) => `“${name}”`))
  return names.length === 1
    ? `The switch for ${quoted} went back, because it could not be saved.`
    : `The switches for ${quoted} went back, because they could not be saved.`
}

interface FailedSwitchesProps {
  names: string[]
  onDismiss: () => void
}

export function FailedSwitches({ names, onDismiss }: FailedSwitchesProps) {
  if (names.length === 0) return null
  return (
    <Affix zIndex={199} position={{ bottom: 16, left: 16, right: 16 }}>
      <Notification
        role="alert"
        color="red"
        withBorder
        maw={480}
        mx="auto"
        title="Not saved"
        styles={{ description: { color: 'var(--mantine-color-text)' } }}
        closeButtonProps={{ 'aria-label': 'Dismiss' }}
        onClose={onDismiss}
      >
        {describeFailedSwitches(names)}
      </Notification>
    </Affix>
  )
}

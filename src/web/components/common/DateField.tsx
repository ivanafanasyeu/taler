import { DatePickerInput, type DatePickerInputProps } from '@mantine/dates'
import { showDate } from '../../helpers/dates.ts'

type DateFieldProps = Omit<DatePickerInputProps, 'label'> & {
  label: string
  value: string | null
}

/** The field is a button, so its name has to contain the chosen date for a screen reader. */
export function DateField({ label, value, ...props }: DateFieldProps) {
  return (
    <DatePickerInput
      label={label}
      aria-label={`${label}, ${value ? showDate(value) : 'no date'}`}
      valueFormat="D MMM YYYY"
      value={value}
      {...props}
    />
  )
}

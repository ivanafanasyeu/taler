import type { FinancesStore } from '../../hooks/financesStore.ts'

export interface FormProps {
  store: FinancesStore
  onClose: () => void
}

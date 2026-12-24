import { Alert, Stack, TextInput } from '@mantine/core'
import IconCheck from '@tabler/icons-react/icons/IconCheck'
import { useState } from 'react'
import { routes } from '../../../shared/api.ts'
import { categoryColors, categoryIcons, type Category } from '../../../shared/model.ts'
import { categoryIconMap } from '../../helpers/categoryIcons.ts'
import { fieldErrors } from '../../helpers/fieldErrors.ts'
import { colorLabels, iconLabels } from '../../helpers/labels.ts'
import { createMessages } from '../../hooks/useAction.ts'
import { useCategoryColors } from '../../hooks/useCategoryColors.ts'
import { useForm } from '../../hooks/useForm.ts'
import type { FormProps } from '../accounts/FormProps.ts'
import { DeleteSection } from '../common/DeleteSection.tsx'
import { FormButtons } from '../common/FormButtons.tsx'
import { ChoiceGrid } from './ChoiceGrid.tsx'

interface CategoryFormProps extends FormProps {
  category: Category | null
  start: Omit<Category, 'id'>
  onDeleted: () => void
}

export function CategoryForm({ store, category, start, onClose, onDeleted }: CategoryFormProps) {
  const [name, setName] = useState(start.name)
  const [icon, setIcon] = useState(start.icon)
  const [color, setColor] = useState(start.color)
  const colors = useCategoryColors()

  const form = useForm({
    read: () => {
      const result = routes.updateCategory.body.safeParse({ name, icon, color })
      return result.success
        ? { value: result.data, errors: {} }
        : { value: null, errors: fieldErrors(result.error) }
    },
    save: async (value) => {
      await (category
        ? store.updateCategory(category.id, value)
        : store.createCategory({ ...value, kind: start.kind }))
      onClose()
    },
    messages: category ? undefined : createMessages,
  })

  return (
    <Stack>
      <form ref={form.ref} onSubmit={form.onSubmit} noValidate>
        <Stack>
          {form.error && <Alert color="red">{form.error}</Alert>}
          <TextInput
            label="Name"
            data-autofocus
            autoComplete="off"
            value={name}
            error={form.errors.name}
            onChange={(event) => setName(event.currentTarget.value)}
          />
          <ChoiceGrid
            label="Icon"
            choices={categoryIcons}
            names={iconLabels}
            value={icon}
            onChange={setIcon}
          >
            {(choice) => {
              const Icon = categoryIconMap[choice]
              return <Icon aria-hidden size={22} color={colors[color]} />
            }}
          </ChoiceGrid>
          <ChoiceGrid
            label="Colour"
            choices={categoryColors}
            names={colorLabels}
            value={color}
            onChange={setColor}
          >
            {(choice, isChosen) => (
              <span
                style={{
                  display: 'grid',
                  placeItems: 'center',
                  width: 26,
                  height: 26,
                  borderRadius: '50%',
                  background: colors[choice],
                }}
              >
                {isChosen && <IconCheck aria-hidden size={18} color="var(--mantine-color-body)" />}
              </span>
            )}
          </ChoiceGrid>
          <FormButtons busy={form.busy} onCancel={onClose} />
        </Stack>
      </form>
      {category && (
        <DeleteSection
          label="Delete category"
          question={`Delete “${category.name}”? Its planned items stay, as “No category”.`}
          onDelete={async () => {
            await store.deleteCategory(category.id)
            onDeleted()
          }}
        />
      )}
    </Stack>
  )
}

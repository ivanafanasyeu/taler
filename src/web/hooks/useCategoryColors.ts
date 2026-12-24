import { useComputedColorScheme } from '@mantine/core'
import type { Category } from '../../shared/model.ts'

type Palette = Record<Category['color'] | 'none', string>

const palettes: Record<'light' | 'dark', Palette> = {
  light: {
    red: '#d92d2d',
    pink: '#e0457b',
    grape: '#ae3ec9',
    violet: '#7a3fe0',
    indigo: '#3452d6',
    blue: '#1c7ed6',
    cyan: '#0089a8',
    teal: '#00897b',
    green: '#2e8b2e',
    lime: '#5c8a00',
    yellow: '#a87900',
    orange: '#d9560b',
    none: '#757575',
  },
  dark: {
    red: '#eb5f5f',
    pink: '#e8709b',
    grape: '#c76bdb',
    violet: '#a184f5',
    indigo: '#6c86f5',
    blue: '#3d9ae8',
    cyan: '#1ba8c0',
    teal: '#1fae98',
    green: '#4bae4b',
    lime: '#86ab2c',
    yellow: '#c99a12',
    orange: '#e8772e',
    none: '#a0a0a0',
  },
}

export function useCategoryColors(): Palette {
  return palettes[useComputedColorScheme('light', { getInitialValueInEffect: false })]
}

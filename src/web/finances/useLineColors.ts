import { useComputedColorScheme } from '@mantine/core'

const palettes = {
  light: {
    total: '#257de0',
    everythingOn: '#84b9f3',
    accounts: ['#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
    more: '#8c8c8c',
    text: '#666666',
    grid: '#e7e7e7',
  },
  dark: {
    total: '#338ced',
    everythingOn: '#2f66a8',
    accounts: ['#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
    more: '#8c8c8c',
    text: '#a6a6a6',
    grid: '#404040',
  },
}

export type LineColors = (typeof palettes)['light']

export function useLineColors(accountCount: number): LineColors {
  const scheme = useComputedColorScheme('light', { getInitialValueInEffect: false })
  const palette = palettes[scheme]
  return {
    ...palette,
    accounts: Array.from({ length: accountCount }, (_, i) => palette.accounts[i] ?? palette.more),
  }
}

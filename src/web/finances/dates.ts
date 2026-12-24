import dayjs from 'dayjs'
import type { IsoDate } from '../../shared/model.ts'

export const today = (): IsoDate => dayjs().format('YYYY-MM-DD')

export const tomorrowOf = (date: IsoDate): IsoDate => dayjs(date).add(1, 'day').format('YYYY-MM-DD')

export const showDate = (date: IsoDate) => dayjs(date).format('D MMM YYYY')

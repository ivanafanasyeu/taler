import type { TablerIcon } from '@tabler/icons-react'
import IconBallFootball from '@tabler/icons-react/icons/IconBallFootball'
import IconBolt from '@tabler/icons-react/icons/IconBolt'
import IconBook from '@tabler/icons-react/icons/IconBook'
import IconBriefcase from '@tabler/icons-react/icons/IconBriefcase'
import IconBus from '@tabler/icons-react/icons/IconBus'
import IconCar from '@tabler/icons-react/icons/IconCar'
import IconChartLine from '@tabler/icons-react/icons/IconChartLine'
import IconCoffee from '@tabler/icons-react/icons/IconCoffee'
import IconDeviceGamepad2 from '@tabler/icons-react/icons/IconDeviceGamepad2'
import IconDeviceMobile from '@tabler/icons-react/icons/IconDeviceMobile'
import IconDots from '@tabler/icons-react/icons/IconDots'
import IconGift from '@tabler/icons-react/icons/IconGift'
import IconHeartbeat from '@tabler/icons-react/icons/IconHeartbeat'
import IconHome from '@tabler/icons-react/icons/IconHome'
import IconMoodKid from '@tabler/icons-react/icons/IconMoodKid'
import IconMusic from '@tabler/icons-react/icons/IconMusic'
import IconPaw from '@tabler/icons-react/icons/IconPaw'
import IconPlane from '@tabler/icons-react/icons/IconPlane'
import IconShield from '@tabler/icons-react/icons/IconShield'
import IconShirt from '@tabler/icons-react/icons/IconShirt'
import IconShoppingCart from '@tabler/icons-react/icons/IconShoppingCart'
import IconTagOff from '@tabler/icons-react/icons/IconTagOff'
import IconTools from '@tabler/icons-react/icons/IconTools'
import IconToolsKitchen2 from '@tabler/icons-react/icons/IconToolsKitchen2'
import IconWallet from '@tabler/icons-react/icons/IconWallet'
import type { Category } from '../../shared/model.ts'

export const categoryIconMap: Record<Category['icon'], TablerIcon> = {
  wallet: IconWallet,
  briefcase: IconBriefcase,
  chart: IconChartLine,
  gift: IconGift,
  home: IconHome,
  bolt: IconBolt,
  food: IconToolsKitchen2,
  coffee: IconCoffee,
  cart: IconShoppingCart,
  shirt: IconShirt,
  car: IconCar,
  bus: IconBus,
  plane: IconPlane,
  health: IconHeartbeat,
  sport: IconBallFootball,
  book: IconBook,
  game: IconDeviceGamepad2,
  music: IconMusic,
  phone: IconDeviceMobile,
  child: IconMoodKid,
  pet: IconPaw,
  tools: IconTools,
  shield: IconShield,
  dots: IconDots,
}

export const noCategoryIcon: TablerIcon = IconTagOff

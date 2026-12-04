import type { LunubaAPI } from './index'

declare global {
  interface Window {
    lunuba: LunubaAPI
  }
}

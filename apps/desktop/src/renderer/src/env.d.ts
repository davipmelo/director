/// <reference types="vite/client" />
import type { DirectorApi } from '../../preload'

declare global {
  interface Window {
    director: DirectorApi
  }
}

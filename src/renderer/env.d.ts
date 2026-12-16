import type { SouthApi } from '../shared/ipc';

declare global {
  interface Window {
    southApi?: SouthApi;
  }
}

export {};

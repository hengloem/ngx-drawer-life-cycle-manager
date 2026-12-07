import { Observable } from 'rxjs';
import { DrawerLike } from '../models/drawer.types';

/**
 * Configuration for adapting any custom or third-party drawer (e.g., CSS slide-over,
 * PrimeNG `p-sidebar`/`p-drawer`, NG-ZORRO `nz-drawer`, Tailwind drawer) into a `DrawerLike`.
 */
export interface CustomDrawerAdapterOptions {
  /** Reads whether the drawer is currently open. */
  getOpened: () => boolean;
  /** Opens the physical drawer. */
  open: () => unknown;
  /** Closes the physical drawer. */
  close: () => unknown;
  /** Optional stream that emits whenever the drawer starts/finishes closing externally. */
  closedStart?: Observable<unknown>;
  /** Optional stream emitting `true` on open and `false` on close. */
  openedChange?: Observable<boolean>;
}

/**
 * Wraps any custom or third-party drawer component/state into a `DrawerLike`
 * compatible with `DrawerLifecycleManagerService.bind()` and `[ngxDrawerTarget]`.
 */
export function createCustomDrawerAdapter(
  options: CustomDrawerAdapterOptions,
): DrawerLike {
  return {
    get opened(): boolean {
      return options.getOpened();
    },
    open: () => options.open(),
    close: () => options.close(),
    closedStart: options.closedStart,
    openedChange: options.openedChange,
  };
}

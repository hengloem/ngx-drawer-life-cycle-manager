import { DestroyRef } from '@angular/core';
import { Observable } from 'rxjs';

/**
 * Unique identifier for a logical drawer slot or view.
 */
export type DrawerKey = string;

/**
 * Describes why a drawer session was closed.
 */
export type DrawerCloseReason =
  | 'programmatic'
  | 'backdrop-or-escape'
  | 'replaced'
  | 'host-destroyed'
  | 'route-change'
  | 'parent-closed'
  | 'reset';

/**
 * Controls what happens when `open(key, data)` is called while `key` is already open.
 * - `'restart-session'` (default): Closes the previous open session (cancelling tracked
 *   subscriptions and `onCloseSignal` streams) and starts a new session with the new data.
 * - `'update-data'`: Keeps the current open session alive and updates its data payload.
 * - `'ignore'`: Keeps the existing open session and data untouched.
 */
export type DrawerReopenPolicy = 'restart-session' | 'update-data' | 'ignore';

/**
 * Immutable snapshot of a drawer key's state.
 */
export interface DrawerState<TData = unknown> {
  readonly key: DrawerKey;
  readonly open: boolean;
  readonly data: TData | undefined;
  readonly sessionId: number;
  readonly lastCloseReason?: DrawerCloseReason;
}

/**
 * Metadata emitted whenever a drawer session closes.
 */
export interface DrawerCloseEvent<TResult = unknown> {
  readonly key: DrawerKey;
  readonly result: TResult | undefined;
  readonly reason: DrawerCloseReason;
  readonly sessionId: number;
}

/**
 * Context passed to `beforeClose` guards.
 */
export interface DrawerBeforeCloseContext<TResult = unknown> {
  readonly key: DrawerKey;
  readonly result: TResult | undefined;
  readonly reason: DrawerCloseReason;
}

/**
 * Synchronous or asynchronous guard invoked before closing a drawer.
 * Return `false` (or resolve/emit `false`) to prevent closing.
 */
export type DrawerCloseGuard<TResult = unknown> = (
  context: DrawerBeforeCloseContext<TResult>,
) => boolean | Promise<boolean> | Observable<boolean>;

/**
 * Options for opening a drawer.
 */
export interface DrawerOpenOptions<TData = unknown, TResult = unknown> {
  /** Initial data payload associated with this drawer session. */
  data?: TData;
  /** Policy when the same drawer key is already open. */
  reopenPolicy?: DrawerReopenPolicy;
  /** Optional parent drawer key; closing the parent automatically closes this drawer. */
  parentKey?: DrawerKey;
  /** Optional per-session close guard (e.g., unsaved changes confirmation). */
  beforeClose?: DrawerCloseGuard<TResult>;
}

/**
 * Options for closing a drawer.
 */
export interface DrawerCloseOptions {
  /** Skip all registered `beforeClose` guards and close immediately. */
  force?: boolean;
  /** Reason metadata attached to the close event. Defaults to `'programmatic'`. */
  reason?: DrawerCloseReason;
}

/**
 * UI-library-agnostic duck-typed interface compatible with Angular Material
 * `MatDrawer` / `MatSidenav` as well as custom drawer adapters.
 */
export interface DrawerLike {
  opened?: boolean;
  disableClose?: boolean;
  open(): unknown;
  close(): unknown;
  /** Angular Material `MatDrawer.closedStart` / `MatSidenav.closedStart` */
  closedStart?: Observable<unknown>;
  /** Angular Material `MatDrawer.openedStart` / `MatSidenav.openedStart` */
  openedStart?: Observable<unknown>;
  /** Generic two-way opened change event (`true` when opened, `false` when closed) */
  openedChange?: Observable<boolean>;
}

/**
 * Options when binding a physical drawer widget to one or more logical keys.
 */
export interface DrawerBindOptions {
  /** Angular `DestroyRef` to automatically dispose this binding on component destruction. */
  destroyRef?: DestroyRef;
  /**
   * Reset all managed drawer keys to closed when binding initializes.
   * Prevents stale open state when navigating back to a route. Defaults to `true`.
   */
  resetOnInit?: boolean;
  /**
   * Close managed drawer keys when the host binding is disposed.
   * Defaults to `true`.
   */
  closeOnDestroy?: boolean;
  /**
   * Remove idle managed keys from the service registry on host dispose.
   * Defaults to `false`.
   */
  evictOnDestroy?: boolean;
  /**
   * Optional parent drawer key for nested drawers.
   * When the parent drawer closes, any open key on this host closes automatically.
   */
  parentKey?: DrawerKey;
  /** Optional callback invoked when this host's active key or data changes. */
  onActiveChange?: (key: DrawerKey | null, data: unknown) => void;
}

/**
 * Global library configuration supplied via `provideNgxDrawerLifecycle()` or
 * `NgxDrawerLifecycleModule.forRoot()`.
 */
export interface NgxDrawerLifecycleConfig {
  /** Default reopen policy when `open()` is called for an already-open key. Default: `'restart-session'`. */
  defaultReopenPolicy?: DrawerReopenPolicy;
  /** Log drawer lifecycle transitions to the console for debugging. Default: `false`. */
  debug?: boolean;
}

import { BehaviorSubject, Observable, Subscription } from 'rxjs';
import {
  DrawerBindOptions,
  DrawerCloseEvent,
  DrawerCloseOptions,
  DrawerKey,
  DrawerLike,
  DrawerState,
} from '../models/drawer.types';

/**
 * Internal manager contract consumed by `DrawerHostController`.
 * @internal
 */
export interface DrawerHostManagerBridge {
  selectState<TData = unknown>(key: DrawerKey): Observable<DrawerState<TData>>;
  close<TResult = unknown>(
    key: DrawerKey,
    result?: TResult,
    options?: DrawerCloseOptions,
  ): Promise<boolean>;
  onClose(key?: DrawerKey): Observable<DrawerCloseEvent>;
  reset(keys?: DrawerKey | readonly DrawerKey[]): void;
  evict(key: DrawerKey): void;
  debugLog(message: string, details?: unknown): void;
}

/**
 * Coordinates one physical drawer widget (`MatDrawer`, `MatSidenav`, or any `DrawerLike`
 * or headless host) with one or more logical drawer keys.
 *
 * Responsibilities:
 * - Mutual exclusion across keys sharing one physical drawer (switching keys never leaves
 *   the previous key stuck at `open: true`).
 * - Two-way synchronization with `closedStart` / `openedChange` (backdrop clicks & ESC).
 * - Re-opening the physical drawer if a `beforeClose` guard rejects a backdrop/ESC close.
 * - Parent-child cascade close for nested drawers (`parentKey`).
 * - Complete teardown on `dispose()` / `DestroyRef` without leaking subscriptions or stale state.
 */
export class DrawerHostController {
  private readonly managedKeys: readonly DrawerKey[];
  private readonly subscriptions = new Subscription();
  private readonly _activeKey$ = new BehaviorSubject<DrawerKey | null>(null);
  private readonly _isOpen$ = new BehaviorSubject<boolean>(false);
  private readonly _data$ = new BehaviorSubject<unknown>(undefined);

  private isSyncingFromService = false;
  private _disposed = false;

  /** Emits the currently active drawer key managed by this host, or `null` when closed. */
  readonly activeKey$: Observable<DrawerKey | null> = this._activeKey$.asObservable();

  /** Emits whether any drawer key managed by this host is currently open. */
  readonly isOpen$: Observable<boolean> = this._isOpen$.asObservable();

  /** Emits the data payload of the currently active drawer key, or `undefined` when closed. */
  readonly data$: Observable<unknown> = this._data$.asObservable();

  constructor(
    private readonly manager: DrawerHostManagerBridge,
    private readonly drawer: DrawerLike | null | undefined,
    keys: DrawerKey | readonly DrawerKey[],
    private readonly options: DrawerBindOptions = {},
  ) {
    const rawKeys = Array.isArray(keys) ? keys : [keys];
    this.managedKeys = Array.from(
      new Set(rawKeys.map((k) => k.trim()).filter((k) => k.length > 0)),
    );

    const resetOnInit = this.options.resetOnInit ?? true;
    if (resetOnInit && this.managedKeys.length > 0) {
      this.manager.reset(this.managedKeys);
      this.closePhysicalDrawer();
    }

    this.initKeyListeners();
    this.initDrawerCloseListener();
    this.initParentListener();

    if (this.options.destroyRef) {
      this.options.destroyRef.onDestroy(() => this.dispose());
    }
  }

  /** Currently active drawer key on this host, or `null` when closed. */
  get activeKey(): DrawerKey | null {
    return this._activeKey$.getValue();
  }

  /** Whether any key bound to this host is currently open. */
  get isOpen(): boolean {
    return this._isOpen$.getValue();
  }

  /** Latest data payload for the currently active key on this host. */
  get data(): unknown {
    return this._data$.getValue();
  }

  /** Whether this host controller has been disposed. */
  get isDisposed(): boolean {
    return this._disposed;
  }

  /** Read-only list of keys managed by this host. */
  get keys(): readonly DrawerKey[] {
    return this.managedKeys;
  }

  /** Returns `true` if `key` is currently the active open drawer on this host. */
  isKeyOpen(key: DrawerKey): boolean {
    return this.activeKey === key && this.isOpen;
  }

  /**
   * Closes whichever key is currently active on this host.
   */
  close<TResult = unknown>(
    result?: TResult,
    options?: DrawerCloseOptions,
  ): Promise<boolean> {
    const currentKey = this.activeKey;
    if (!currentKey) {
      return Promise.resolve(true);
    }
    return this.manager.close(currentKey, result, options);
  }

  /**
   * Tears down all subscriptions, closes any open managed drawers (unless `closeOnDestroy: false`),
   * and optionally evicts managed keys from the registry.
   */
  dispose(): void {
    if (this._disposed) {
      return;
    }

    this._disposed = true;
    this.subscriptions.unsubscribe();

    const closeOnDestroy = this.options.closeOnDestroy ?? true;
    if (closeOnDestroy) {
      for (const key of this.managedKeys) {
        void this.manager.close(key, undefined, {
          force: true,
          reason: 'host-destroyed',
        });
      }
      this.closePhysicalDrawer();
    }

    if (this.options.evictOnDestroy) {
      for (const key of this.managedKeys) {
        this.manager.evict(key);
      }
    }

    this.updateActiveState(null, undefined);
    this._activeKey$.complete();
    this._isOpen$.complete();
    this._data$.complete();
  }

  private initKeyListeners(): void {
    for (const key of this.managedKeys) {
      const sub = this.manager.selectState(key).subscribe((state) => {
        if (this._disposed) {
          return;
        }

        if (state.open) {
          const previousKey = this.activeKey;
          this.updateActiveState(key, state.data);
          this.openPhysicalDrawer();

          // Enforce mutual exclusion when multiple keys share one physical drawer.
          if (previousKey && previousKey !== key) {
            this.manager.debugLog(
              `Host switching active drawer "${previousKey}" -> "${key}"`,
            );
            void this.manager.close(previousKey, undefined, {
              force: true,
              reason: 'replaced',
            });
          }
        } else if (this.activeKey === key) {
          this.updateActiveState(null, undefined);
          this.closePhysicalDrawer();
        }
      });

      this.subscriptions.add(sub);
    }
  }

  private initDrawerCloseListener(): void {
    if (!this.drawer) {
      return;
    }

    const handleExternalClose = (): void => {
      if (this._disposed || this.isSyncingFromService) {
        return;
      }

      const keyToClose = this.activeKey;
      if (!keyToClose) {
        return;
      }

      this.manager.debugLog(
        `External close detected (backdrop/ESC) for "${keyToClose}"`,
      );

      void this.manager
        .close(keyToClose, undefined, { reason: 'backdrop-or-escape' })
        .then((closed) => {
          // If a beforeClose guard prevented closing, restore the physical drawer open.
          if (!closed && !this._disposed && this.activeKey === keyToClose) {
            this.openPhysicalDrawer();
          }
        });
    };

    if (this.drawer.closedStart) {
      this.subscriptions.add(
        this.drawer.closedStart.subscribe(() => handleExternalClose()),
      );
    } else if (this.drawer.openedChange) {
      this.subscriptions.add(
        this.drawer.openedChange.subscribe((opened) => {
          if (!opened) {
            handleExternalClose();
          }
        }),
      );
    }
  }

  private initParentListener(): void {
    const parentKey = this.options.parentKey;
    if (!parentKey) {
      return;
    }

    const sub = this.manager.onClose(parentKey).subscribe(() => {
      if (this._disposed) {
        return;
      }

      const activeKey = this.activeKey;
      if (activeKey) {
        this.manager.debugLog(
          `Parent drawer "${parentKey}" closed -> cascading close to "${activeKey}"`,
        );
        void this.manager.close(activeKey, undefined, {
          force: true,
          reason: 'parent-closed',
        });
      }
    });

    this.subscriptions.add(sub);
  }

  private openPhysicalDrawer(): void {
    if (!this.drawer) {
      return;
    }
    this.runSynced(() => {
      if (this.drawer?.opened !== true) {
        this.drawer?.open();
      }
    });
  }

  private closePhysicalDrawer(): void {
    if (!this.drawer) {
      return;
    }
    this.runSynced(() => {
      if (this.drawer?.opened !== false) {
        this.drawer?.close();
      }
    });
  }

  private runSynced(action: () => void): void {
    this.isSyncingFromService = true;
    try {
      action();
    } finally {
      this.isSyncingFromService = false;
    }
  }

  private updateActiveState(key: DrawerKey | null, data: unknown): void {
    const prevKey = this._activeKey$.getValue();
    const prevData = this._data$.getValue();
    const isOpen = key !== null;

    if (prevKey !== key) {
      this._activeKey$.next(key);
    }
    if (this._isOpen$.getValue() !== isOpen) {
      this._isOpen$.next(isOpen);
    }
    if (prevData !== data || prevKey !== key) {
      this._data$.next(data);
    }

    if (prevKey !== key || prevData !== data) {
      this.options.onActiveChange?.(key, data);
    }
  }
}

import { DestroyRef, Inject, Injectable, OnDestroy, Optional } from '@angular/core';
import {
  BehaviorSubject,
  Observable,
  Subject,
  Subscription,
  TeardownLogic,
  firstValueFrom,
  isObservable,
} from 'rxjs';
import { distinctUntilChanged, filter, map } from 'rxjs/operators';
import {
  DrawerHostController,
  DrawerHostManagerBridge,
} from '../core/drawer-host-controller';
import { DrawerRef } from '../core/drawer-ref';
import {
  DrawerBeforeCloseContext,
  DrawerBindOptions,
  DrawerCloseEvent,
  DrawerCloseGuard,
  DrawerCloseOptions,
  DrawerKey,
  DrawerLike,
  DrawerOpenOptions,
  DrawerReopenPolicy,
  DrawerState,
  NgxDrawerLifecycleConfig,
} from '../models/drawer.types';
import { NGX_DRAWER_LIFECYCLE_CONFIG } from '../tokens/drawer.tokens';

interface DrawerEntry {
  readonly state$: BehaviorSubject<DrawerState<unknown>>;
  activeRef: DrawerRef<unknown, unknown> | null;
  parentKey?: DrawerKey;
  readonly keyGuards: Set<DrawerCloseGuard<unknown>>;
  readonly sessionGuards: Set<DrawerCloseGuard<unknown>>;
  pendingClose: Promise<boolean> | null;
}

/**
 * Minimal duck-typed router interface so `connectRouter()` works with
 * Angular's `Router` without requiring `@angular/router` as a hard dependency.
 */
export interface NavigationRouterLike {
  readonly events: Observable<unknown>;
}

/**
 * Centralized, leak-free drawer lifecycle manager for Angular.
 *
 * Provided in `'root'` by default, and may also be provided at a component or
 * feature level to create completely isolated drawer scopes.
 */
@Injectable({
  providedIn: 'root',
})
export class DrawerLifecycleManagerService
  implements OnDestroy, DrawerHostManagerBridge
{
  private readonly entries = new Map<DrawerKey, DrawerEntry>();
  private readonly openStack: DrawerKey[] = [];
  private readonly _activeKeys$ = new BehaviorSubject<readonly DrawerKey[]>([]);
  private readonly _opened$ = new Subject<DrawerState<unknown>>();
  private readonly _closed$ = new Subject<DrawerCloseEvent<unknown>>();
  private readonly internalSubscriptions = new Subscription();

  private sessionCounter = 0;
  private readonly defaultReopenPolicy: DrawerReopenPolicy;
  private readonly debugEnabled: boolean;

  /** Ordered stack of currently open drawer keys (oldest -> most recently opened). */
  readonly activeKeys$: Observable<readonly DrawerKey[]> =
    this._activeKeys$.asObservable();

  /** Most recently opened (topmost) drawer key, or `null` when no drawer is open. */
  readonly activeKey$: Observable<DrawerKey | null> = this._activeKeys$.pipe(
    map((keys) => (keys.length > 0 ? keys[keys.length - 1] : null)),
    distinctUntilChanged(),
  );

  /** Emits `true` when at least one drawer is open. */
  readonly hasOpenDrawer$: Observable<boolean> = this._activeKeys$.pipe(
    map((keys) => keys.length > 0),
    distinctUntilChanged(),
  );

  constructor(
    @Optional()
    @Inject(NGX_DRAWER_LIFECYCLE_CONFIG)
    config?: NgxDrawerLifecycleConfig | null,
  ) {
    this.defaultReopenPolicy = config?.defaultReopenPolicy ?? 'restart-session';
    this.debugEnabled = config?.debug ?? false;
  }

  /**
   * Opens a drawer by key with optional typed data payload and options.
   * Returns a `DrawerRef` handle for subscribing to `afterClosed()`, updating data,
   * registering guards, or tracking session-scoped subscriptions.
   */
  open<TData = unknown, TResult = unknown>(
    key: DrawerKey,
    data?: TData,
    options?: Omit<DrawerOpenOptions<TData, TResult>, 'data'>,
  ): DrawerRef<TData, TResult> {
    return this.openWithOptions<TData, TResult>(key, {
      ...options,
      data,
    });
  }

  /**
   * Opens a drawer using a single options object.
   */
  openWithOptions<TData = unknown, TResult = unknown>(
    key: DrawerKey,
    options: DrawerOpenOptions<TData, TResult> = {},
  ): DrawerRef<TData, TResult> {
    const normalizedKey = this.normalizeKey(key);
    const entry = this.getOrCreateEntry(normalizedKey);
    const currentState = entry.state$.getValue();
    const policy = options.reopenPolicy ?? this.defaultReopenPolicy;

    if (currentState.open && entry.activeRef) {
      if (policy === 'ignore') {
        this.debugLog(`Ignoring open("${normalizedKey}") — already open`);
        return entry.activeRef as DrawerRef<TData, TResult>;
      }

      if (policy === 'update-data') {
        this.debugLog(`Updating data in place for open drawer "${normalizedKey}"`);
        if ('data' in options) {
          this.updateData(normalizedKey, options.data as TData);
        }
        if (options.parentKey !== undefined) {
          entry.parentKey = options.parentKey;
        }
        if (options.beforeClose) {
          entry.activeRef.beforeClose(
            options.beforeClose as DrawerCloseGuard<unknown>,
          );
        }
        this.pushToOpenStack(normalizedKey);
        return entry.activeRef as DrawerRef<TData, TResult>;
      }

      // 'restart-session': finalize the previous session cleanly without emitting open:false
      // so the physical drawer stays smoothly open while previous in-flight work cancels.
      const prevRef = entry.activeRef;
      const prevSessionId = currentState.sessionId;
      entry.activeRef = null;
      entry.sessionGuards.clear();
      entry.pendingClose = null;

      const replacedEvent: DrawerCloseEvent<unknown> = {
        key: normalizedKey,
        result: undefined,
        reason: 'replaced',
        sessionId: prevSessionId,
      };
      prevRef._finalizeClose(replacedEvent);
      this._closed$.next(replacedEvent);
    }

    const sessionId = ++this.sessionCounter;
    entry.parentKey = options.parentKey;
    entry.sessionGuards.clear();
    entry.pendingClose = null;

    const ref = new DrawerRef<TData, TResult>(
      normalizedKey,
      sessionId,
      options.data,
      {
        close: (result, closeOptions) =>
          this.closeForSession(normalizedKey, sessionId, result, closeOptions),
        updateData: (nextData) => this.updateDataForSession(normalizedKey, sessionId, nextData),
        registerGuard: (guard) => {
          const typedGuard = guard as DrawerCloseGuard<unknown>;
          entry.sessionGuards.add(typedGuard);
          return () => {
            entry.sessionGuards.delete(typedGuard);
          };
        },
      },
    );

    if (options.beforeClose) {
      ref.beforeClose(options.beforeClose);
    }

    entry.activeRef = ref as DrawerRef<unknown, unknown>;

    const nextState: DrawerState<unknown> = {
      key: normalizedKey,
      open: true,
      data: options.data,
      sessionId,
    };

    this.pushToOpenStack(normalizedKey);
    this.debugLog(`Opened drawer "${normalizedKey}" (session #${sessionId})`, options.data);

    entry.state$.next(nextState);
    this._opened$.next(nextState);

    return ref;
  }

  /**
   * Closes a drawer by key, evaluating any registered `beforeClose` guards unless
   * `{ force: true }` is passed.
   *
   * Safe to call multiple times or from inside `ngOnDestroy` (idempotent).
   *
   * @returns `true` if closed (or already closed), `false` if prevented by a guard.
   */
  close<TResult = unknown>(
    key: DrawerKey,
    result?: TResult,
    options: DrawerCloseOptions = {},
  ): Promise<boolean> {
    const normalizedKey = this.normalizeKey(key);
    const entry = this.entries.get(normalizedKey);
    if (!entry || !entry.state$.getValue().open) {
      return Promise.resolve(true);
    }

    const sessionId = entry.state$.getValue().sessionId;
    return this.closeForSession(normalizedKey, sessionId, result, options);
  }

  /**
   * Closes the most recently opened (topmost) drawer.
   * Handy inside child drawer components that shouldn't need to hardcode a drawer key.
   */
  closeActive<TResult = unknown>(
    result?: TResult,
    options?: DrawerCloseOptions,
  ): Promise<boolean> {
    const topKey =
      this.openStack.length > 0 ? this.openStack[this.openStack.length - 1] : null;
    if (!topKey) {
      return Promise.resolve(true);
    }
    return this.close(topKey, result, options);
  }

  /**
   * Closes all currently open drawers in LIFO order (inner/nested drawers first).
   * When `options.force` is `true`, all drawers close synchronously before resolving.
   *
   * @returns `true` if all open drawers closed, or `false` if any guard blocked closing.
   */
  closeAll(options: DrawerCloseOptions = {}): Promise<boolean> {
    const keysToClose = [...this.openStack].reverse();
    if (keysToClose.length === 0) {
      return Promise.resolve(true);
    }

    if (options.force) {
      const reason = options.reason ?? 'programmatic';
      for (const key of keysToClose) {
        const entry = this.entries.get(key);
        if (entry && entry.state$.getValue().open) {
          entry.pendingClose = null;
          this.finalizeCloseSync(key, entry, undefined, reason);
        }
      }
      return Promise.resolve(true);
    }

    return (async () => {
      let allClosed = true;
      for (const key of keysToClose) {
        const closed = await this.close(key, undefined, options);
        if (!closed) {
          allClosed = false;
        }
      }
      return allClosed;
    })();
  }

  /**
   * Toggles a drawer open or closed.
   */
  toggle<TData = unknown, TResult = unknown>(
    key: DrawerKey,
    data?: TData,
  ): DrawerRef<TData, TResult> | Promise<boolean> {
    if (this.isOpen(key)) {
      return this.close(key);
    }
    return this.open<TData, TResult>(key, data);
  }

  /**
   * Safely switches from `fromKey` to `toKey`, awaiting any `beforeClose` guards
   * on `fromKey` before opening `toKey`.
   *
   * @returns The new `DrawerRef` if switching succeeded, or `null` if blocked by a guard.
   */
  async switchTo<TData = unknown, TResult = unknown>(
    fromKey: DrawerKey,
    toKey: DrawerKey,
    data?: TData,
    options?: Omit<DrawerOpenOptions<TData, TResult>, 'data'>,
  ): Promise<DrawerRef<TData, TResult> | null> {
    if (this.isOpen(fromKey)) {
      const closed = await this.close(fromKey, undefined, { reason: 'replaced' });
      if (!closed) {
        return null;
      }
    }
    return this.open<TData, TResult>(toKey, data, options);
  }

  /**
   * Returns a read-only Observable of the full `DrawerState` for `key`.
   */
  selectState<TData = unknown>(key: DrawerKey): Observable<DrawerState<TData>> {
    const normalizedKey = this.normalizeKey(key);
    return this.getOrCreateEntry(normalizedKey)
      .state$.asObservable() as Observable<DrawerState<TData>>;
  }

  /**
   * Returns a read-only Observable of whether `key` is currently open.
   */
  isOpen$(key: DrawerKey): Observable<boolean> {
    return this.selectState(key).pipe(
      map((state) => state.open),
      distinctUntilChanged(),
    );
  }

  /**
   * Synchronously checks whether `key` is currently open.
   */
  isOpen(key: DrawerKey): boolean {
    const entry = this.entries.get(this.normalizeKey(key));
    return entry ? entry.state$.getValue().open : false;
  }

  /**
   * Returns a read-only Observable of the latest data payload for `key`.
   */
  data$<TData = unknown>(key: DrawerKey): Observable<TData | undefined> {
    return this.selectState<TData>(key).pipe(
      map((state) => state.data),
      distinctUntilChanged(),
    );
  }

  /**
   * Synchronously returns the latest data payload for `key`.
   */
  getData<TData = unknown>(key: DrawerKey): TData | undefined {
    const entry = this.entries.get(this.normalizeKey(key));
    return entry ? (entry.state$.getValue().data as TData | undefined) : undefined;
  }

  /**
   * Updates the data payload of an already-open drawer without restarting its session.
   */
  updateData<TData = unknown>(key: DrawerKey, data: TData): void {
    const normalizedKey = this.normalizeKey(key);
    const entry = this.entries.get(normalizedKey);
    if (!entry || !entry.state$.getValue().open) {
      return;
    }
    this.updateDataForSession(normalizedKey, entry.state$.getValue().sessionId, data);
  }

  /**
   * Returns the active `DrawerRef` for `key` if currently open, otherwise `null`.
   */
  getActiveRef<TData = unknown, TResult = unknown>(
    key: DrawerKey,
  ): DrawerRef<TData, TResult> | null {
    const entry = this.entries.get(this.normalizeKey(key));
    return (entry?.activeRef as DrawerRef<TData, TResult> | null) ?? null;
  }

  /**
   * Snapshot of currently open drawer keys (oldest -> topmost).
   */
  getActiveKeys(): readonly DrawerKey[] {
    return this._activeKeys$.getValue();
  }

  /**
   * Emits whenever a drawer opens (filtered to `key` if provided).
   */
  onOpen<TData = unknown>(key?: DrawerKey): Observable<DrawerState<TData>> {
    if (key === undefined) {
      return this._opened$.asObservable() as Observable<DrawerState<TData>>;
    }
    const normalizedKey = this.normalizeKey(key);
    return this._opened$.pipe(
      filter((state) => state.key === normalizedKey),
    ) as Observable<DrawerState<TData>>;
  }

  /**
   * Emits whenever a drawer closes (filtered to `key` if provided).
   */
  onClose<TResult = unknown>(key?: DrawerKey): Observable<DrawerCloseEvent<TResult>> {
    if (key === undefined) {
      return this._closed$.asObservable() as Observable<DrawerCloseEvent<TResult>>;
    }
    const normalizedKey = this.normalizeKey(key);
    return this._closed$.pipe(
      filter((event) => event.key === normalizedKey),
    ) as Observable<DrawerCloseEvent<TResult>>;
  }

  /**
   * Emits `void` once when the current open session for `key` closes (or immediately
   * if `key` is not currently open). Ideal for `takeUntil(drawerManager.onCloseSignal(key))`.
   */
  onCloseSignal(key: DrawerKey): Observable<void> {
    const ref = this.getActiveRef(key);
    if (!ref) {
      return new Observable<void>((subscriber) => {
        subscriber.next();
        subscriber.complete();
      });
    }
    return ref.onClose();
  }

  /**
   * Tracks a subscription or cleanup callback against the active session of `key`.
   * Automatically unsubscribed when that session closes. If `key` is not open,
   * cleans up immediately to prevent memory leaks.
   */
  track(key: DrawerKey, teardown: TeardownLogic): void {
    const ref = this.getActiveRef(key);
    if (!ref) {
      const immediate = new Subscription();
      immediate.add(teardown);
      immediate.unsubscribe();
      return;
    }
    ref.track(teardown);
  }

  /**
   * Registers a persistent `beforeClose` guard for `key` (e.g., unsaved form check).
   * Pass `destroyRef` to auto-unregister when the calling component is destroyed.
   *
   * @returns An unregister function.
   */
  registerBeforeClose<TResult = unknown>(
    key: DrawerKey,
    guard: DrawerCloseGuard<TResult>,
    destroyRef?: DestroyRef,
  ): () => void {
    const normalizedKey = this.normalizeKey(key);
    const entry = this.getOrCreateEntry(normalizedKey);
    const typedGuard = guard as DrawerCloseGuard<unknown>;
    entry.keyGuards.add(typedGuard);

    const unregister = () => {
      entry.keyGuards.delete(typedGuard);
    };

    if (destroyRef) {
      destroyRef.onDestroy(unregister);
    }

    return unregister;
  }

  /**
   * Binds a physical drawer widget (`MatDrawer`, `MatSidenav`, or any `DrawerLike`)
   * to one or more logical drawer keys with full lifecycle management.
   */
  bind(
    drawer: DrawerLike | null | undefined,
    keys: DrawerKey | readonly DrawerKey[],
    options?: DrawerBindOptions,
  ): DrawerHostController {
    return new DrawerHostController(this, drawer, keys, options);
  }

  /**
   * Connects an Angular `Router` (or any `{ events: Observable }` navigation source)
   * so all open drawers close automatically on `NavigationStart`.
   *
   * @returns An unsubscribe function.
   */
  connectRouter(
    router: NavigationRouterLike,
    options: { destroyRef?: DestroyRef; force?: boolean } = {},
  ): () => void {
    const sub = router.events.subscribe((event) => {
      if (this.isNavigationStartEvent(event)) {
        this.debugLog('Route navigation detected -> closing all drawers');
        void this.closeAll({
          force: options.force ?? true,
          reason: 'route-change',
        });
      }
    });

    this.internalSubscriptions.add(sub);

    const disconnect = () => {
      sub.unsubscribe();
      this.internalSubscriptions.remove(sub);
    };

    if (options.destroyRef) {
      options.destroyRef.onDestroy(disconnect);
    }

    return disconnect;
  }

  /**
   * Resets one, several, or all drawer keys to closed (`reason: 'reset'`),
   * forcing cleanup of any stale sessions.
   */
  reset(keys?: DrawerKey | readonly DrawerKey[]): void {
    const targetKeys =
      keys === undefined
        ? Array.from(this.entries.keys())
        : Array.isArray(keys)
          ? keys
          : [keys];

    for (const key of targetKeys) {
      const normalizedKey = this.normalizeKey(key);
      const entry = this.entries.get(normalizedKey);
      if (entry && entry.state$.getValue().open) {
        this.finalizeCloseSync(normalizedKey, entry, undefined, 'reset');
      }
    }
  }

  /**
   * Removes an idle drawer key from the internal registry to free memory.
   * No-op if the key is currently open or still has active observers.
   */
  evict(key: DrawerKey): void {
    const normalizedKey = this.normalizeKey(key);
    const entry = this.entries.get(normalizedKey);
    if (!entry) {
      return;
    }

    const state = entry.state$.getValue();
    if (state.open || entry.state$.observed || entry.keyGuards.size > 0) {
      return;
    }

    entry.state$.complete();
    this.entries.delete(normalizedKey);
  }

  ngOnDestroy(): void {
    this.reset();
    this.internalSubscriptions.unsubscribe();

    for (const entry of this.entries.values()) {
      entry.state$.complete();
      entry.keyGuards.clear();
      entry.sessionGuards.clear();
    }
    this.entries.clear();
    this.openStack.length = 0;

    this._activeKeys$.complete();
    this._opened$.complete();
    this._closed$.complete();
  }

  /** @internal */
  debugLog(message: string, details?: unknown): void {
    if (!this.debugEnabled) {
      return;
    }
    if (details !== undefined) {
      console.debug(`[ngx-drawer-life-cycle-manager] ${message}`, details);
    } else {
      console.debug(`[ngx-drawer-life-cycle-manager] ${message}`);
    }
  }

  private closeForSession<TResult>(
    key: DrawerKey,
    sessionId: number,
    result: TResult | undefined,
    options: DrawerCloseOptions = {},
  ): Promise<boolean> {
    const entry = this.entries.get(key);
    if (!entry) {
      return Promise.resolve(true);
    }

    const currentState = entry.state$.getValue();
    if (!currentState.open || currentState.sessionId !== sessionId) {
      return Promise.resolve(true);
    }

    const reason = options.reason ?? 'programmatic';
    const force = options.force ?? false;

    if (force) {
      entry.pendingClose = null;
      this.finalizeCloseSync(key, entry, result, reason);
      return Promise.resolve(true);
    }

    // Deduplicate concurrent guarded closes for the same session.
    if (entry.pendingClose) {
      return entry.pendingClose;
    }

    const guards = [
      ...Array.from(entry.sessionGuards),
      ...Array.from(entry.keyGuards),
    ];

    if (guards.length === 0) {
      this.finalizeCloseSync(key, entry, result, reason);
      return Promise.resolve(true);
    }

    const context: DrawerBeforeCloseContext<TResult> = {
      key,
      result,
      reason,
    };

    const closePromise = this.evaluateGuards(guards, context)
      .then((allowed) => {
        if (entry.pendingClose === closePromise) {
          entry.pendingClose = null;
        }

        // Verify the same session is still open after async guards finished.
        const latestState = entry.state$.getValue();
        if (!latestState.open || latestState.sessionId !== sessionId) {
          return true;
        }

        if (!allowed) {
          this.debugLog(`Close prevented by beforeClose guard for "${key}"`);
          return false;
        }

        this.finalizeCloseSync(key, entry, result, reason);
        return true;
      })
      .catch((error) => {
        if (entry.pendingClose === closePromise) {
          entry.pendingClose = null;
        }
        throw error;
      });

    entry.pendingClose = closePromise;
    return closePromise;
  }

  private async evaluateGuards<TResult>(
    guards: DrawerCloseGuard<unknown>[],
    context: DrawerBeforeCloseContext<TResult>,
  ): Promise<boolean> {
    for (const guard of guards) {
      const decision = guard(context as DrawerBeforeCloseContext<unknown>);
      let allowed: boolean;

      if (isObservable(decision)) {
        allowed = await firstValueFrom(decision);
      } else {
        allowed = await Promise.resolve(decision);
      }

      if (allowed === false) {
        return false;
      }
    }
    return true;
  }

  private finalizeCloseSync(
    key: DrawerKey,
    entry: DrawerEntry,
    result: unknown,
    reason: DrawerCloseEvent['reason'],
  ): void {
    const currentState = entry.state$.getValue();
    if (!currentState.open) {
      return;
    }

    const ref = entry.activeRef;
    const sessionId = currentState.sessionId;

    // Clear state & refs first so re-entrant close() calls inside ngOnDestroy are safe no-ops.
    entry.activeRef = null;
    entry.sessionGuards.clear();
    entry.pendingClose = null;
    entry.parentKey = undefined;

    this.removeFromOpenStack(key);

    const closedState: DrawerState<unknown> = {
      key,
      open: false,
      data: undefined,
      sessionId,
      lastCloseReason: reason,
    };

    const closeEvent: DrawerCloseEvent<unknown> = {
      key,
      result,
      reason,
      sessionId,
    };

    this.debugLog(`Closed drawer "${key}" (session #${sessionId}, reason: ${reason})`);

    entry.state$.next(closedState);
    ref?._finalizeClose(closeEvent);
    this._closed$.next(closeEvent);

    // Cascade close to any open child drawers bound to this parentKey.
    this.cascadeCloseChildren(key);
  }

  private cascadeCloseChildren(parentKey: DrawerKey): void {
    const childKeys: DrawerKey[] = [];
    for (const [candidateKey, candidateEntry] of this.entries.entries()) {
      if (
        candidateKey !== parentKey &&
        candidateEntry.parentKey === parentKey &&
        candidateEntry.state$.getValue().open
      ) {
        childKeys.push(candidateKey);
      }
    }

    for (const childKey of childKeys) {
      const childEntry = this.entries.get(childKey);
      if (childEntry && childEntry.state$.getValue().open) {
        this.finalizeCloseSync(childKey, childEntry, undefined, 'parent-closed');
      }
    }
  }

  private updateDataForSession<TData>(
    key: DrawerKey,
    sessionId: number,
    data: TData,
  ): void {
    const entry = this.entries.get(key);
    if (!entry) {
      return;
    }
    const current = entry.state$.getValue();
    if (!current.open || current.sessionId !== sessionId) {
      return;
    }

    entry.state$.next({
      ...current,
      data,
    });
    entry.activeRef?._notifyDataChanged(data);
  }

  private getOrCreateEntry(key: DrawerKey): DrawerEntry {
    let entry = this.entries.get(key);
    if (!entry) {
      entry = {
        state$: new BehaviorSubject<DrawerState<unknown>>({
          key,
          open: false,
          data: undefined,
          sessionId: 0,
        }),
        activeRef: null,
        keyGuards: new Set(),
        sessionGuards: new Set(),
        pendingClose: null,
      };
      this.entries.set(key, entry);
    }
    return entry;
  }

  private pushToOpenStack(key: DrawerKey): void {
    const existingIndex = this.openStack.indexOf(key);
    if (existingIndex !== -1) {
      this.openStack.splice(existingIndex, 1);
    }
    this.openStack.push(key);
    this._activeKeys$.next([...this.openStack]);
  }

  private removeFromOpenStack(key: DrawerKey): void {
    const existingIndex = this.openStack.indexOf(key);
    if (existingIndex !== -1) {
      this.openStack.splice(existingIndex, 1);
      this._activeKeys$.next([...this.openStack]);
    }
  }

  private normalizeKey(key: DrawerKey): DrawerKey {
    const trimmed = key.trim();
    if (!trimmed) {
      throw new Error('Drawer key must be a non-empty string.');
    }
    return trimmed;
  }

  private isNavigationStartEvent(event: unknown): boolean {
    if (!event || typeof event !== 'object') {
      return false;
    }
    const candidate = event as {
      type?: number;
      constructor?: { name?: string };
      navigationTrigger?: unknown;
    };
    // Angular Router NavigationStart has `type === 0` (EventType.NavigationStart) or `navigationTrigger`
    return (
      candidate.type === 0 ||
      'navigationTrigger' in candidate ||
      candidate.constructor?.name === 'NavigationStart'
    );
  }
}

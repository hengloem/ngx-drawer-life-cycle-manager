import { BehaviorSubject, Observable, Subject, Subscription, TeardownLogic } from 'rxjs';
import { map } from 'rxjs/operators';
import {
  DrawerCloseEvent,
  DrawerCloseGuard,
  DrawerCloseOptions,
  DrawerKey,
} from '../models/drawer.types';

/**
 * Internal bridge callbacks connecting `DrawerRef` back to `DrawerLifecycleManagerService`.
 * @internal
 */
export interface DrawerRefBridge<TData, TResult> {
  close: (result?: TResult, options?: DrawerCloseOptions) => Promise<boolean>;
  updateData: (data: TData) => void;
  registerGuard: (guard: DrawerCloseGuard<TResult>) => () => void;
}

/**
 * Handle for a single open drawer session, modeled after `MatDialogRef`.
 *
 * Provides typed access to the session's payload, close result (`afterClosed()`),
 * automatic subscription cleanup (`track()`, `onClose()`), and close guards.
 */
export class DrawerRef<TData = unknown, TResult = unknown> {
  private readonly _data$: BehaviorSubject<TData | undefined>;
  private readonly _closedEvent$ = new Subject<DrawerCloseEvent<TResult>>();
  private readonly _closedSignal$ = new Subject<void>();
  private readonly _sessionSubscriptions = new Subscription();
  private _isOpen = true;

  /** Observable stream of this session's data payload. */
  readonly data$: Observable<TData | undefined>;

  constructor(
    public readonly key: DrawerKey,
    public readonly sessionId: number,
    initialData: TData | undefined,
    private readonly bridge: DrawerRefBridge<TData, TResult>,
  ) {
    this._data$ = new BehaviorSubject<TData | undefined>(initialData);
    this.data$ = this._data$.asObservable();
  }

  /** Latest data payload for this session. */
  get data(): TData | undefined {
    return this._data$.getValue();
  }

  /** Whether this specific session is still open. */
  get isOpen(): boolean {
    return this._isOpen;
  }

  /**
   * Requests closing this drawer session, optionally returning a result to
   * `afterClosed()` subscribers.
   *
   * @returns `true` if the drawer closed, or `false` if blocked by a `beforeClose` guard.
   */
  close(result?: TResult, options?: DrawerCloseOptions): Promise<boolean> {
    if (!this._isOpen) {
      return Promise.resolve(true);
    }
    return this.bridge.close(result, options);
  }

  /**
   * Updates the data payload for this open session.
   */
  updateData(data: TData): void {
    if (!this._isOpen) {
      return;
    }
    this.bridge.updateData(data);
  }

  /**
   * Emits the close result once when this session closes, then completes.
   */
  afterClosed(): Observable<TResult | undefined> {
    return this._closedEvent$.pipe(map((event) => event.result));
  }

  /**
   * Emits the full `DrawerCloseEvent` (including `reason`, `result`, and `sessionId`)
   * once when this session closes, then completes.
   */
  afterClosedEvent(): Observable<DrawerCloseEvent<TResult>> {
    return this._closedEvent$.asObservable();
  }

  /**
   * Emits `void` once and completes when this session closes.
   * Ideal for `takeUntil(drawerRef.onClose())`.
   */
  onClose(): Observable<void> {
    if (!this._isOpen) {
      return new Observable<void>((subscriber) => {
        subscriber.next();
        subscriber.complete();
      });
    }
    return this._closedSignal$.asObservable();
  }

  /**
   * Registers a `beforeClose` guard scoped strictly to this open session.
   * Automatically unregistered when the session closes.
   *
   * @returns An unregister function.
   */
  beforeClose(guard: DrawerCloseGuard<TResult>): () => void {
    if (!this._isOpen) {
      return () => {};
    }
    const unregister = this.bridge.registerGuard(guard);
    this.track(unregister);
    return unregister;
  }

  /**
   * Tracks a subscription or cleanup callback that automatically runs when this
   * session closes. If the session is already closed, cleanup runs immediately.
   */
  track(teardown: TeardownLogic): void {
    if (!this._isOpen) {
      const immediate = new Subscription();
      immediate.add(teardown);
      immediate.unsubscribe();
      return;
    }
    this._sessionSubscriptions.add(teardown);
  }

  /**
   * @internal Updates internal data subject from the manager service.
   */
  _notifyDataChanged(data: TData | undefined): void {
    if (this._isOpen) {
      this._data$.next(data);
    }
  }

  /**
   * @internal Finalizes the session and notifies all lifecycle streams.
   */
  _finalizeClose(event: DrawerCloseEvent<TResult>): void {
    if (!this._isOpen) {
      return;
    }

    this._isOpen = false;
    this._closedSignal$.next();
    this._closedSignal$.complete();

    this._closedEvent$.next(event);
    this._closedEvent$.complete();

    this._data$.complete();
    this._sessionSubscriptions.unsubscribe();
  }
}

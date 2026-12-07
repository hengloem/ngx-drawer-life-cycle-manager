import { Observable, Subject, Subscription, TeardownLogic } from 'rxjs';

/**
 * Reusable, leak-free lifecycle scope for drawers.
 *
 * Unlike a single-shot `Subject` that stays permanently completed after the first
 * close, `DrawerLifecycleScope` cleanly separates:
 * - **Session lifecycle** (`activate()` / `deactivate()` / `onClose()` / `track()`):
 *   recreated cleanly on every drawer open so reopening works reliably forever.
 * - **Host lifecycle** (`onDestroy()` / `trackHost()` / `dispose()`):
 *   lives until the host component itself is destroyed.
 */
export class DrawerLifecycleScope {
  private sessionClose$: Subject<void> | null = null;
  private sessionSubscriptions = new Subscription();

  private readonly hostDestroy$ = new Subject<void>();
  private readonly hostSubscriptions = new Subscription();

  private _sessionId = 0;
  private _disposed = false;

  /** Whether an open drawer session is currently active. */
  get isActive(): boolean {
    return this.sessionClose$ !== null && !this._disposed;
  }

  /** Whether the entire scope has been permanently disposed. */
  get isDisposed(): boolean {
    return this._disposed;
  }

  /** Monotonically increasing identifier for the current (or most recent) session. */
  get sessionId(): number {
    return this._sessionId;
  }

  /**
   * Starts a new active session. If a session is already active, it is cleanly
   * deactivated first before creating the new session.
   *
   * @returns The newly created `sessionId`.
   */
  activate(): number {
    if (this._disposed) {
      throw new Error('Cannot activate a disposed DrawerLifecycleScope.');
    }

    if (this.sessionClose$) {
      this.deactivate();
    }

    this._sessionId += 1;
    this.sessionClose$ = new Subject<void>();
    this.sessionSubscriptions = new Subscription();
    return this._sessionId;
  }

  /**
   * Ends the current open session, notifying `onClose()` subscribers and
   * unsubscribing all session-tracked teardowns. Safe to call repeatedly
   * (idempotent) and safe to follow with `activate()` on next open.
   */
  deactivate(): void {
    if (!this.sessionClose$) {
      return;
    }

    const closingSubject = this.sessionClose$;
    const subsToClean = this.sessionSubscriptions;

    // Clear references before emitting so re-entrant calls are safe no-ops.
    this.sessionClose$ = null;
    this.sessionSubscriptions = new Subscription();

    closingSubject.next();
    closingSubject.complete();
    subsToClean.unsubscribe();
  }

  /**
   * Emits once and completes when the current open session ends (or immediately
   * if no session is active or the scope is disposed).
   *
   * Ideal for `takeUntil(scope.onClose())` inside drawer content components.
   */
  onClose(): Observable<void> {
    if (this._disposed || !this.sessionClose$) {
      return new Observable<void>((subscriber) => {
        subscriber.next();
        subscriber.complete();
      });
    }
    return this.sessionClose$.asObservable();
  }

  /**
   * Emits once and completes only when `dispose()` is called (host teardown).
   *
   * Ideal for host-level listeners such as `drawer.closedStart`.
   */
  onDestroy(): Observable<void> {
    if (this._disposed) {
      return new Observable<void>((subscriber) => {
        subscriber.next();
        subscriber.complete();
      });
    }
    return this.hostDestroy$.asObservable();
  }

  /**
   * Tracks a subscription or teardown callback for the **current open session**.
   * Automatically unsubscribed when `deactivate()` or `dispose()` runs.
   * If called while inactive or disposed, the teardown runs immediately to prevent leaks.
   */
  track(teardown: TeardownLogic): void {
    if (this._disposed || !this.sessionClose$) {
      const immediate = new Subscription();
      immediate.add(teardown);
      immediate.unsubscribe();
      return;
    }
    this.sessionSubscriptions.add(teardown);
  }

  /**
   * Tracks a subscription or teardown callback for the **host lifetime**.
   * Automatically unsubscribed only when `dispose()` runs.
   */
  trackHost(teardown: TeardownLogic): void {
    if (this._disposed) {
      const immediate = new Subscription();
      immediate.add(teardown);
      immediate.unsubscribe();
      return;
    }
    this.hostSubscriptions.add(teardown);
  }

  /**
   * Permanently disposes both the active session (if any) and all host-level
   * listeners. Call this in `ngOnDestroy` or `DestroyRef.onDestroy`.
   */
  dispose(): void {
    if (this._disposed) {
      return;
    }

    this.deactivate();
    this._disposed = true;

    this.hostDestroy$.next();
    this.hostDestroy$.complete();
    this.hostSubscriptions.unsubscribe();
  }
}

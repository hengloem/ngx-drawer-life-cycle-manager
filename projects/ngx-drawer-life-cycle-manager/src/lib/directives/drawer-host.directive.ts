import {
  AfterViewInit,
  ChangeDetectorRef,
  Directive,
  EventEmitter,
  HostBinding,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
} from '@angular/core';
import { BehaviorSubject, Observable, Subscription } from 'rxjs';
import { DrawerHostController } from '../core/drawer-host-controller';
import {
  DrawerCloseEvent,
  DrawerCloseOptions,
  DrawerKey,
  DrawerLike,
  DrawerState,
} from '../models/drawer.types';
import { DrawerLifecycleManagerService } from '../services/drawer-lifecycle.service';

/**
 * Zero-boilerplate host directive that binds a physical drawer (`MatDrawer`, `MatSidenav`,
 * custom adapter, or headless container) to one or more logical drawer keys.
 *
 * Automatically handles:
 * - Stale state reset on init (`ngxDrawerResetOnInit`, default `true`)
 * - Mutual exclusion across multiple keys sharing one physical drawer
 * - Backdrop click & ESC key synchronization (including `beforeClose` guard recovery)
 * - Nested parent-child cascade closing (`ngxDrawerParent`)
 * - Full subscription and state cleanup on destroy (`ngxDrawerCloseOnDestroy`, default `true`)
 *
 * @example
 * ```html
 * <mat-drawer
 *   #drawer
 *   mode="over"
 *   [ngxDrawerHost]="['drawerEditPolicy', 'drawerPrePolicy']"
 *   [ngxDrawerTarget]="drawer"
 *   #drawerHost="ngxDrawerHost"
 * >
 *   <ng-container [ngSwitch]="drawerHost.activeKey">
 *     <app-edit-policy *ngSwitchCase="'drawerEditPolicy'" [data]="drawerHost.data" />
 *     <app-preview-policy *ngSwitchCase="'drawerPrePolicy'" [data]="drawerHost.data" />
 *   </ng-container>
 * </mat-drawer>
 * ```
 */
@Directive({
  selector: '[ngxDrawerHost]',
  exportAs: 'ngxDrawerHost',
  standalone: true,
})
export class NgxDrawerHostDirective
  implements AfterViewInit, OnChanges, OnDestroy
{
  /** One key or a list of mutually exclusive keys managed by this host drawer. */
  @Input('ngxDrawerHost') keys: DrawerKey | readonly DrawerKey[] = [];

  /**
   * Optional physical drawer instance (`MatDrawer`, `MatSidenav`, or any `DrawerLike`).
   * Omit when building a pure CSS / headless drawer driven by `drawerHost.isOpen` / `drawerHost.activeKey`.
   */
  @Input() ngxDrawerTarget?: DrawerLike | null;

  /** Optional parent drawer key for nested drawers (auto-closes when parent closes). */
  @Input() ngxDrawerParent?: DrawerKey;

  /** Reset managed keys on host initialization to avoid stale state. Default: `true`. */
  @Input() ngxDrawerResetOnInit = true;

  /** Close managed keys when host component is destroyed. Default: `true`. */
  @Input() ngxDrawerCloseOnDestroy = true;

  /** Evict idle managed keys from service registry on host destroy. Default: `false`. */
  @Input() ngxDrawerEvictOnDestroy = false;

  /** Emits whenever one of this host's managed drawers opens. */
  @Output() readonly drawerOpened = new EventEmitter<DrawerState<unknown>>();

  /** Emits whenever one of this host's managed drawers closes. */
  @Output() readonly drawerClosed = new EventEmitter<DrawerCloseEvent<unknown>>();

  /** Emits whenever this host's active key changes (`string | null`). */
  @Output() readonly activeKeyChange = new EventEmitter<DrawerKey | null>();

  private readonly _activeKey$ = new BehaviorSubject<DrawerKey | null>(null);
  private readonly _isOpen$ = new BehaviorSubject<boolean>(false);
  private readonly _data$ = new BehaviorSubject<unknown>(undefined);

  private controller: DrawerHostController | null = null;
  private eventSubscriptions = new Subscription();
  private viewInitialized = false;

  /** Stream of this host's active drawer key (`null` when closed). */
  readonly activeKey$: Observable<DrawerKey | null> = this._activeKey$.asObservable();

  /** Stream of whether any managed drawer on this host is open. */
  readonly isOpen$: Observable<boolean> = this._isOpen$.asObservable();

  /** Stream of the active drawer's data payload. */
  readonly data$: Observable<unknown> = this._data$.asObservable();

  @HostBinding('attr.data-drawer-open')
  get hostDataDrawerOpen(): string {
    return this.isOpen ? 'true' : 'false';
  }

  @HostBinding('attr.data-active-drawer')
  get hostDataActiveDrawer(): string | null {
    return this.activeKey;
  }

  @HostBinding('class.ngx-drawer-open')
  get hostClassDrawerOpen(): boolean {
    return this.isOpen;
  }

  constructor(
    private readonly drawerManager: DrawerLifecycleManagerService,
    private readonly cdr: ChangeDetectorRef,
  ) {}

  /** Currently active key on this host, or `null` when closed. */
  get activeKey(): DrawerKey | null {
    return this._activeKey$.getValue();
  }

  /** Whether any managed drawer on this host is open. */
  get isOpen(): boolean {
    return this._isOpen$.getValue();
  }

  /** Latest data payload for the active drawer (typed as `any` for ergonomic template binding). */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get data(): any {
    return this._data$.getValue();
  }

  /** Underlying `DrawerHostController` once the view is initialized. */
  get hostController(): DrawerHostController | null {
    return this.controller;
  }

  /** Returns `true` if `key` is the currently active open drawer on this host. */
  isKeyOpen(key: DrawerKey): boolean {
    return this.activeKey === key && this.isOpen;
  }

  /** Closes the currently active drawer on this host. */
  close<TResult = unknown>(
    result?: TResult,
    options?: DrawerCloseOptions,
  ): Promise<boolean> {
    if (!this.controller) {
      return Promise.resolve(true);
    }
    return this.controller.close(result, options);
  }

  ngAfterViewInit(): void {
    this.viewInitialized = true;
    this.setupController();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.viewInitialized) {
      return;
    }

    if (
      changes['keys'] ||
      changes['ngxDrawerTarget'] ||
      changes['ngxDrawerParent']
    ) {
      this.setupController();
    }
  }

  ngOnDestroy(): void {
    this.teardownController();
    this._activeKey$.complete();
    this._isOpen$.complete();
    this._data$.complete();
  }

  private setupController(): void {
    this.teardownController();

    const normalizedKeys = Array.isArray(this.keys)
      ? this.keys
      : this.keys
        ? [this.keys]
        : [];

    if (normalizedKeys.length === 0) {
      return;
    }

    const managedSet = new Set(normalizedKeys.map((k) => k.trim()).filter(Boolean));

    this.controller = this.drawerManager.bind(
      this.ngxDrawerTarget,
      normalizedKeys,
      {
        resetOnInit: this.ngxDrawerResetOnInit,
        closeOnDestroy: this.ngxDrawerCloseOnDestroy,
        evictOnDestroy: this.ngxDrawerEvictOnDestroy,
        parentKey: this.ngxDrawerParent,
        onActiveChange: (key, data) => {
          const prevKey = this._activeKey$.getValue();
          this._activeKey$.next(key);
          this._isOpen$.next(key !== null);
          this._data$.next(data);

          if (prevKey !== key) {
            this.activeKeyChange.emit(key);
          }

          this.cdr.markForCheck();
        },
      },
    );

    // Sync initial state (important when ngxDrawerResetOnInit === false).
    this._activeKey$.next(this.controller.activeKey);
    this._isOpen$.next(this.controller.isOpen);
    this._data$.next(this.controller.data);

    this.eventSubscriptions = new Subscription();
    this.eventSubscriptions.add(
      this.drawerManager.onOpen().subscribe((state) => {
        if (managedSet.has(state.key)) {
          this.drawerOpened.emit(state);
        }
      }),
    );
    this.eventSubscriptions.add(
      this.drawerManager.onClose().subscribe((event) => {
        if (managedSet.has(event.key)) {
          this.drawerClosed.emit(event);
        }
      }),
    );

    this.cdr.markForCheck();
  }

  private teardownController(): void {
    this.eventSubscriptions.unsubscribe();
    this.eventSubscriptions = new Subscription();

    if (this.controller) {
      this.controller.dispose();
      this.controller = null;
    }
  }
}

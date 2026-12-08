import { Injectable, OnDestroy } from '@angular/core';
import { BehaviorSubject, Subscription } from 'rxjs';
import { DrawerLifecycleManagerService } from 'ngx-drawer-life-cycle-manager';
import { LifecycleLogEntry, LifecycleLogKind } from '../demo.models';

export interface DemoToast {
  id: number;
  message: string;
  tone: 'success' | 'info' | 'warning';
}

@Injectable({ providedIn: 'root' })
export class DemoEventLogService implements OnDestroy {
  private readonly maxEntries = 60;
  private readonly _entries$ = new BehaviorSubject<readonly LifecycleLogEntry[]>([]);
  private readonly _toast$ = new BehaviorSubject<DemoToast | null>(null);
  private readonly subscription = new Subscription();

  private nextId = 1;
  private toastId = 1;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  readonly entries$ = this._entries$.asObservable();
  readonly toast$ = this._toast$.asObservable();

  constructor(private readonly drawerManager: DrawerLifecycleManagerService) {
    this.subscription.add(
      this.drawerManager.onOpen().subscribe((state) => {
        this.push(
          'open',
          state.key,
          `Opened session #${state.sessionId}`,
          `session #${state.sessionId}`,
        );
      }),
    );

    this.subscription.add(
      this.drawerManager.onClose().subscribe((event) => {
        const resultText =
          event.result !== undefined
            ? ` · result=${this.formatSummary(event.result)}`
            : '';
        this.push(
          'close',
          event.key,
          `Closed session #${event.sessionId}${resultText}`,
          event.reason,
        );
      }),
    );
  }

  log(
    kind: LifecycleLogKind,
    key: string,
    message: string,
    badge?: string,
  ): void {
    this.push(kind, key, message, badge);
  }

  clear(): void {
    this._entries$.next([]);
  }

  showToast(
    message: string,
    tone: DemoToast['tone'] = 'info',
    durationMs = 3200,
  ): void {
    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
    }

    const id = this.toastId++;
    this._toast$.next({ id, message, tone });
    this.toastTimer = setTimeout(() => {
      if (this._toast$.getValue()?.id === id) {
        this._toast$.next(null);
      }
      this.toastTimer = null;
    }, durationMs);
  }

  dismissToast(): void {
    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this._toast$.next(null);
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
    this.dismissToast();
  }

  private push(
    kind: LifecycleLogKind,
    key: string,
    message: string,
    badge?: string,
  ): void {
    const now = new Date();
    const timestamp = now.toTimeString().slice(0, 8);
    const entry: LifecycleLogEntry = {
      id: this.nextId++,
      timestamp,
      kind,
      key,
      message,
      badge,
    };

    const current = this._entries$.getValue();
    const next = [entry, ...current].slice(0, this.maxEntries);
    this._entries$.next(next);
  }

  private formatSummary(value: unknown): string {
    if (typeof value === 'object' && value !== null) {
      try {
        const raw = JSON.stringify(value);
        return raw.length > 56 ? `${raw.slice(0, 53)}...` : raw;
      } catch {
        return '[object]';
      }
    }
    return String(value);
  }
}

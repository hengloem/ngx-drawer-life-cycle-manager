import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  inject,
} from '@angular/core';
import { interval } from 'rxjs';
import { finalize, takeUntil } from 'rxjs/operators';
import { DrawerLifecycleScope } from 'ngx-drawer-life-cycle-manager';
import { DemoEventLogService } from '../services/demo-event-log.service';

@Component({
  selector: 'demo-scope-card',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">Standalone <code>DrawerLifecycleScope</code></h3>
          <p class="card-subtitle">
            Reusable per-session teardown without the manager service. Recreates cleanly on every reopen.
          </p>
        </div>
        <span class="badge" [ngClass]="scope.isActive ? 'badge-active' : 'badge-neutral'">
          {{ scope.isActive ? 'Session #' + sessionCount + ' Active' : 'Idle' }}
        </span>
      </div>

      <div class="card-body">
        <div class="scope-meter">
          <div>
            <span class="meter-label">Session Ticks (<code>takeUntil(scope.onClose())</code>)</span>
            <div class="meter-value">{{ ticks }}</div>
          </div>
          <div>
            <span class="meter-label">Completed / Reopened Sessions</span>
            <div class="meter-value">{{ sessionCount }}</div>
          </div>
        </div>

        <div class="scope-actions">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            (click)="activateSession()"
          >
            {{ scope.isActive ? 'Restart Session' : 'Activate Session' }}
          </button>
          <button
            type="button"
            class="btn btn-sm"
            [disabled]="!scope.isActive"
            (click)="deactivateSession()"
          >
            Deactivate
          </button>
        </div>
      </div>
    </article>
  `,
  styles: [
    `
      .scope-meter {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
        margin-bottom: 14px;
      }

      .scope-meter > div {
        padding: 10px 12px;
        border-radius: 8px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
      }

      .meter-label {
        display: block;
        font-size: 11.5px;
        color: #64748b;
        margin-bottom: 4px;
      }

      .meter-value {
        font-size: 22px;
        font-weight: 700;
        color: #0f172a;
        font-variant-numeric: tabular-nums;
      }

      .scope-actions {
        display: flex;
        gap: 8px;
      }
    `,
  ],
})
export class ScopeDemoCardComponent implements OnDestroy {
  private readonly eventLog = inject(DemoEventLogService);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly scope = new DrawerLifecycleScope();
  sessionCount = 0;
  ticks = 0;

  activateSession(): void {
    this.scope.activate();
    this.sessionCount++;
    const currentSession = this.sessionCount;
    this.ticks = 0;

    this.eventLog.log(
      'scope',
      'DrawerLifecycleScope',
      `Activated standalone session #${currentSession}`,
      'active',
    );

    interval(500)
      .pipe(
        takeUntil(this.scope.onClose()),
        finalize(() => {
          this.eventLog.log(
            'scope',
            'DrawerLifecycleScope',
            `Cleaned up interval stream for session #${currentSession}`,
            'disposed',
          );
          this.cdr.markForCheck();
        }),
      )
      .subscribe((count) => {
        this.ticks = count + 1;
        this.cdr.markForCheck();
      });

    this.cdr.markForCheck();
  }

  deactivateSession(): void {
    this.scope.deactivate();
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    this.scope.dispose();
  }
}

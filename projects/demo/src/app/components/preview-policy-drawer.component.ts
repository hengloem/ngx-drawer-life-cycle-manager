import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
  inject,
} from '@angular/core';
import { interval } from 'rxjs';
import { finalize, take, takeUntil } from 'rxjs/operators';
import { DrawerLifecycleManagerService } from 'ngx-drawer-life-cycle-manager';
import {
  PolicyRecord,
  PreviewPolicyPayload,
} from '../demo.models';
import { DemoEventLogService } from '../services/demo-event-log.service';

@Component({
  selector: 'demo-preview-policy-drawer',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="drawer-shell" *ngIf="payload?.policy as policy">
      <header class="drawer-header">
        <div>
          <div class="drawer-eyebrow">
            <span>Shared Drawer · Key</span>
            <code>drawerPrePolicy</code>
            <span class="badge badge-indigo" *ngIf="sessionId">session #{{ sessionId }}</span>
          </div>
          <h3>Policy Preview · {{ policy.polNum }}</h3>
        </div>
        <button type="button" class="btn btn-sm" (click)="onCloseActive()">✕</button>
      </header>

      <div class="drawer-body">
        <div class="stream-card">
          <div class="stream-header">
            <strong>Auto-Cancelling Async Stream (<code>onCloseSignal</code>)</strong>
            <span
              class="badge"
              [ngClass]="
                fetchStatus === 'complete'
                  ? 'badge-active'
                  : fetchStatus === 'loading'
                    ? 'badge-indigo'
                    : 'badge-neutral'
              "
            >
              {{ fetchStatus === 'loading' ? fetchProgress + '%' : fetchStatus }}
            </span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" [style.width.%]="fetchProgress"></div>
          </div>
          <p class="stream-hint">
            Simulates a 2.8s underwriting API call piped through
            <code>takeUntil(drawerManager.onCloseSignal('drawerPrePolicy'))</code>.
            Close the drawer or open another policy mid-flight to watch it cancel cleanly!
          </p>
          <div class="stream-meta">
            <span>Tracked live heartbeat ticks (<code>drawerManager.track()</code>):</span>
            <strong>{{ heartbeatTicks }}</strong>
          </div>
        </div>

        <div class="detail-grid">
          <div class="detail-item">
            <span class="detail-label">Policyholder</span>
            <span class="detail-value">{{ policy.holderName }}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">Joint Life</span>
            <span class="detail-value">{{ policy.jointLife }}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">Plan Tier</span>
            <span class="detail-value">{{ policy.plan }}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">Monthly Premium</span>
            <span class="detail-value">\${{ policy.premium }}/mo</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">Status</span>
            <span
              class="badge"
              [ngClass]="{
                'badge-active': policy.status === 'Active',
                'badge-pending': policy.status === 'Pending',
                'badge-lapsed': policy.status === 'Lapsed'
              }"
            >
              {{ policy.status }}
            </span>
          </div>
          <div class="detail-item">
            <span class="detail-label">Last Updated</span>
            <span class="detail-value">{{ policy.updatedAt }}</span>
          </div>
        </div>

        <div class="note-box" *ngIf="payload?.highlightNote as note">
          <strong>Live Payload Note:</strong> {{ note }}
        </div>

        <div class="actions-card">
          <button type="button" class="btn btn-soft btn-sm" (click)="onUpdateDataInPlace()">
            Update Payload In-Place (<code>updateData</code>)
          </button>
          <button type="button" class="btn btn-sm" (click)="restartSimulatedFetch()">
            Re-run 2.8s Request
          </button>
        </div>
      </div>

      <footer class="drawer-footer">
        <button type="button" class="btn" (click)="onCloseActive()">
          Close Top (<code>closeActive()</code>)
        </button>
        <button type="button" class="btn btn-primary" (click)="onSwitchToEdit()">
          Switch to Edit
        </button>
      </footer>
    </div>
  `,
  styles: [
    `
      .drawer-shell {
        display: flex;
        flex-direction: column;
        height: 100%;
      }

      .drawer-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        padding: 18px 22px;
        border-bottom: 1px solid #e2e8f0;
      }

      .drawer-eyebrow {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        font-size: 11.5px;
        color: #64748b;
        margin-bottom: 4px;
      }

      .drawer-header h3 {
        font-size: 17px;
        font-weight: 700;
        color: #0f172a;
      }

      .drawer-body {
        flex: 1;
        overflow-y: auto;
        padding: 20px 22px;
        display: flex;
        flex-direction: column;
        gap: 16px;
      }

      .stream-card {
        padding: 14px 16px;
        border-radius: 10px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
      }

      .stream-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 10px;
        font-size: 13px;
      }

      .progress-track {
        height: 7px;
        background: #e2e8f0;
        border-radius: 999px;
        overflow: hidden;
        margin-bottom: 10px;
      }

      .progress-fill {
        height: 100%;
        background: linear-gradient(90deg, #4f46e5, #6366f1);
        transition: width 0.1s linear;
      }

      .stream-hint {
        font-size: 12px;
        color: #475569;
        margin-bottom: 10px;
      }

      .stream-meta {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-top: 8px;
        border-top: 1px dashed #cbd5e1;
        font-size: 12.5px;
        color: #334155;
      }

      .detail-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
      }

      .detail-item {
        padding: 10px 12px;
        border-radius: 8px;
        border: 1px solid #e2e8f0;
        background: #ffffff;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }

      .detail-label {
        font-size: 11.5px;
        color: #64748b;
        font-weight: 500;
      }

      .detail-value {
        font-size: 13.5px;
        font-weight: 600;
        color: #0f172a;
      }

      .note-box {
        padding: 10px 14px;
        border-radius: 8px;
        background: #eef2ff;
        border: 1px solid #c7d2fe;
        color: #3730a3;
        font-size: 12.5px;
      }

      .actions-card {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }

      .drawer-footer {
        display: flex;
        justify-content: flex-end;
        gap: 10px;
        padding: 14px 22px;
        border-top: 1px solid #e2e8f0;
        background: #f8fafc;
      }
    `,
  ],
})
export class PreviewPolicyDrawerComponent implements OnChanges {
  private readonly drawerManager = inject(DrawerLifecycleManagerService);
  private readonly eventLog = inject(DemoEventLogService);
  private readonly cdr = inject(ChangeDetectorRef);

  @Input() payload?: PreviewPolicyPayload;
  @Output() readonly switchToEdit = new EventEmitter<PolicyRecord>();

  sessionId = 0;
  fetchProgress = 0;
  fetchStatus: 'idle' | 'loading' | 'complete' = 'idle';
  heartbeatTicks = 0;

  private lastSessionId = -1;

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['payload'] || !this.payload?.policy) {
      return;
    }

    const activeRef = this.drawerManager.getActiveRef('drawerPrePolicy');
    const currentSessionId = activeRef?.sessionId ?? 0;
    this.sessionId = currentSessionId;

    // Only start new session-scoped streams when a fresh session begins
    // (updateData keeps the same sessionId!).
    if (currentSessionId !== this.lastSessionId) {
      this.lastSessionId = currentSessionId;
      this.startHeartbeatTracking();
      this.restartSimulatedFetch();
    }
  }

  restartSimulatedFetch(): void {
    const polNum = this.payload?.policy.polNum ?? 'unknown';
    this.fetchProgress = 0;
    this.fetchStatus = 'loading';
    this.cdr.markForCheck();

    let completedNormally = false;
    const totalSteps = 28;

    this.eventLog.log(
      'stream',
      'drawerPrePolicy',
      `Started 2.8s underwriting request for ${polNum}`,
      'in-flight',
    );

    interval(100)
      .pipe(
        take(totalSteps),
        takeUntil(this.drawerManager.onCloseSignal('drawerPrePolicy')),
        finalize(() => {
          if (!completedNormally) {
            this.eventLog.log(
              'stream',
              'drawerPrePolicy',
              `Cancelled in-flight request for ${polNum} automatically via onCloseSignal()`,
              'cancelled',
            );
          }
        }),
      )
      .subscribe({
        next: (step) => {
          this.fetchProgress = Math.round(((step + 1) / totalSteps) * 100);
          this.cdr.markForCheck();
        },
        complete: () => {
          if (this.fetchProgress >= 100) {
            completedNormally = true;
            this.fetchStatus = 'complete';
            this.eventLog.log(
              'stream',
              'drawerPrePolicy',
              `Completed underwriting request for ${polNum}`,
              '100%',
            );
            this.cdr.markForCheck();
          }
        },
      });
  }

  onUpdateDataInPlace(): void {
    if (!this.payload) {
      return;
    }
    const stamp = new Date().toLocaleTimeString();
    const nextPayload: PreviewPolicyPayload = {
      ...this.payload,
      highlightNote: `Updated in-place via updateData() at ${stamp} — session #${this.sessionId} stayed alive!`,
    };
    this.drawerManager.updateData('drawerPrePolicy', nextPayload);
    this.eventLog.log(
      'data',
      'drawerPrePolicy',
      `Updated payload without restarting session #${this.sessionId}`,
      'updateData',
    );
  }

  onCloseActive(): void {
    void this.drawerManager.closeActive();
  }

  onSwitchToEdit(): void {
    if (!this.payload) {
      return;
    }
    this.switchToEdit.emit(this.payload.policy);
  }

  private startHeartbeatTracking(): void {
    this.heartbeatTicks = 0;
    const sub = interval(1000).subscribe((tick) => {
      this.heartbeatTicks = tick + 1;
      this.cdr.markForCheck();
    });
    this.drawerManager.track('drawerPrePolicy', sub);
  }
}

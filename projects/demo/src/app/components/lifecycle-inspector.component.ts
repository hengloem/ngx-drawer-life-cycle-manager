import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { DrawerLifecycleManagerService } from 'ngx-drawer-life-cycle-manager';
import { DemoEventLogService } from '../services/demo-event-log.service';

@Component({
  selector: 'demo-lifecycle-inspector',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card inspector">
      <div class="card-header">
        <div>
          <h2 class="card-title">Live Lifecycle Inspector</h2>
          <p class="card-subtitle">
            Real-time stream of <code>onOpen()</code>, <code>onClose()</code>, guards, and cancelled streams.
          </p>
        </div>
        <button
          type="button"
          class="btn btn-sm"
          (click)="eventLog.clear()"
        >
          Clear Log
        </button>
      </div>

      <div class="stack-bar">
        <span class="stack-label">Open Stack:</span>
        <ng-container *ngIf="drawerManager.activeKeys$ | async as keys">
          <span *ngIf="keys.length === 0" class="stack-empty">Empty (no drawers open)</span>
          <div *ngIf="keys.length > 0" class="stack-chips">
            <ng-container *ngFor="let key of keys; let last = last">
              <span class="badge badge-indigo">{{ key }}</span>
              <span *ngIf="!last" class="stack-arrow">→</span>
            </ng-container>
          </div>
        </ng-container>
      </div>

      <div class="log-list" *ngIf="eventLog.entries$ | async as entries">
        <div *ngIf="entries.length === 0" class="log-empty">
          Interact with any drawer on the page to observe lifecycle events here.
        </div>

        <div *ngFor="let entry of entries" class="log-row">
          <span class="log-time">{{ entry.timestamp }}</span>
          <span class="log-kind" [ngClass]="'kind-' + entry.kind">
            {{ entry.kind | uppercase }}
          </span>
          <code class="log-key">{{ entry.key }}</code>
          <span class="log-msg">{{ entry.message }}</span>
          <span *ngIf="entry.badge" class="badge badge-neutral log-badge">
            {{ entry.badge }}
          </span>
        </div>
      </div>
    </section>
  `,
  styles: [
    `
      .inspector {
        display: flex;
        flex-direction: column;
      }

      .stack-bar {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        padding: 10px 20px;
        background: #f8fafc;
        border-bottom: 1px solid #e2e8f0;
        font-size: 12.5px;
      }

      .stack-label {
        font-weight: 600;
        color: #475569;
      }

      .stack-empty {
        color: #94a3b8;
        font-style: italic;
      }

      .stack-chips {
        display: inline-flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
      }

      .stack-arrow {
        color: #94a3b8;
        font-weight: 600;
      }

      .log-list {
        max-height: 290px;
        overflow-y: auto;
        padding: 8px 12px;
        font-family: var(--font-mono);
        font-size: 12px;
      }

      .log-empty {
        padding: 28px 12px;
        text-align: center;
        color: #94a3b8;
        font-family: var(--font-sans);
        font-size: 13px;
      }

      .log-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        padding: 6px 8px;
        border-bottom: 1px dashed #e2e8f0;
      }

      .log-row:last-child {
        border-bottom: none;
      }

      .log-time {
        color: #94a3b8;
        font-size: 11px;
      }

      .log-kind {
        display: inline-block;
        min-width: 58px;
        text-align: center;
        padding: 1px 6px;
        border-radius: 4px;
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 0.03em;
      }

      .kind-open {
        background: #ecfdf5;
        color: #047857;
      }

      .kind-close {
        background: #f1f5f9;
        color: #334155;
      }

      .kind-guard {
        background: #fffbeb;
        color: #b45309;
      }

      .kind-stream {
        background: #eff6ff;
        color: #1d4ed8;
      }

      .kind-data {
        background: #f5f3ff;
        color: #6d28d9;
      }

      .kind-scope {
        background: #fdf2f8;
        color: #be185d;
      }

      .log-key {
        font-size: 11.5px;
      }

      .log-msg {
        color: #334155;
        font-family: var(--font-sans);
        font-size: 12.5px;
      }

      .log-badge {
        margin-left: auto;
        font-family: var(--font-mono);
        font-size: 11px;
      }
    `,
  ],
})
export class LifecycleInspectorComponent {
  constructor(
    readonly drawerManager: DrawerLifecycleManagerService,
    readonly eventLog: DemoEventLogService,
  ) {}
}

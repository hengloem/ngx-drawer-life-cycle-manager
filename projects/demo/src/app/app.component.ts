import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
} from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { DrawerLifecycleManagerService } from 'ngx-drawer-life-cycle-manager';
import { ConfirmDialogComponent } from './components/confirm-dialog.component';
import { DemoEventLogService } from './services/demo-event-log.service';

@Component({
  selector: 'demo-root',
  standalone: true,
  imports: [
    CommonModule,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    ConfirmDialogComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="topbar">
      <div class="topbar-inner">
        <div class="brand">
          <div class="brand-mark" aria-hidden="true">
            <span></span>
          </div>
          <div>
            <h1>ngx-drawer-life-cycle-manager</h1>
            <p>Interactive Lifecycle &amp; Pattern Showcase</p>
          </div>
        </div>

        <nav class="nav-tabs" aria-label="Demo Navigation">
          <a
            routerLink="/workbench"
            routerLinkActive="is-active"
            class="nav-tab"
          >
            Workbench
          </a>
          <a
            routerLink="/router-test"
            routerLinkActive="is-active"
            class="nav-tab"
          >
            Router Auto-Close
          </a>
        </nav>

        <div class="topbar-controls">
          <ng-container *ngIf="drawerManager.activeKeys$ | async as activeKeys">
            <span class="badge" [ngClass]="activeKeys.length > 0 ? 'badge-indigo' : 'badge-neutral'">
              {{ activeKeys.length }} open
            </span>
            <button
              type="button"
              class="btn btn-sm"
              [disabled]="activeKeys.length === 0"
              (click)="drawerManager.closeActive()"
            >
              Close Top
            </button>
            <button
              type="button"
              class="btn btn-sm btn-danger-outline"
              [disabled]="activeKeys.length === 0"
              (click)="drawerManager.closeAll()"
            >
              Close All
            </button>
          </ng-container>
        </div>
      </div>
    </header>

    <main class="main-container">
      <router-outlet></router-outlet>
    </main>

    <div
      class="toast"
      *ngIf="eventLog.toast$ | async as toast"
      [ngClass]="'toast-' + toast.tone"
      role="status"
    >
      <span>{{ toast.message }}</span>
      <button type="button" class="toast-close" (click)="eventLog.dismissToast()">✕</button>
    </div>

    <demo-confirm-dialog></demo-confirm-dialog>
  `,
  styles: [
    `
      .topbar {
        position: sticky;
        top: 0;
        z-index: 20;
        background: rgba(255, 255, 255, 0.92);
        backdrop-filter: blur(8px);
        border-bottom: 1px solid #e2e8f0;
      }

      .topbar-inner {
        max-width: 1180px;
        margin: 0 auto;
        padding: 12px 24px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 14px;
      }

      .brand {
        display: flex;
        align-items: center;
        gap: 12px;
      }

      .brand-mark {
        width: 34px;
        height: 34px;
        border-radius: 9px;
        background: linear-gradient(135deg, #4f46e5, #6366f1);
        padding: 5px;
        display: flex;
        justify-content: flex-end;
        box-shadow: 0 4px 12px rgba(79, 70, 229, 0.28);
      }

      .brand-mark span {
        width: 11px;
        height: 100%;
        border-radius: 3px;
        background: #ffffff;
      }

      .brand h1 {
        font-size: 15px;
        font-weight: 700;
        letter-spacing: -0.02em;
        color: #0f172a;
      }

      .brand p {
        font-size: 11.5px;
        color: #64748b;
      }

      .nav-tabs {
        display: inline-flex;
        background: #f1f5f9;
        padding: 4px;
        border-radius: 8px;
        gap: 4px;
      }

      .nav-tab {
        text-decoration: none;
        padding: 6px 12px;
        border-radius: 6px;
        font-size: 13px;
        font-weight: 500;
        color: #475569;
        transition: background-color 0.15s ease, color 0.15s ease;
      }

      .nav-tab:hover {
        color: #0f172a;
      }

      .nav-tab.is-active {
        background: #ffffff;
        color: #4f46e5;
        font-weight: 600;
        box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
      }

      .topbar-controls {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .main-container {
        max-width: 1180px;
        margin: 0 auto;
        padding: 24px;
      }

      .toast {
        position: fixed;
        bottom: 24px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 150;
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 10px 16px;
        border-radius: 10px;
        font-size: 13px;
        font-weight: 500;
        box-shadow: 0 12px 30px rgba(15, 23, 42, 0.2);
      }

      .toast-success {
        background: #065f46;
        color: #ffffff;
      }

      .toast-warning {
        background: #92400e;
        color: #ffffff;
      }

      .toast-info {
        background: #1e293b;
        color: #ffffff;
      }

      .toast-close {
        background: transparent;
        border: none;
        color: inherit;
        cursor: pointer;
        opacity: 0.8;
        font-size: 13px;
      }

      .toast-close:hover {
        opacity: 1;
      }
    `,
  ],
})
export class AppComponent {
  readonly drawerManager = inject(DrawerLifecycleManagerService);
  readonly eventLog = inject(DemoEventLogService);

  constructor() {
    const router = inject(Router);
    const destroyRef = inject(DestroyRef);
    this.drawerManager.connectRouter(router, { destroyRef });
  }
}

import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  DrawerLifecycleManagerService,
  NgxDrawerHostDirective,
} from 'ngx-drawer-life-cycle-manager';
import { DemoSlideDrawerComponent } from '../components/demo-slide-drawer.component';
import { LifecycleInspectorComponent } from '../components/lifecycle-inspector.component';

@Component({
  selector: 'demo-router-page',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    NgxDrawerHostDirective,
    DemoSlideDrawerComponent,
    LifecycleInspectorComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="router-page">
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">
              Router Navigation Auto-Close (<code>connectRouter()</code> &amp; <code>resetOnInit</code>)
            </h2>
            <p class="card-subtitle">
              <code>AppComponent</code> registers <code>drawerManager.connectRouter(router, {{ '{' }} destroyRef {{ '}' }})</code>.
              Any open drawer closes automatically with reason <code>route-change</code> when navigating!
            </p>
          </div>
          <span
            class="badge"
            [ngClass]="(drawerManager.isOpen$('analyticsDrawer') | async) ? 'badge-active' : 'badge-neutral'"
          >
            {{ (drawerManager.isOpen$('analyticsDrawer') | async) ? 'analyticsDrawer Open' : 'Closed' }}
          </span>
        </div>

        <div class="card-body">
          <div class="steps-grid">
            <div class="step-card">
              <span class="step-num">1</span>
              <h4>Open a route-local drawer</h4>
              <p>Opens <code>analyticsDrawer</code> bound on this route component.</p>
              <button type="button" class="btn btn-primary btn-sm" (click)="openAnalyticsDrawer()">
                Open Analytics Drawer
              </button>
            </div>

            <div class="step-card">
              <span class="step-num">2</span>
              <h4>Navigate away while it's open</h4>
              <p>Click the button inside the drawer (or the header tabs) to jump back to Workbench.</p>
              <a routerLink="/workbench" class="btn btn-soft btn-sm">
                Navigate to Workbench →
              </a>
            </div>

            <div class="step-card">
              <span class="step-num">3</span>
              <h4>Return — zero stale reopen!</h4>
              <p>
                <code>connectRouter</code> closed the drawer on <code>NavigationStart</code>, and
                <code>ngxDrawerResetOnInit</code> guarantees clean initial state every time.
              </p>
            </div>
          </div>
        </div>
      </section>

      <demo-lifecycle-inspector></demo-lifecycle-inspector>
    </div>

    <demo-slide-drawer
      #analyticsDrawer
      width="440px"
      [zIndex]="40"
      ariaLabel="Analytics Report Drawer"
      [ngxDrawerHost]="'analyticsDrawer'"
      [ngxDrawerTarget]="analyticsDrawer"
      #analyticsHost="ngxDrawerHost"
    >
      <div class="drawer-shell" *ngIf="analyticsHost.isOpen">
        <header class="drawer-header">
          <div>
            <div class="drawer-eyebrow">Route Drawer · <code>analyticsDrawer</code></div>
            <h3>Q4 Renewal Analytics</h3>
          </div>
          <button type="button" class="btn btn-sm" (click)="analyticsHost.close()">✕</button>
        </header>

        <div class="drawer-body">
          <p class="drawer-copy">
            This drawer is currently <strong>open</strong> on <code>/router-test</code>.
            Click the navigation button below while keeping this drawer open — watch the Live
            Lifecycle Inspector log <code>route-change</code> automatically!
          </p>

          <div class="metric-row">
            <div class="metric">
              <span>Renewal Rate</span>
              <strong>94.2%</strong>
            </div>
            <div class="metric">
              <span>Active Policies</span>
              <strong>1,284</strong>
            </div>
          </div>

          <button
            type="button"
            class="btn btn-primary"
            (click)="navigateToWorkbench()"
          >
            Navigate to /workbench While Open →
          </button>
        </div>

        <footer class="drawer-footer">
          <button type="button" class="btn" (click)="analyticsHost.close()">Close Drawer</button>
        </footer>
      </div>
    </demo-slide-drawer>
  `,
  styles: [
    `
      .router-page {
        display: flex;
        flex-direction: column;
        gap: 20px;
      }

      .steps-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 16px;
      }

      @media (max-width: 900px) {
        .steps-grid {
          grid-template-columns: 1fr;
        }
      }

      .step-card {
        padding: 16px;
        border-radius: 10px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 8px;
      }

      .step-num {
        width: 24px;
        height: 24px;
        border-radius: 999px;
        background: #4f46e5;
        color: #ffffff;
        font-size: 12px;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }

      .step-card h4 {
        font-size: 14px;
        font-weight: 650;
      }

      .step-card p {
        font-size: 12.5px;
        color: #475569;
      }

      .step-card a {
        text-decoration: none;
      }

      .drawer-shell {
        display: flex;
        flex-direction: column;
        height: 100%;
      }

      .drawer-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        padding: 18px 22px;
        border-bottom: 1px solid #e2e8f0;
      }

      .drawer-eyebrow {
        font-size: 11.5px;
        color: #64748b;
        margin-bottom: 4px;
      }

      .drawer-header h3 {
        font-size: 17px;
        font-weight: 700;
      }

      .drawer-body {
        flex: 1;
        padding: 20px 22px;
        display: flex;
        flex-direction: column;
        gap: 16px;
      }

      .drawer-copy {
        font-size: 13px;
        color: #475569;
      }

      .metric-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
      }

      .metric {
        padding: 14px;
        border-radius: 10px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
      }

      .metric span {
        display: block;
        font-size: 12px;
        color: #64748b;
      }

      .metric strong {
        font-size: 22px;
        font-weight: 700;
        color: #0f172a;
      }

      .drawer-footer {
        display: flex;
        justify-content: flex-end;
        padding: 14px 22px;
        border-top: 1px solid #e2e8f0;
        background: #f8fafc;
      }
    `,
  ],
})
export class RouterDemoPageComponent {
  readonly drawerManager = inject(DrawerLifecycleManagerService);
  private readonly router = inject(Router);

  openAnalyticsDrawer(): void {
    this.drawerManager.open('analyticsDrawer', {
      quarter: 'Q4',
      openedAt: new Date().toLocaleTimeString(),
    });
  }

  navigateToWorkbench(): void {
    void this.router.navigate(['/workbench']);
  }
}

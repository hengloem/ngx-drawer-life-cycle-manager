import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  OnInit,
  inject,
} from '@angular/core';
import { Subject } from 'rxjs';
import {
  DrawerHostController,
  DrawerLifecycleManagerService,
  DrawerReopenPolicy,
  NgxDrawerHostDirective,
  createCustomDrawerAdapter,
} from 'ngx-drawer-life-cycle-manager';
import {
  EditPolicyPayload,
  EditPolicyResult,
  PolicyFilterPayload,
  PolicyRecord,
  PolicyStatus,
  PreviewPolicyPayload,
  TeamMember,
} from '../demo.models';
import { DemoSlideDrawerComponent } from '../components/demo-slide-drawer.component';
import { EditPolicyDrawerComponent } from '../components/edit-policy-drawer.component';
import { LifecycleInspectorComponent } from '../components/lifecycle-inspector.component';
import { PreviewPolicyDrawerComponent } from '../components/preview-policy-drawer.component';
import { ScopeDemoCardComponent } from '../components/scope-demo-card.component';
import { DemoEventLogService } from '../services/demo-event-log.service';

const INITIAL_POLICIES: PolicyRecord[] = [
  {
    id: '1',
    polNum: 'POL-1001',
    holderName: 'Elena Rostova',
    jointLife: 'Marcus Rostova',
    plan: 'Executive Life Plus',
    premium: 245,
    status: 'Active',
    updatedAt: '09:15:00',
  },
  {
    id: '2',
    polNum: 'POL-1002',
    holderName: 'Kenji Takahashi',
    jointLife: 'Aoi Takahashi',
    plan: 'Family Shield 20Y',
    premium: 180,
    status: 'Pending',
    updatedAt: '10:02:14',
  },
  {
    id: '3',
    polNum: 'POL-1003',
    holderName: 'Amara Okafor',
    jointLife: 'None',
    plan: 'Term Essential',
    premium: 95,
    status: 'Active',
    updatedAt: '11:28:40',
  },
  {
    id: '4',
    polNum: 'POL-1004',
    holderName: 'Lucas Lindholm',
    jointLife: 'Sofia Lindholm',
    plan: 'Whole Life Reserve',
    premium: 320,
    status: 'Lapsed',
    updatedAt: 'Yesterday',
  },
];

const TEAM_MEMBERS: TeamMember[] = [
  {
    id: 'm1',
    name: 'Nadia Benali',
    role: 'Lead Underwriter',
    department: 'Life & Health',
    email: 'nadia.benali@example.com',
    policiesManaged: 142,
  },
  {
    id: 'm2',
    name: 'David Chen',
    role: 'Senior Claims Specialist',
    department: 'Claims Operations',
    email: 'david.chen@example.com',
    policiesManaged: 98,
  },
  {
    id: 'm3',
    name: 'Hannah Brooks',
    role: 'Actuarial Analyst',
    department: 'Risk & Pricing',
    email: 'hannah.brooks@example.com',
    policiesManaged: 64,
  },
];

@Component({
  selector: 'demo-workbench-page',
  standalone: true,
  imports: [
    CommonModule,
    NgxDrawerHostDirective,
    DemoSlideDrawerComponent,
    EditPolicyDrawerComponent,
    PreviewPolicyDrawerComponent,
    ScopeDemoCardComponent,
    LifecycleInspectorComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="workbench">
      <!-- Section 1: Multi-key shared drawer + beforeClose + afterClosed + onCloseSignal -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">
              1. Shared Multi-Key Drawer, Typed Results &amp; Async <code>beforeClose</code> Guard
            </h2>
            <p class="card-subtitle">
              One physical drawer bound to <code>['drawerEditPolicy', 'drawerPrePolicy']</code>.
              Edit triggers a dirty-form guard; Preview runs an auto-cancelling async stream.
            </p>
          </div>

          <div class="toolbar">
            <label class="policy-select">
              <span>Reopen Policy:</span>
              <select
                class="select select-compact"
                [value]="reopenPolicy"
                (change)="onReopenPolicyChange($event)"
              >
                <option value="restart-session">restart-session</option>
                <option value="update-data">update-data</option>
                <option value="ignore">ignore</option>
              </select>
            </label>

            <button
              type="button"
              class="btn btn-soft btn-sm"
              (click)="openHeadlessFilters()"
            >
              Headless Filters
              <span *ngIf="activeFilterCount > 0" class="filter-dot">{{ activeFilterCount }}</span>
            </button>
          </div>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Policy #</th>
                <th>Policyholder</th>
                <th>Plan</th>
                <th>Premium</th>
                <th>Status</th>
                <th>Updated</th>
                <th class="col-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr *ngFor="let policy of filteredPolicies; trackBy: trackByPolicyId">
                <td><code>{{ policy.polNum }}</code></td>
                <td>
                  <div class="holder-name">{{ policy.holderName }}</div>
                  <div class="holder-sub">Joint: {{ policy.jointLife }}</div>
                </td>
                <td>{{ policy.plan }}</td>
                <td class="num">\${{ policy.premium }}/mo</td>
                <td>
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
                </td>
                <td class="muted">{{ policy.updatedAt }}</td>
                <td class="col-actions">
                  <div class="row-actions">
                    <button
                      type="button"
                      class="btn btn-sm btn-primary"
                      (click)="onEditPolicy(policy)"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      class="btn btn-sm"
                      (click)="onPreviewPolicy(policy)"
                    >
                      Preview
                    </button>
                  </div>
                </td>
              </tr>
              <tr *ngIf="filteredPolicies.length === 0">
                <td colspan="7" class="empty-cell">
                  No policies match the current headless filter.
                  <button type="button" class="btn btn-sm" (click)="resetFilters()">Reset Filters</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Section 2: Feature Grid (Nested Drawers, Custom Adapter, Standalone Scope) -->
      <section class="feature-grid">
        <!-- Nested Drawers Card -->
        <article class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">2. Nested Drawers (<code>ngxDrawerParent</code>)</h3>
              <p class="card-subtitle">
                Closing the outer group drawer cascades automatically to the nested member drawer.
              </p>
            </div>
            <span
              class="badge"
              [ngClass]="(drawerManager.isOpen$('groupDrawer') | async) ? 'badge-active' : 'badge-neutral'"
            >
              {{ (drawerManager.isOpen$('groupDrawer') | async) ? 'Open' : 'Closed' }}
            </span>
          </div>
          <div class="card-body">
            <p class="feature-copy">
              Open the team roster drawer, click a member to open a stacked child drawer bound with
              <code>[ngxDrawerParent]="'groupDrawer'"</code>, then close the outer drawer to see cascading cleanup.
            </p>
            <div class="feature-actions">
              <button type="button" class="btn btn-primary btn-sm" (click)="openGroupDrawer()">
                Open Group Drawer
              </button>
              <button
                type="button"
                class="btn btn-sm"
                [disabled]="!(drawerManager.isOpen$('groupDrawer') | async)"
                (click)="closeGroupDrawer()"
              >
                Close Parent (Cascade)
              </button>
            </div>
          </div>
        </article>

        <!-- Custom Adapter Card -->
        <article class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">3. Custom Adapter (<code>createCustomDrawerAdapter</code>)</h3>
              <p class="card-subtitle">
                Programmatic <code>bind()</code> for PrimeNG, NG-ZORRO, or boolean-driven UI drawers.
              </p>
            </div>
            <span
              class="badge"
              [ngClass]="customDrawerVisible ? 'badge-active' : 'badge-neutral'"
            >
              {{ customDrawerVisible ? 'visible=true' : 'visible=false' }}
            </span>
          </div>
          <div class="card-body">
            <p class="feature-copy">
              Adapts a plain component boolean (<code>customDrawerVisible</code>) and an RxJS
              <code>openedChange</code> stream without using <code>[ngxDrawerHost]</code>.
            </p>
            <div class="feature-actions">
              <button
                type="button"
                class="btn btn-soft btn-sm"
                (click)="toggleCustomAdapterDrawer()"
              >
                Toggle Custom Drawer (<code>toggle()</code>)
              </button>
            </div>
          </div>
        </article>

        <!-- Standalone DrawerLifecycleScope Card -->
        <demo-scope-card></demo-scope-card>
      </section>

      <!-- Section 3: Live Lifecycle Inspector -->
      <demo-lifecycle-inspector></demo-lifecycle-inspector>
    </div>

    <!-- =============================================================== -->
    <!-- PHYSICAL DRAWER 1: Shared Multi-Key Drawer (Edit + Preview)     -->
    <!-- =============================================================== -->
    <demo-slide-drawer
      #sharedDrawer
      width="510px"
      [zIndex]="40"
      ariaLabel="Shared Policy Drawer"
      [ngxDrawerHost]="['drawerEditPolicy', 'drawerPrePolicy']"
      [ngxDrawerTarget]="sharedDrawer"
      #sharedHost="ngxDrawerHost"
    >
      <ng-container [ngSwitch]="sharedHost.activeKey">
        <demo-edit-policy-drawer
          *ngSwitchCase="'drawerEditPolicy'"
          [policy]="sharedHost.data?.policy"
        ></demo-edit-policy-drawer>

        <demo-preview-policy-drawer
          *ngSwitchCase="'drawerPrePolicy'"
          [payload]="sharedHost.data"
          (switchToEdit)="onSwitchFromPreviewToEdit($event)"
        ></demo-preview-policy-drawer>
      </ng-container>
    </demo-slide-drawer>

    <!-- =============================================================== -->
    <!-- PHYSICAL DRAWER 2: Parent Group Drawer                          -->
    <!-- =============================================================== -->
    <demo-slide-drawer
      #groupDrawer
      width="460px"
      [zIndex]="45"
      ariaLabel="Underwriting Group Drawer"
      [ngxDrawerHost]="'groupDrawer'"
      [ngxDrawerTarget]="groupDrawer"
      #groupHost="ngxDrawerHost"
    >
      <div class="nested-shell" *ngIf="groupHost.isOpen">
        <header class="nested-header">
          <div>
            <div class="nested-eyebrow">Parent Drawer · <code>groupDrawer</code></div>
            <h3>Underwriting Team Roster</h3>
          </div>
          <button type="button" class="btn btn-sm" (click)="closeGroupDrawer()">✕</button>
        </header>

        <div class="nested-body">
          <p class="nested-hint">
            Select any team member below to open the nested child drawer
            (<code>memberDetailDrawer</code>). Closing this parent drawer automatically closes the child!
          </p>

          <div class="member-list">
            <button
              type="button"
              class="member-card"
              *ngFor="let member of teamMembers"
              (click)="openMemberDetail(member)"
            >
              <div class="member-avatar">{{ member.name.slice(0, 1) }}</div>
              <div class="member-info">
                <strong>{{ member.name }}</strong>
                <span>{{ member.role }} · {{ member.department }}</span>
              </div>
              <span class="badge badge-indigo">Inspect →</span>
            </button>
          </div>
        </div>

        <footer class="nested-footer">
          <button type="button" class="btn btn-danger-outline" (click)="closeGroupDrawer()">
            Close Parent Drawer (Cascades to Child)
          </button>
        </footer>
      </div>
    </demo-slide-drawer>

    <!-- =============================================================== -->
    <!-- PHYSICAL DRAWER 3: Child Member Drawer (ngxDrawerParent)        -->
    <!-- =============================================================== -->
    <demo-slide-drawer
      #memberDrawer
      width="370px"
      [zIndex]="55"
      ariaLabel="Member Detail Drawer"
      [ngxDrawerHost]="'memberDetailDrawer'"
      [ngxDrawerTarget]="memberDrawer"
      [ngxDrawerParent]="'groupDrawer'"
      #memberHost="ngxDrawerHost"
    >
      <div class="nested-shell" *ngIf="memberHost.isOpen && memberHost.data as member">
        <header class="nested-header child-header">
          <div>
            <div class="nested-eyebrow">
              Child Drawer · <code>memberDetailDrawer</code>
              <span>(parent: <code>groupDrawer</code>)</span>
            </div>
            <h3>{{ member.name }}</h3>
          </div>
          <button type="button" class="btn btn-sm" (click)="memberHost.close()">✕</button>
        </header>

        <div class="nested-body">
          <div class="kv-list">
            <div class="kv-row">
              <span>Role</span>
              <strong>{{ member.role }}</strong>
            </div>
            <div class="kv-row">
              <span>Department</span>
              <strong>{{ member.department }}</strong>
            </div>
            <div class="kv-row">
              <span>Email</span>
              <strong>{{ member.email }}</strong>
            </div>
            <div class="kv-row">
              <span>Policies Managed</span>
              <strong>{{ member.policiesManaged }}</strong>
            </div>
          </div>

          <div class="cascade-callout">
            <strong>Try Cascading Close:</strong>
            <p>
              Click the button below to close the <em>parent</em> <code>groupDrawer</code> directly.
              Notice this child closes automatically with reason <code>parent-closed</code>!
            </p>
            <button
              type="button"
              class="btn btn-danger btn-sm"
              (click)="closeGroupDrawer()"
            >
              Close Parent <code>groupDrawer</code> Now
            </button>
          </div>
        </div>

        <footer class="nested-footer">
          <button type="button" class="btn" (click)="memberHost.close()">
            Close Child Only
          </button>
        </footer>
      </div>
    </demo-slide-drawer>

    <!-- =============================================================== -->
    <!-- HEADLESS CSS DRAWER: No [ngxDrawerTarget] needed!               -->
    <!-- =============================================================== -->
    <div
      class="headless-backdrop"
      [class.is-open]="filterHost.isOpen"
      (click)="filterHost.close(undefined, { reason: 'backdrop-or-escape' })"
    ></div>
    <aside
      class="headless-drawer"
      [ngxDrawerHost]="'quickFilters'"
      #filterHost="ngxDrawerHost"
    >
      <div class="nested-shell" *ngIf="filterHost.isOpen">
        <header class="nested-header">
          <div>
            <div class="nested-eyebrow">Headless CSS Host · <code>quickFilters</code></div>
            <h3>Quick Policy Filters</h3>
          </div>
          <button type="button" class="btn btn-sm" (click)="filterHost.close()">✕</button>
        </header>

        <div class="nested-body">
          <p class="nested-hint">
            This drawer has <strong>no <code>[ngxDrawerTarget]</code></strong>. Its slide animation is
            driven purely by CSS matching <code>[data-drawer-open="true"]</code> and
            <code>.ngx-drawer-open</code> set automatically by <code>NgxDrawerHostDirective</code>.
          </p>

          <div class="field">
            <label for="filterSearch">Search Policy # or Holder</label>
            <input
              id="filterSearch"
              class="input"
              type="text"
              placeholder="e.g. Elena or POL-1002"
              [value]="filterState.search"
              (input)="updateFilterSearch($event)"
            />
          </div>

          <div class="field">
            <label for="filterStatus">Policy Status</label>
            <select
              id="filterStatus"
              class="select"
              [value]="filterState.status"
              (change)="updateFilterStatus($event)"
            >
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Pending">Pending</option>
              <option value="Lapsed">Lapsed</option>
            </select>
          </div>
        </div>

        <footer class="nested-footer">
          <button type="button" class="btn" (click)="resetFilters()">Reset</button>
          <button type="button" class="btn btn-primary" (click)="filterHost.close()">Done</button>
        </footer>
      </div>
    </aside>

    <!-- =============================================================== -->
    <!-- CUSTOM ADAPTER DRAWER: Driven by createCustomDrawerAdapter()    -->
    <!-- =============================================================== -->
    <div
      class="custom-backdrop"
      *ngIf="customDrawerVisible"
      (click)="onCustomExternalClose()"
    >
      <aside class="custom-panel" (click)="$event.stopPropagation()">
        <header class="nested-header">
          <div>
            <div class="nested-eyebrow">
              <code>createCustomDrawerAdapter()</code> · <code>customAdapterDrawer</code>
            </div>
            <h3>Third-Party Widget Adapter</h3>
          </div>
          <button type="button" class="btn btn-sm" (click)="onCustomExternalClose()">✕</button>
        </header>

        <div class="nested-body">
          <p class="nested-hint">
            Bound programmatically via <code>drawerManager.bind(adapter, 'customAdapterDrawer', {{ '{' }} destroyRef {{ '}' }})</code>.
            Clicking the backdrop emits <code>false</code> on <code>openedChange$</code>, keeping the
            manager service 100% synchronized.
          </p>
          <div class="kv-list">
            <div class="kv-row">
              <span>Adapter Source</span>
              <strong>Boolean + Subject&lt;boolean&gt;</strong>
            </div>
            <div class="kv-row">
              <span>Payload</span>
              <strong>{{ customHostController?.data | json }}</strong>
            </div>
          </div>
        </div>

        <footer class="nested-footer">
          <button type="button" class="btn btn-primary" (click)="closeCustomAdapterDrawer()">
            Close via Service
          </button>
        </footer>
      </aside>
    </div>
  `,
  styles: [
    `
      .workbench {
        display: flex;
        flex-direction: column;
        gap: 20px;
      }

      .toolbar {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 10px;
      }

      .policy-select {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 12px;
        font-weight: 600;
        color: #475569;
      }

      .select-compact {
        width: auto;
        padding: 5px 8px;
        font-size: 12px;
      }

      .filter-dot {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 18px;
        height: 18px;
        padding: 0 5px;
        border-radius: 999px;
        background: #4f46e5;
        color: #ffffff;
        font-size: 11px;
        font-weight: 700;
      }

      .table-wrap {
        overflow-x: auto;
      }

      .data-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 13.5px;
      }

      .data-table th {
        text-align: left;
        padding: 11px 16px;
        font-size: 11.5px;
        font-weight: 650;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #64748b;
        background: #f8fafc;
        border-bottom: 1px solid #e2e8f0;
      }

      .data-table td {
        padding: 12px 16px;
        border-bottom: 1px solid #f1f5f9;
        vertical-align: middle;
      }

      .data-table tbody tr:hover {
        background: #f8fafc;
      }

      .holder-name {
        font-weight: 600;
        color: #0f172a;
      }

      .holder-sub {
        font-size: 12px;
        color: #64748b;
      }

      .num {
        font-variant-numeric: tabular-nums;
        font-weight: 600;
      }

      .muted {
        color: #64748b;
        font-size: 12.5px;
      }

      .col-actions {
        text-align: right;
        white-space: nowrap;
      }

      .row-actions {
        display: inline-flex;
        gap: 6px;
      }

      .empty-cell {
        text-align: center;
        padding: 28px 16px !important;
        color: #64748b;
        display: table-cell;
      }

      .feature-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 16px;
      }

      @media (max-width: 1024px) {
        .feature-grid {
          grid-template-columns: 1fr;
        }
      }

      .feature-copy {
        font-size: 13px;
        color: #475569;
        margin-bottom: 14px;
      }

      .feature-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }

      /* Nested & Headless Drawer Content Shells */
      .nested-shell {
        display: flex;
        flex-direction: column;
        height: 100%;
      }

      .nested-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;
        padding: 18px 20px;
        border-bottom: 1px solid #e2e8f0;
      }

      .child-header {
        background: #eef2ff;
      }

      .nested-eyebrow {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 5px;
        font-size: 11.5px;
        color: #64748b;
        margin-bottom: 4px;
      }

      .nested-header h3 {
        font-size: 16px;
        font-weight: 700;
      }

      .nested-body {
        flex: 1;
        overflow-y: auto;
        padding: 18px 20px;
      }

      .nested-hint {
        font-size: 12.5px;
        color: #475569;
        margin-bottom: 16px;
      }

      .nested-footer {
        display: flex;
        justify-content: flex-end;
        gap: 8px;
        padding: 14px 20px;
        border-top: 1px solid #e2e8f0;
        background: #f8fafc;
      }

      .member-list {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }

      .member-card {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px 14px;
        border-radius: 10px;
        border: 1px solid #e2e8f0;
        background: #ffffff;
        cursor: pointer;
        text-align: left;
        font-family: inherit;
        transition: border-color 0.15s ease, background-color 0.15s ease;
      }

      .member-card:hover {
        border-color: #a5b4fc;
        background: #f8fafc;
      }

      .member-avatar {
        width: 36px;
        height: 36px;
        border-radius: 999px;
        background: #eef2ff;
        color: #4f46e5;
        font-weight: 700;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }

      .member-info {
        flex: 1;
        display: flex;
        flex-direction: column;
      }

      .member-info strong {
        font-size: 13.5px;
        color: #0f172a;
      }

      .member-info span {
        font-size: 12px;
        color: #64748b;
      }

      .kv-list {
        border: 1px solid #e2e8f0;
        border-radius: 10px;
        overflow: hidden;
        margin-bottom: 16px;
      }

      .kv-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 10px 14px;
        border-bottom: 1px solid #f1f5f9;
        font-size: 13px;
      }

      .kv-row:last-child {
        border-bottom: none;
      }

      .kv-row span {
        color: #64748b;
      }

      .cascade-callout {
        padding: 14px;
        border-radius: 10px;
        background: #fef2f2;
        border: 1px solid #fecaca;
      }

      .cascade-callout strong {
        display: block;
        color: #991b1b;
        font-size: 13px;
        margin-bottom: 4px;
      }

      .cascade-callout p {
        font-size: 12px;
        color: #7f1d1d;
        margin-bottom: 12px;
      }

      /* Headless CSS Drawer driven purely by [data-drawer-open="true"] */
      .headless-backdrop {
        position: fixed;
        inset: 0;
        z-index: 60;
        background: rgba(15, 23, 42, 0.32);
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.2s ease;
      }

      .headless-backdrop.is-open {
        opacity: 1;
        pointer-events: auto;
      }

      .headless-drawer {
        position: fixed;
        top: 0;
        left: 0;
        bottom: 0;
        width: 360px;
        max-width: 90vw;
        z-index: 65;
        background: #ffffff;
        border-right: 1px solid #e2e8f0;
        box-shadow: 12px 0 36px rgba(15, 23, 42, 0.16);
        transform: translateX(-100%);
        transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
      }

      .headless-drawer[data-drawer-open='true'] {
        transform: translateX(0);
      }

      /* Custom Adapter Drawer */
      .custom-backdrop {
        position: fixed;
        inset: 0;
        z-index: 70;
        background: rgba(15, 23, 42, 0.42);
        display: flex;
        justify-content: flex-end;
      }

      .custom-panel {
        width: 400px;
        max-width: 92vw;
        height: 100%;
        background: #ffffff;
        box-shadow: -12px 0 36px rgba(15, 23, 42, 0.2);
        display: flex;
        flex-direction: column;
      }
    `,
  ],
})
export class WorkbenchPageComponent implements OnInit {
  readonly drawerManager = inject(DrawerLifecycleManagerService);
  private readonly eventLog = inject(DemoEventLogService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);

  policies: PolicyRecord[] = INITIAL_POLICIES.map((p) => ({ ...p }));
  readonly teamMembers = TEAM_MEMBERS;

  reopenPolicy: DrawerReopenPolicy = 'restart-session';
  filterState: PolicyFilterPayload = { status: 'All', search: '' };

  // Custom adapter state (simulating PrimeNG / NG-ZORRO / plain boolean drawer)
  customDrawerVisible = false;
  private readonly customOpenedChange$ = new Subject<boolean>();
  customHostController: DrawerHostController | null = null;

  get filteredPolicies(): PolicyRecord[] {
    const query = this.filterState.search.trim().toLowerCase();
    return this.policies.filter((policy) => {
      const matchesStatus =
        this.filterState.status === 'All' || policy.status === this.filterState.status;
      const matchesQuery =
        query.length === 0 ||
        policy.polNum.toLowerCase().includes(query) ||
        policy.holderName.toLowerCase().includes(query) ||
        policy.plan.toLowerCase().includes(query);
      return matchesStatus && matchesQuery;
    });
  }

  get activeFilterCount(): number {
    let count = 0;
    if (this.filterState.status !== 'All') count++;
    if (this.filterState.search.trim().length > 0) count++;
    return count;
  }

  ngOnInit(): void {
    const customAdapter = createCustomDrawerAdapter({
      getOpened: () => this.customDrawerVisible,
      open: () => {
        this.customDrawerVisible = true;
        this.cdr.markForCheck();
      },
      close: () => {
        this.customDrawerVisible = false;
        this.cdr.markForCheck();
      },
      openedChange: this.customOpenedChange$.asObservable(),
    });

    this.customHostController = this.drawerManager.bind(
      customAdapter,
      'customAdapterDrawer',
      {
        destroyRef: this.destroyRef,
      },
    );

    this.destroyRef.onDestroy(() => {
      this.customOpenedChange$.complete();
    });
  }

  trackByPolicyId(_index: number, policy: PolicyRecord): string {
    return policy.id;
  }

  onReopenPolicyChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (
      value === 'restart-session' ||
      value === 'update-data' ||
      value === 'ignore'
    ) {
      this.reopenPolicy = value;
    }
  }

  onEditPolicy(policy: PolicyRecord): void {
    const ref = this.drawerManager.open<EditPolicyPayload, EditPolicyResult>(
      'drawerEditPolicy',
      { policy },
      { reopenPolicy: this.reopenPolicy },
    );

    ref.afterClosed().subscribe((result) => {
      this.handleEditCloseResult(result);
    });
  }

  onPreviewPolicy(policy: PolicyRecord): void {
    this.drawerManager.open<PreviewPolicyPayload>(
      'drawerPrePolicy',
      { policy },
      { reopenPolicy: this.reopenPolicy },
    );
  }

  async onSwitchFromPreviewToEdit(policy: PolicyRecord): Promise<void> {
    const ref = await this.drawerManager.switchTo<EditPolicyPayload, EditPolicyResult>(
      'drawerPrePolicy',
      'drawerEditPolicy',
      { policy },
    );
    ref?.afterClosed().subscribe((result) => {
      this.handleEditCloseResult(result);
    });
  }

  openGroupDrawer(): void {
    this.drawerManager.open('groupDrawer', { teamSize: this.teamMembers.length });
  }

  closeGroupDrawer(): void {
    void this.drawerManager.close('groupDrawer');
  }

  openMemberDetail(member: TeamMember): void {
    this.drawerManager.open('memberDetailDrawer', member, {
      parentKey: 'groupDrawer',
    });
  }

  openHeadlessFilters(): void {
    this.drawerManager.open<PolicyFilterPayload>('quickFilters', {
      ...this.filterState,
    });
  }

  updateFilterSearch(event: Event): void {
    const search = (event.target as HTMLInputElement).value;
    this.filterState = { ...this.filterState, search };
  }

  updateFilterStatus(event: Event): void {
    const raw = (event.target as HTMLSelectElement).value;
    if (raw === 'All' || raw === 'Active' || raw === 'Pending' || raw === 'Lapsed') {
      this.filterState = { ...this.filterState, status: raw as PolicyStatus | 'All' };
    }
  }

  resetFilters(): void {
    this.filterState = { status: 'All', search: '' };
  }

  toggleCustomAdapterDrawer(): void {
    this.drawerManager.toggle('customAdapterDrawer', {
      source: 'createCustomDrawerAdapter',
      openedAt: new Date().toLocaleTimeString(),
    });
  }

  closeCustomAdapterDrawer(): void {
    void this.drawerManager.close('customAdapterDrawer');
  }

  onCustomExternalClose(): void {
    this.customDrawerVisible = false;
    this.customOpenedChange$.next(false);
    this.cdr.markForCheck();
  }

  private handleEditCloseResult(result: EditPolicyResult | undefined): void {
    if (!result?.saved || !result.policy) {
      return;
    }

    const updated = result.policy;
    this.policies = this.policies.map((p) => (p.id === updated.id ? updated : p));
    this.eventLog.showToast(
      `Saved ${updated.polNum} (${updated.holderName}) via DrawerRef.afterClosed()`,
      'success',
    );
    this.cdr.markForCheck();
  }
}

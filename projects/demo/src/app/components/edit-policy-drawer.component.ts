import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Input,
  OnChanges,
  OnInit,
  SimpleChanges,
  inject,
} from '@angular/core';
import { DrawerLifecycleManagerService } from 'ngx-drawer-life-cycle-manager';
import {
  EditPolicyResult,
  PolicyRecord,
  PolicyStatus,
  PreviewPolicyPayload,
} from '../demo.models';
import { ConfirmDialogService } from '../services/confirm-dialog.service';
import { DemoEventLogService } from '../services/demo-event-log.service';

@Component({
  selector: 'demo-edit-policy-drawer',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="drawer-shell" *ngIf="draft">
      <header class="drawer-header">
        <div>
          <div class="drawer-eyebrow">
            <span>Shared Drawer · Key</span>
            <code>drawerEditPolicy</code>
          </div>
          <h3>Edit Policy {{ draft.polNum }}</h3>
        </div>
        <button type="button" class="btn btn-sm" (click)="onCancel()">✕</button>
      </header>

      <div class="drawer-body">
        <div class="guard-banner" [class.is-dirty]="isDirty">
          <div class="guard-dot"></div>
          <div>
            <strong>{{ isDirty ? 'Unsaved changes detected' : 'Form is clean' }}</strong>
            <p>
              {{
                isDirty
                  ? 'Try clicking the backdrop, pressing ESC, or switching to Preview — the async beforeClose guard will prompt and restore the drawer if cancelled.'
                  : 'Modify any field below to arm the async beforeClose guard.'
              }}
            </p>
          </div>
        </div>

        <div class="field">
          <label for="holderName">Policyholder Name</label>
          <input
            id="holderName"
            class="input"
            type="text"
            [value]="draft.holderName"
            (input)="updateField('holderName', readInputValue($event))"
          />
        </div>

        <div class="field">
          <label for="jointLife">Joint Life / Beneficiary</label>
          <input
            id="jointLife"
            class="input"
            type="text"
            [value]="draft.jointLife"
            (input)="updateField('jointLife', readInputValue($event))"
          />
        </div>

        <div class="field-row">
          <div class="field">
            <label for="premium">Monthly Premium ($)</label>
            <input
              id="premium"
              class="input"
              type="number"
              min="10"
              step="5"
              [value]="draft.premium"
              (input)="updatePremium(readInputValue($event))"
            />
          </div>

          <div class="field">
            <label for="status">Status</label>
            <select
              id="status"
              class="select"
              [value]="draft.status"
              (change)="updateStatus(readSelectValue($event))"
            >
              <option value="Active">Active</option>
              <option value="Pending">Pending</option>
              <option value="Lapsed">Lapsed</option>
            </select>
          </div>
        </div>

        <div class="switch-box">
          <div>
            <strong>Guarded Switch Demo</strong>
            <p>Uses <code>switchTo('drawerEditPolicy', 'drawerPrePolicy')</code> to evaluate guards before switching.</p>
          </div>
          <button
            type="button"
            class="btn btn-soft btn-sm"
            (click)="onSwitchToPreview()"
          >
            Switch to Preview
          </button>
        </div>
      </div>

      <footer class="drawer-footer">
        <button type="button" class="btn" (click)="onCancel()">Cancel</button>
        <button
          type="button"
          class="btn btn-primary"
          [disabled]="!isDirty"
          (click)="onSave()"
        >
          Save &amp; Return Result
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
      }

      .guard-banner {
        display: flex;
        gap: 10px;
        padding: 12px 14px;
        border-radius: 10px;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        margin-bottom: 18px;
        transition: background-color 0.2s ease, border-color 0.2s ease;
      }

      .guard-banner.is-dirty {
        background: #fffbeb;
        border-color: #fde68a;
      }

      .guard-dot {
        width: 10px;
        height: 10px;
        border-radius: 999px;
        background: #94a3b8;
        margin-top: 5px;
        flex-shrink: 0;
      }

      .guard-banner.is-dirty .guard-dot {
        background: #d97706;
        box-shadow: 0 0 0 3px rgba(217, 119, 6, 0.2);
      }

      .guard-banner strong {
        display: block;
        font-size: 13px;
        color: #0f172a;
      }

      .guard-banner p {
        font-size: 12px;
        color: #475569;
        margin-top: 2px;
      }

      .field-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 12px;
      }

      .switch-box {
        margin-top: 16px;
        padding: 14px;
        border-radius: 10px;
        background: #f8fafc;
        border: 1px dashed #cbd5e1;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }

      .switch-box strong {
        display: block;
        font-size: 13px;
      }

      .switch-box p {
        font-size: 12px;
        color: #64748b;
        margin-top: 2px;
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
export class EditPolicyDrawerComponent implements OnInit, OnChanges {
  private readonly drawerManager = inject(DrawerLifecycleManagerService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly eventLog = inject(DemoEventLogService);
  private readonly destroyRef = inject(DestroyRef);

  @Input() policy?: PolicyRecord;

  draft: PolicyRecord | null = null;
  isDirty = false;

  ngOnInit(): void {
    this.drawerManager.registerBeforeClose(
      'drawerEditPolicy',
      async (ctx) => {
        if (!this.isDirty) {
          return true;
        }

        this.eventLog.log(
          'guard',
          ctx.key,
          `beforeClose triggered (reason: ${ctx.reason}) — awaiting user decision`,
          'prompting',
        );

        const discard = await this.confirmDialog.confirm({
          title: 'Discard unsaved policy changes?',
          message: `You have unsaved edits on ${this.draft?.polNum ?? 'this policy'}. Closing via "${ctx.reason}" will lose them.`,
          confirmLabel: 'Discard & Close',
          cancelLabel: 'Keep Editing',
        });

        this.eventLog.log(
          'guard',
          ctx.key,
          discard
            ? 'beforeClose guard approved closing'
            : 'beforeClose guard BLOCKED closing — drawer restored open',
          discard ? 'allowed' : 'blocked',
        );

        return discard;
      },
      this.destroyRef,
    );
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['policy'] && this.policy) {
      this.draft = { ...this.policy };
      this.isDirty = false;
    }
  }

  readInputValue(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  readSelectValue(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  updateField(field: 'holderName' | 'jointLife', value: string): void {
    if (!this.draft) {
      return;
    }
    this.draft = { ...this.draft, [field]: value };
    this.isDirty = true;
  }

  updatePremium(raw: string): void {
    if (!this.draft) {
      return;
    }
    const parsed = Number(raw);
    this.draft = {
      ...this.draft,
      premium: Number.isFinite(parsed) && parsed >= 0 ? parsed : this.draft.premium,
    };
    this.isDirty = true;
  }

  updateStatus(raw: string): void {
    if (!this.draft) {
      return;
    }
    if (raw === 'Active' || raw === 'Pending' || raw === 'Lapsed') {
      this.draft = { ...this.draft, status: raw as PolicyStatus };
      this.isDirty = true;
    }
  }

  onCancel(): void {
    void this.drawerManager.close<EditPolicyResult>('drawerEditPolicy', {
      saved: false,
    });
  }

  onSave(): void {
    if (!this.draft) {
      return;
    }
    const updated: PolicyRecord = {
      ...this.draft,
      updatedAt: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    };
    this.isDirty = false;
    void this.drawerManager.close<EditPolicyResult>(
      'drawerEditPolicy',
      { saved: true, policy: updated },
      { force: true },
    );
  }

  async onSwitchToPreview(): Promise<void> {
    if (!this.policy) {
      return;
    }
    const switchedRef = await this.drawerManager.switchTo<PreviewPolicyPayload>(
      'drawerEditPolicy',
      'drawerPrePolicy',
      { policy: this.policy },
    );
    if (!switchedRef) {
      this.eventLog.showToast('Switch blocked by beforeClose guard!', 'warning');
    }
  }
}

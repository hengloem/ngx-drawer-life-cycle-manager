import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, HostListener } from '@angular/core';
import { ConfirmDialogService } from '../services/confirm-dialog.service';

@Component({
  selector: 'demo-confirm-dialog',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="confirm-overlay"
      *ngIf="dialogService.active$ | async as dialog"
      (click)="dialogService.respond(false)"
    >
      <div
        class="confirm-modal"
        role="alertdialog"
        aria-modal="true"
        (click)="$event.stopPropagation()"
      >
        <div class="confirm-icon">!</div>
        <div class="confirm-content">
          <h3>{{ dialog.title }}</h3>
          <p>{{ dialog.message }}</p>
        </div>
        <div class="confirm-actions">
          <button
            type="button"
            class="btn"
            (click)="dialogService.respond(false)"
          >
            {{ dialog.cancelLabel }}
          </button>
          <button
            type="button"
            class="btn btn-danger"
            (click)="dialogService.respond(true)"
          >
            {{ dialog.confirmLabel }}
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [
    `
      .confirm-overlay {
        position: fixed;
        inset: 0;
        z-index: 200;
        background: rgba(15, 23, 42, 0.52);
        backdrop-filter: blur(3px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
        animation: fadeIn 0.14s ease-out;
      }

      .confirm-modal {
        width: 100%;
        max-width: 420px;
        background: #ffffff;
        border: 1px solid #e2e8f0;
        border-radius: 14px;
        padding: 20px;
        box-shadow: 0 24px 60px rgba(15, 23, 42, 0.25);
      }

      .confirm-icon {
        width: 36px;
        height: 36px;
        border-radius: 999px;
        background: #fef2f2;
        color: #dc2626;
        border: 1px solid #fecaca;
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 800;
        font-size: 16px;
        margin-bottom: 12px;
      }

      .confirm-content h3 {
        font-size: 16px;
        font-weight: 650;
        color: #0f172a;
        margin-bottom: 6px;
      }

      .confirm-content p {
        font-size: 13.5px;
        color: #475569;
        line-height: 1.5;
      }

      .confirm-actions {
        display: flex;
        justify-content: flex-end;
        gap: 10px;
        margin-top: 20px;
      }

      @keyframes fadeIn {
        from {
          opacity: 0;
        }
        to {
          opacity: 1;
        }
      }
    `,
  ],
})
export class ConfirmDialogComponent {
  constructor(readonly dialogService: ConfirmDialogService) {}

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.dialogService.isOpen) {
      this.dialogService.respond(false);
    }
  }
}

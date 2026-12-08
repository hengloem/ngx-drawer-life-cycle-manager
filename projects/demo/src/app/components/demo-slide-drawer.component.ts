import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  HostListener,
  Input,
  OnDestroy,
} from '@angular/core';
import { Subject } from 'rxjs';
import { DrawerLike } from 'ngx-drawer-life-cycle-manager';
import { ConfirmDialogService } from '../services/confirm-dialog.service';

/**
 * Dependency-free slide-over drawer implementing `DrawerLike`.
 * Mirrors Angular Material's `MatDrawer` contract (`opened`, `open()`, `close()`, `closedStart`)
 * including backdrop click and Escape key close notifications.
 */
@Component({
  selector: 'demo-slide-drawer',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="drawer-layer"
      [class.is-open]="opened"
      [style.z-index]="zIndex"
      [attr.aria-hidden]="!opened"
    >
      <div class="drawer-backdrop" (click)="onBackdropClick()"></div>
      <section
        class="drawer-panel"
        role="dialog"
        [attr.aria-label]="ariaLabel"
        [style.width]="width"
      >
        <ng-content></ng-content>
      </section>
    </div>
  `,
  styles: [
    `
      .drawer-layer {
        position: fixed;
        inset: 0;
        pointer-events: none;
        visibility: hidden;
        transition: visibility 0.24s ease;
      }

      .drawer-layer.is-open {
        pointer-events: auto;
        visibility: visible;
      }

      .drawer-backdrop {
        position: absolute;
        inset: 0;
        background: rgba(15, 23, 42, 0.36);
        backdrop-filter: blur(2px);
        opacity: 0;
        transition: opacity 0.22s ease;
      }

      .drawer-layer.is-open .drawer-backdrop {
        opacity: 1;
      }

      .drawer-panel {
        position: absolute;
        top: 0;
        right: 0;
        bottom: 0;
        max-width: 94vw;
        background: #ffffff;
        box-shadow: -12px 0 38px rgba(15, 23, 42, 0.18);
        border-left: 1px solid #e2e8f0;
        display: flex;
        flex-direction: column;
        transform: translateX(100%);
        transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
        overflow: hidden;
      }

      .drawer-layer.is-open .drawer-panel {
        transform: translateX(0);
      }
    `,
  ],
})
export class DemoSlideDrawerComponent implements DrawerLike, OnDestroy {
  @Input() width = '500px';
  @Input() zIndex = 40;
  @Input() ariaLabel = 'Drawer panel';
  @Input() disableClose = false;

  opened = false;

  private readonly _closedStart$ = new Subject<void>();
  readonly closedStart = this._closedStart$.asObservable();

  constructor(
    private readonly cdr: ChangeDetectorRef,
    private readonly confirmDialog: ConfirmDialogService,
  ) {}

  open(): void {
    if (this.opened) {
      return;
    }
    this.opened = true;
    this.cdr.markForCheck();
  }

  close(): void {
    if (!this.opened) {
      return;
    }
    this.opened = false;
    this.cdr.markForCheck();
  }

  onBackdropClick(): void {
    if (!this.opened || this.disableClose) {
      return;
    }
    this.triggerExternalClose();
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscapeKey(event: KeyboardEvent): void {
    if (!this.opened || this.disableClose || this.confirmDialog.isOpen) {
      return;
    }
    if (event.defaultPrevented) {
      return;
    }
    event.preventDefault();
    this.triggerExternalClose();
  }

  ngOnDestroy(): void {
    this._closedStart$.complete();
  }

  private triggerExternalClose(): void {
    this.opened = false;
    this.cdr.markForCheck();
    // Emits closedStart just like Angular Material's MatDrawer.
    // DrawerHostController intercepts this, evaluates any beforeClose guard,
    // and automatically calls open() again if the guard rejects closing!
    this._closedStart$.next();
  }
}

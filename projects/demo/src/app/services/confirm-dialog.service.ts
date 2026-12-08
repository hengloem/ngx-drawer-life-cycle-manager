import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export interface ConfirmDialogRequest {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
}

interface ActiveConfirmDialog extends ConfirmDialogRequest {
  resolve: (accepted: boolean) => void;
}

@Injectable({ providedIn: 'root' })
export class ConfirmDialogService {
  private readonly _active$ = new BehaviorSubject<ActiveConfirmDialog | null>(null);
  readonly active$ = this._active$.asObservable();

  get isOpen(): boolean {
    return this._active$.getValue() !== null;
  }

  confirm(options: Partial<ConfirmDialogRequest> & { message: string }): Promise<boolean> {
    // Resolve any previous dialog safely as cancelled before opening a new one.
    const previous = this._active$.getValue();
    if (previous) {
      previous.resolve(false);
    }

    return new Promise<boolean>((resolve) => {
      this._active$.next({
        title: options.title ?? 'Confirm Action',
        message: options.message,
        confirmLabel: options.confirmLabel ?? 'Discard Changes',
        cancelLabel: options.cancelLabel ?? 'Keep Editing',
        resolve,
      });
    });
  }

  respond(accepted: boolean): void {
    const active = this._active$.getValue();
    if (!active) {
      return;
    }
    this._active$.next(null);
    active.resolve(accepted);
  }
}

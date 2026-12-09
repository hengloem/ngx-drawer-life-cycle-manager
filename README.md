# ngx-drawer-life-cycle-manager

Zero-boilerplate, leak-free drawer lifecycle management for Angular 16+.

Works seamlessly with **Angular Material (`MatDrawer` / `MatSidenav`)**, **PrimeNG**, **NG-ZORRO**, or **pure CSS/Tailwind drawers** — with zero hard UI-library dependencies.

- **Live Demo:** https://ngx-drawer-life-cycle-manager.vercel.app/workbench
- **Repository:** https://github.com/hengloem/ngx-drawer-life-cycle-manager

## Why this package exists

Managing drawers across a real Angular app usually leads to subtle lifecycle bugs:

- Stale `BehaviorSubject(true)` state reopening a drawer after navigating away and back.
- Single-shot `destroy$` subjects dying permanently after the first close.
- Backdrop click / `ESC` key closing the drawer visually while service state stays `true`.
- Shared `<mat-drawer>` instances switching between views (`edit` vs `preview`) leaving the previous key stuck open.
- Memory leaks from forgotten `ngOnDestroy` unsubscriptions across list pages.
- No typed payload passing, no `afterClosed(result)` callback, and no `beforeClose` guard for dirty forms.

`ngx-drawer-life-cycle-manager` eliminates all of that in a few lines of code.

---

## Features

- **Zero-boilerplate `[ngxDrawerHost]` directive** — automatic init reset, two-way `closedStart` / `openedChange` sync, `OnPush` support, and automatic teardown on destroy.
- **Multi-key mutual exclusion** — bind `['drawerEditPolicy', 'drawerPrePolicy']` to a single `<mat-drawer>` without flicker or stuck state.
- **Typed `open(key, data)` -> `DrawerRef`** — pass typed data in and receive close results via `afterClosed()`, just like `MatDialog`.
- **Per-session lifecycle cleanup** — `onCloseSignal(key)`, `ref.track(sub)`, and standalone `DrawerLifecycleScope` cancel in-flight HTTP calls on close and recreate cleanly on reopen.
- **Sync & async `beforeClose` guards** — block programmatic, backdrop, or `ESC` closes when a form has unsaved changes (automatically restoring the drawer if blocked).
- **Nested drawer cascading** — bind child drawers via `ngxDrawerParent` / `parentKey` so closing an outer drawer closes nested drawers automatically.
- **Router integration** — one-line `connectRouter(router)` closes all drawers on `NavigationStart` without requiring `@angular/router` as a hard dependency.
- **NgModule & Standalone ready** — supports both `NgxDrawerLifecycleModule.forRoot()` and `provideNgxDrawerLifecycle()`.

---

## Installation

```bash
npm install ngx-drawer-life-cycle-manager
```

Peer dependencies: `@angular/core >= 16.0.0`, `@angular/common >= 16.0.0`, `rxjs ^7.5.0`.

---

## Setup

### NgModule Apps (Angular 16+)

```ts
import { NgModule } from '@angular/core';
import { NgxDrawerLifecycleModule } from 'ngx-drawer-life-cycle-manager';

@NgModule({
  imports: [
    NgxDrawerLifecycleModule.forRoot({
      defaultReopenPolicy: 'restart-session',
      debug: false,
    }),
  ],
})
export class AppModule {}
```

### Standalone Apps

```ts
import { bootstrapApplication } from '@angular/platform-browser';
import { provideNgxDrawerLifecycle } from 'ngx-drawer-life-cycle-manager';

bootstrapApplication(AppComponent, {
  providers: [
    provideNgxDrawerLifecycle({
      defaultReopenPolicy: 'restart-session',
    }),
  ],
});
```

---

## Quick Start (Angular Material `MatDrawer`)

### 1. Host Template — Single or Multi-Key Shared Drawer

```html
<mat-drawer-container>
  <mat-drawer
    #drawer
    class="width-100"
    mode="over"
    [ngxDrawerHost]="['drawerEditPolicy', 'drawerPrePolicy']"
    [ngxDrawerTarget]="drawer"
    #drawerHost="ngxDrawerHost"
  >
    <ng-container [ngSwitch]="drawerHost.activeKey">
      <app-edit-policy
        *ngSwitchCase="'drawerEditPolicy'"
        [polNum]="drawerHost.data?.polNum"
        [jointLife]="drawerHost.data?.jointLife"
      ></app-edit-policy>

      <app-preview-policy
        *ngSwitchCase="'drawerPrePolicy'"
        [polNum]="drawerHost.data?.polNum"
      ></app-preview-policy>
    </ng-container>
  </mat-drawer>

  <!-- Main page content -->
</mat-drawer-container>
```

### 2. Opening a Drawer & Receiving Close Results

```ts
import { Component } from '@angular/core';
import { DrawerLifecycleManagerService } from 'ngx-drawer-life-cycle-manager';

interface EditPolicyPayload {
  polNum: string;
  jointLife: string;
}

@Component({ /* ... */ })
export class PolicyListComponent {
  constructor(private readonly drawerManager: DrawerLifecycleManagerService) {}

  onEditPolicy(polNum: string, jointLife: string): void {
    this.drawerManager
      .open<EditPolicyPayload, boolean>('drawerEditPolicy', { polNum, jointLife })
      .afterClosed()
      .subscribe((saved) => {
        if (saved) {
          this.reloadList();
        }
      });
  }

  onPreviewPolicy(polNum: string): void {
    this.drawerManager.open('drawerPrePolicy', { polNum });
  }
}
```

### 3. Closing from Inside a Child Drawer Component

```ts
// Close by key with optional result:
this.drawerManager.close('drawerEditPolicy', true);

// Or close whichever drawer is topmost without hardcoding a key:
this.drawerManager.closeActive(true);
```

---

## Auto-Cancelling In-Flight Requests When Drawer Closes

```ts
import { takeUntil } from 'rxjs/operators';

loadPolicy(polNum: string): void {
  this.api
    .findPolicy(polNum)
    .pipe(takeUntil(this.drawerManager.onCloseSignal('drawerPrePolicy')))
    .subscribe((policy) => {
      this.polInf = policy;
    });
}
```

Or track any subscription/cleanup callback directly on the active session:

```ts
const sub = this.api.streamUpdates().subscribe(...);
this.drawerManager.track('drawerPrePolicy', sub);
```

---

## Guarding Unsaved Changes (`beforeClose`)

Supports synchronous booleans, `Promise<boolean>` (e.g., SweetAlert2 / MatDialog), and `Observable<boolean>`. If the user clicks the backdrop or presses `ESC` while dirty and cancels the prompt, the drawer automatically stays open without losing form state.

```ts
import { Component, DestroyRef, inject } from '@angular/core';
import { DrawerLifecycleManagerService } from 'ngx-drawer-life-cycle-manager';

export class EditPolicyComponent {
  private readonly drawerManager = inject(DrawerLifecycleManagerService);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.drawerManager.registerBeforeClose(
      'drawerEditPolicy',
      async () => {
        if (!this.form.dirty) return true;
        return confirm('Discard unsaved changes?');
      },
      this.destroyRef, // auto-unregisters on component destroy
    );
  }
}
```

---

## Nested Drawers

Bind a child drawer to its parent via `ngxDrawerParent` (or `parentKey` in `bind()` / `open()`). Closing the outer drawer automatically cascades to any open nested drawer:

```html
<mat-drawer
  #previewDrawer
  mode="over"
  [ngxDrawerHost]="'previewDrawer'"
  [ngxDrawerTarget]="previewDrawer"
  [ngxDrawerParent]="'groupDrawer'"
  #previewHost="ngxDrawerHost"
>
  <app-member-preview *ngIf="previewHost.isOpen" [member]="previewHost.data" />
</mat-drawer>
```

---

## Auto-Close on Route Navigation

In your `AppComponent`:

```ts
import { Component, DestroyRef, inject } from '@angular/core';
import { Router } from '@angular/router';
import { DrawerLifecycleManagerService } from 'ngx-drawer-life-cycle-manager';

@Component({ /* ... */ })
export class AppComponent {
  constructor(router: Router, drawerManager: DrawerLifecycleManagerService) {
    drawerManager.connectRouter(router, { destroyRef: inject(DestroyRef) });
  }
}
```

---

## Using with Custom / Headless / Third-Party Drawers

### Headless CSS Drawer (No `ngxDrawerTarget` Needed)

```html
<aside class="my-slideover" [ngxDrawerHost]="'filters'" #filterHost="ngxDrawerHost">
  <app-filter-panel *ngIf="filterHost.isOpen" [filters]="filterHost.data" />
</aside>
```

The directive automatically sets `data-drawer-open="true|false"`, `data-active-drawer`, and `.ngx-drawer-open` on the host element.

### Custom Adapter (PrimeNG, NG-ZORRO, or Component Signal/Boolean)

```ts
import { createCustomDrawerAdapter } from 'ngx-drawer-life-cycle-manager';

const adapter = createCustomDrawerAdapter({
  getOpened: () => this.visible,
  open: () => (this.visible = true),
  close: () => (this.visible = false),
  openedChange: this.visibleChange$,
});

this.host = this.drawerManager.bind(adapter, 'myDrawer', {
  destroyRef: this.destroyRef,
});
```

---

## Standalone `DrawerLifecycleScope`

Need a lightweight, reusable session scope outside of `DrawerLifecycleManagerService`? `DrawerLifecycleScope` fixes the classic single-shot `Subject` pitfall by recreating its session `Subject` on every `activate()` while preserving host-lifetime subscriptions until `dispose()`:

```ts
const scope = new DrawerLifecycleScope();

// Host listener (survives close/reopen, cleaned only on dispose)
scope.trackHost(
  drawer.closedStart.subscribe(() => scope.deactivate()),
);

// On open (safe to call repeatedly!)
scope.activate();
api.getData().pipe(takeUntil(scope.onClose())).subscribe(...);

// On component destroy
scope.dispose();
```

---

## API Reference

### `DrawerLifecycleManagerService`

| Method / Property | Description |
| --- | --- |
| `open<TData, TResult>(key, data?, options?)` | Opens a drawer and returns a `DrawerRef<TData, TResult>`. |
| `close<TResult>(key, result?, options?)` | Closes a drawer (evaluating `beforeClose` guards unless `{ force: true }`). |
| `closeActive<TResult>(result?, options?)` | Closes the topmost open drawer. |
| `closeAll(options?)` | Closes all open drawers in LIFO order. |
| `toggle(key, data?)` | Opens `key` if closed, closes it if open. |
| `switchTo(fromKey, toKey, data?, options?)` | Guarded switch: awaits `beforeClose` on `fromKey` before opening `toKey`. |
| `selectState(key)` / `isOpen$(key)` / `data$(key)` | Read-only reactive state observables. |
| `isOpen(key)` / `getData(key)` / `getActiveRef(key)` | Synchronous state snapshots. |
| `updateData(key, data)` | Updates payload of an open drawer without restarting its session. |
| `onOpen(key?)` / `onClose(key?)` | Lifecycle event streams (`DrawerState` / `DrawerCloseEvent`). |
| `onCloseSignal(key)` / `track(key, teardown)` | Auto-cancels streams/subscriptions when the active session closes. |
| `registerBeforeClose(key, guard, destroyRef?)` | Registers a persistent close guard for `key`. |
| `bind(drawer, keys, options?)` | Programmatically binds a `DrawerLike` to one or more keys. |
| `connectRouter(router, options?)` | Auto-closes all drawers on Angular Router `NavigationStart`. |
| `reset(keys?)` / `evict(key)` | Resets open state or evicts idle keys from the registry. |

---

## Interactive Demo

Try the live demo at [ngx-drawer-life-cycle-manager.vercel.app/workbench](https://ngx-drawer-life-cycle-manager.vercel.app/workbench).

An interactive Angular demo application lives in `projects/demo` and showcases all major library features live (shared multi-key drawer, typed `afterClosed()` results, async `beforeClose` dirty-form guard with backdrop/ESC recovery, `onCloseSignal()` & `track()` stream cancellation, `updateData()`, nested parent-child cascade closing, headless CSS drawer, `createCustomDrawerAdapter()`, standalone `DrawerLifecycleScope`, and `connectRouter()` navigation auto-close) alongside a real-time Lifecycle Inspector.

```bash
npm install
npm start          # or: npm run start:demo
# Open http://localhost:4200
```

Build the demo bundle for production:

```bash
npm run build:demo
```

### Deploying the Demo to Vercel

This repository includes a preconfigured `vercel.json` targeting the demo app (`npm run build:demo` -> `dist/demo`) with SPA fallback rewrites for Angular routes (`/workbench`, `/router-test`):

1. Import this repository in Vercel (keep the root directory as `.`).
2. Vercel automatically reads `vercel.json` (no manual build/output overrides needed).
3. If your Vercel project defaults to Node 22+, set **Node.js Version** to **20.x** in Project Settings (or via `engines.node`) for best compatibility with Angular 16.

---

## Building & Publishing

```bash
npm install
npm test
npm run build
cd dist/ngx-drawer-life-cycle-manager
npm publish
```

## License

MIT

import { DestroyRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { DrawerCloseEvent } from '../models/drawer.types';
import { provideNgxDrawerLifecycle } from '../providers/provide-drawer-lifecycle';
import { DrawerLifecycleManagerService } from './drawer-lifecycle.service';

describe('DrawerLifecycleManagerService', () => {
  let service: DrawerLifecycleManagerService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideNgxDrawerLifecycle()],
    });
    service = TestBed.inject(DrawerLifecycleManagerService);
  });

  afterEach(() => {
    service.ngOnDestroy();
  });

  it('opens a drawer with typed data and emits result on close', async () => {
    const results: Array<boolean | undefined> = [];
    const events: DrawerCloseEvent<boolean>[] = [];

    const ref = service.open<{ polNum: string }, boolean>('drawerEditPolicy', {
      polNum: 'POL-001',
    });

    ref.afterClosed().subscribe((res) => results.push(res));
    ref.afterClosedEvent().subscribe((ev) => events.push(ev));

    expect(service.isOpen('drawerEditPolicy')).toBe(true);
    expect(service.getData<{ polNum: string }>('drawerEditPolicy')).toEqual({
      polNum: 'POL-001',
    });
    expect(ref.data).toEqual({ polNum: 'POL-001' });

    const closed = await service.close('drawerEditPolicy', true);
    expect(closed).toBe(true);
    expect(service.isOpen('drawerEditPolicy')).toBe(false);
    expect(service.getData('drawerEditPolicy')).toBeUndefined();
    expect(ref.isOpen).toBe(false);
    expect(results).toEqual([true]);
    expect(events).toEqual([
      {
        key: 'drawerEditPolicy',
        result: true,
        reason: 'programmatic',
        sessionId: 1,
      },
    ]);
  });

  it('maintains LIFO open stack for closeActive() and closeAll()', async () => {
    const closedOrder: string[] = [];
    service.onClose().subscribe((ev) => closedOrder.push(ev.key));

    service.open('outerDrawer');
    service.open('innerDrawer');
    expect(service.getActiveKeys()).toEqual(['outerDrawer', 'innerDrawer']);

    await service.closeActive('done');
    expect(service.getActiveKeys()).toEqual(['outerDrawer']);
    expect(closedOrder).toEqual(['innerDrawer']);

    service.open('innerDrawer2');
    await service.closeAll();
    expect(service.getActiveKeys()).toEqual([]);
    expect(closedOrder).toEqual(['innerDrawer', 'innerDrawer2', 'outerDrawer']);
  });

  it('restarts session without emitting intermediate open:false when reopening same key', () => {
    const openStates: boolean[] = [];
    service.isOpen$('preview').subscribe((open) => openStates.push(open));

    const firstStream$ = new Subject<string>();
    const receivedFirst: string[] = [];

    const ref1 = service.open('preview', { id: 1 });
    firstStream$
      .pipe(takeUntil(service.onCloseSignal('preview')))
      .subscribe((v) => receivedFirst.push(v));

    firstStream$.next('before-reopen');

    const ref1Events: DrawerCloseEvent[] = [];
    ref1.afterClosedEvent().subscribe((e) => ref1Events.push(e));

    const ref2 = service.open('preview', { id: 2 });
    firstStream$.next('after-reopen');

    expect(ref1.isOpen).toBe(false);
    expect(ref2.isOpen).toBe(true);
    expect(ref2.sessionId).toBeGreaterThan(ref1.sessionId);
    expect(receivedFirst).toEqual(['before-reopen']);
    expect(ref1Events[0]?.reason).toBe('replaced');
    expect(service.getData('preview')).toEqual({ id: 2 });
    // Never emitted false between open(1) and open(2)
    expect(openStates).toEqual([false, true]);
  });

  it('supports update-data and ignore reopen policies', () => {
    const ref1 = service.open('detail', { id: 1 });
    const ref2 = service.open('detail', { id: 2 }, { reopenPolicy: 'update-data' });

    expect(ref2).toBe(ref1);
    expect(ref1.data).toEqual({ id: 2 });

    const ref3 = service.open('detail', { id: 3 }, { reopenPolicy: 'ignore' });
    expect(ref3).toBe(ref1);
    expect(ref1.data).toEqual({ id: 2 });
  });

  it('evaluates sync, Promise, and Observable beforeClose guards and respects force:true', async () => {
    let allowClose = false;
    const ref = service.open('editForm', { dirty: true }, {
      beforeClose: () => Promise.resolve(allowClose),
    });

    const unregisterKeyGuard = service.registerBeforeClose('editForm', () => of(true));

    const blocked = await service.close('editForm');
    expect(blocked).toBe(false);
    expect(service.isOpen('editForm')).toBe(true);
    expect(ref.isOpen).toBe(true);

    // Force close bypasses guards
    const forced = await service.close('editForm', undefined, { force: true });
    expect(forced).toBe(true);
    expect(service.isOpen('editForm')).toBe(false);

    // Reopen and allow guard
    allowClose = true;
    service.open('editForm');
    const allowed = await service.close('editForm');
    expect(allowed).toBe(true);
    unregisterKeyGuard();
  });

  it('deduplicates concurrent async guarded close calls', async () => {
    let resolveGuard!: (val: boolean) => void;
    const guardSpy = jest.fn(
      () => new Promise<boolean>((resolve) => (resolveGuard = resolve)),
    );

    service.open('guarded', undefined, { beforeClose: guardSpy });

    const p1 = service.close('guarded');
    const p2 = service.close('guarded');
    expect(guardSpy).toHaveBeenCalledTimes(1);

    resolveGuard(true);
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toBe(true);
    expect(r2).toBe(true);
  });

  it('cascades close from parentKey to open child drawers', async () => {
    const closeEvents: DrawerCloseEvent[] = [];
    service.onClose().subscribe((e) => closeEvents.push(e));

    service.open('groupDrawer');
    service.open('memberPreviewDrawer', { id: 42 }, { parentKey: 'groupDrawer' });

    await service.close('groupDrawer');

    expect(service.isOpen('groupDrawer')).toBe(false);
    expect(service.isOpen('memberPreviewDrawer')).toBe(false);
    expect(closeEvents.map((e) => [e.key, e.reason])).toEqual([
      ['groupDrawer', 'programmatic'],
      ['memberPreviewDrawer', 'parent-closed'],
    ]);
  });

  it('handles re-entrant close calls inside afterClosed without infinite loops', async () => {
    const ref = service.open('reentrant');
    const spy = jest.fn();

    ref.afterClosed().subscribe(() => {
      spy();
      void service.close('reentrant');
    });

    await service.close('reentrant');
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('closes all drawers on Router NavigationStart via connectRouter()', () => {
    const routerEvents$ = new Subject<unknown>();
    const disconnect = service.connectRouter({ events: routerEvents$ });

    const closedReasons: string[] = [];
    service.onClose().subscribe((e) => closedReasons.push(e.reason));

    service.open('drawerA');
    service.open('drawerB');

    // Non-navigation-start event does nothing
    routerEvents$.next({ type: 1, url: '/home' });
    expect(service.isOpen('drawerA')).toBe(true);

    // NavigationStart (type === 0) closes all drawers
    routerEvents$.next({ type: 0, id: 1, url: '/claims', navigationTrigger: 'imperative' });
    expect(service.isOpen('drawerA')).toBe(false);
    expect(service.isOpen('drawerB')).toBe(false);
    expect(closedReasons).toEqual(['route-change', 'route-change']);

    disconnect();
  });

  it('supports switchTo() respecting beforeClose guard on the outgoing drawer', async () => {
    let canLeave = false;
    service.open('drawerEdit', { id: 1 }, { beforeClose: () => canLeave });

    const blockedSwitch = await service.switchTo('drawerEdit', 'drawerPreview', { id: 2 });
    expect(blockedSwitch).toBeNull();
    expect(service.isOpen('drawerEdit')).toBe(true);
    expect(service.isOpen('drawerPreview')).toBe(false);

    canLeave = true;
    const nextRef = await service.switchTo('drawerEdit', 'drawerPreview', { id: 2 });
    expect(nextRef).not.toBeNull();
    expect(service.isOpen('drawerEdit')).toBe(false);
    expect(service.isOpen('drawerPreview')).toBe(true);
    expect(service.getData('drawerPreview')).toEqual({ id: 2 });
  });

  it('auto-unregisters persistent guard when DestroyRef triggers', async () => {
    let onDestroyCb: (() => void) | undefined;
    const fakeDestroyRef: DestroyRef = {
      onDestroy: (cb: () => void) => {
        onDestroyCb = cb;
        return () => {};
      },
    };

    service.registerBeforeClose('dirtyDrawer', () => false, fakeDestroyRef);
    service.open('dirtyDrawer');
    expect(await service.close('dirtyDrawer')).toBe(false);

    onDestroyCb?.();
    expect(await service.close('dirtyDrawer')).toBe(true);
  });

  it('tracks session subscriptions via track() and cleans up on close', async () => {
    const cleanup = jest.fn();
    service.open('tracked');
    service.track('tracked', cleanup);
    expect(cleanup).not.toHaveBeenCalled();

    await service.close('tracked');
    expect(cleanup).toHaveBeenCalledTimes(1);

    // Calling track on a closed drawer cleans up immediately
    const immediateCleanup = jest.fn();
    service.track('tracked', immediateCleanup);
    expect(immediateCleanup).toHaveBeenCalledTimes(1);
  });

  it('supports toggle(), ref.updateData(), ref.close(), reactive streams, and evict()', async () => {
    const activeKeys: Array<string | null> = [];
    const hasOpen: boolean[] = [];
    const payloads: Array<{ step: number } | undefined> = [];

    service.activeKey$.subscribe((k) => activeKeys.push(k));
    service.hasOpenDrawer$.subscribe((o) => hasOpen.push(o));
    service.data$<{ step: number }>('wizard').subscribe((d) => payloads.push(d));

    const ref = service.toggle<{ step: number }, string>('wizard', { step: 1 });
    expect('updateData' in ref).toBe(true);
    if ('updateData' in ref) {
      ref.updateData({ step: 2 });
      expect(ref.data).toEqual({ step: 2 });
      const closed = await ref.close('completed');
      expect(closed).toBe(true);
    }

    expect(activeKeys).toEqual([null, 'wizard', null]);
    expect(hasOpen).toEqual([false, true, false]);
    expect(payloads).toEqual([undefined, { step: 1 }, { step: 2 }, undefined]);

    // Toggling an open drawer closes it
    service.open('tempDrawer');
    await service.toggle('tempDrawer');
    expect(service.isOpen('tempDrawer')).toBe(false);

    // Evicting an idle unobserved drawer succeeds cleanly
    service.evict('tempDrawer');
    expect(service.isOpen('tempDrawer')).toBe(false);
  });
});

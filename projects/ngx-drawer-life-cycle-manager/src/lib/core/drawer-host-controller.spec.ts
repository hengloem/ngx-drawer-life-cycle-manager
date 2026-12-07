import { Subject } from 'rxjs';
import { createCustomDrawerAdapter } from '../adapters/drawer-adapters';
import { DrawerLike } from '../models/drawer.types';
import { DrawerLifecycleManagerService } from '../services/drawer-lifecycle.service';

class MockMatDrawer implements DrawerLike {
  opened = false;
  readonly closedStart = new Subject<void>();
  readonly openedStart = new Subject<void>();

  openCalls = 0;
  closeCalls = 0;

  open(): void {
    this.openCalls += 1;
    if (!this.opened) {
      this.opened = true;
      this.openedStart.next();
    }
  }

  close(): void {
    this.closeCalls += 1;
    if (this.opened) {
      this.opened = false;
      this.closedStart.next();
    }
  }

  simulateBackdropOrEscClose(): void {
    this.opened = false;
    this.closedStart.next();
  }
}

describe('DrawerHostController', () => {
  let service: DrawerLifecycleManagerService;
  let drawer: MockMatDrawer;

  beforeEach(() => {
    service = new DrawerLifecycleManagerService();
    drawer = new MockMatDrawer();
  });

  afterEach(() => {
    service.ngOnDestroy();
  });

  it('resets stale open state on bind by default so returning to a page never pops a stale drawer', () => {
    service.open('drawerEditPolicy', { polNum: 'STALE-1' });
    expect(service.isOpen('drawerEditPolicy')).toBe(true);

    const controller = service.bind(drawer, ['drawerEditPolicy', 'drawerPrePolicy']);
    expect(service.isOpen('drawerEditPolicy')).toBe(false);
    expect(drawer.opened).toBe(false);
    expect(controller.activeKey).toBeNull();

    controller.dispose();
  });

  it('enforces mutual exclusion across multiple keys sharing one physical drawer without flickering', () => {
    const controller = service.bind(drawer, ['drawerEditPolicy', 'drawerPrePolicy']);

    service.open('drawerEditPolicy', { polNum: 'P1' });
    expect(controller.activeKey).toBe('drawerEditPolicy');
    expect(controller.data).toEqual({ polNum: 'P1' });
    expect(drawer.opened).toBe(true);
    expect(drawer.closeCalls).toBe(0);

    // Switch to drawerPrePolicy on the SAME physical drawer
    service.open('drawerPrePolicy', { polNum: 'P2' });
    expect(controller.activeKey).toBe('drawerPrePolicy');
    expect(controller.data).toEqual({ polNum: 'P2' });
    expect(service.isOpen('drawerEditPolicy')).toBe(false);
    expect(service.isOpen('drawerPrePolicy')).toBe(true);
    // Physical drawer stayed open without closing/flickering!
    expect(drawer.opened).toBe(true);
    expect(drawer.closeCalls).toBe(0);

    // Re-opening drawerEditPolicy works cleanly (never stuck at true!)
    service.open('drawerEditPolicy', { polNum: 'P3' });
    expect(controller.activeKey).toBe('drawerEditPolicy');
    expect(controller.data).toEqual({ polNum: 'P3' });
    expect(service.isOpen('drawerPrePolicy')).toBe(false);

    controller.dispose();
  });

  it('syncs backdrop/ESC close and restores drawer if beforeClose guard rejects', async () => {
    const controller = service.bind(drawer, 'drawerEditPolicy');

    let allowClose = false;
    service.open('drawerEditPolicy', { dirty: true }, {
      beforeClose: () => Promise.resolve(allowClose),
    });
    expect(drawer.opened).toBe(true);

    // User clicks backdrop while form is dirty -> guard blocks -> drawer reopens
    drawer.simulateBackdropOrEscClose();
    await Promise.resolve();
    await Promise.resolve();

    expect(service.isOpen('drawerEditPolicy')).toBe(true);
    expect(controller.activeKey).toBe('drawerEditPolicy');
    expect(drawer.opened).toBe(true);

    // Now allow close -> backdrop click closes cleanly
    allowClose = true;
    drawer.simulateBackdropOrEscClose();
    await Promise.resolve();
    await Promise.resolve();

    expect(service.isOpen('drawerEditPolicy')).toBe(false);
    expect(controller.activeKey).toBeNull();
    expect(drawer.opened).toBe(false);

    controller.dispose();
  });

  it('forces close on host dispose even when a beforeClose guard is registered', () => {
    const controller = service.bind(drawer, 'drawerEditPolicy');
    service.open('drawerEditPolicy', undefined, { beforeClose: () => false });
    expect(drawer.opened).toBe(true);

    controller.dispose();
    expect(controller.isDisposed).toBe(true);
    expect(service.isOpen('drawerEditPolicy')).toBe(false);
    expect(drawer.opened).toBe(false);
  });

  it('supports custom drawer adapters using openedChange', async () => {
    let customOpen = false;
    const openedChange$ = new Subject<boolean>();

    const adapter = createCustomDrawerAdapter({
      getOpened: () => customOpen,
      open: () => {
        customOpen = true;
      },
      close: () => {
        customOpen = false;
      },
      openedChange: openedChange$,
    });

    const controller = service.bind(adapter, 'customSheet');
    service.open('customSheet', { title: 'Hello' });
    expect(customOpen).toBe(true);

    // Simulate external close via openedChange(false)
    customOpen = false;
    openedChange$.next(false);
    await Promise.resolve();

    expect(service.isOpen('customSheet')).toBe(false);
    expect(controller.activeKey).toBeNull();

    controller.dispose();
  });

  it('cascades close to nested drawer host bound with parentKey', async () => {
    const outerDrawer = new MockMatDrawer();
    const innerDrawer = new MockMatDrawer();

    const outerController = service.bind(outerDrawer, 'groupDrawer');
    const innerController = service.bind(innerDrawer, 'previewDrawer', {
      parentKey: 'groupDrawer',
    });

    service.open('groupDrawer');
    service.open('previewDrawer');
    expect(outerDrawer.opened).toBe(true);
    expect(innerDrawer.opened).toBe(true);

    await service.close('groupDrawer');
    expect(outerDrawer.opened).toBe(false);
    expect(innerDrawer.opened).toBe(false);
    expect(service.isOpen('previewDrawer')).toBe(false);

    innerController.dispose();
    outerController.dispose();
  });
});

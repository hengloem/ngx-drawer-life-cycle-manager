import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { DrawerLifecycleScope } from './drawer-lifecycle-scope';

describe('DrawerLifecycleScope', () => {
  it('supports repeated open/close cycles without permanently dying', () => {
    const scope = new DrawerLifecycleScope();
    const source$ = new Subject<number>();
    const receivedSession1: number[] = [];
    const receivedSession2: number[] = [];

    // First open
    const id1 = scope.activate();
    expect(id1).toBe(1);
    expect(scope.isActive).toBe(true);

    source$.pipe(takeUntil(scope.onClose())).subscribe((v) => receivedSession1.push(v));
    source$.next(10);
    scope.deactivate();

    expect(scope.isActive).toBe(false);
    source$.next(20);
    expect(receivedSession1).toEqual([10]);

    // Second open (reopen)
    const id2 = scope.activate();
    expect(id2).toBe(2);
    expect(scope.isActive).toBe(true);

    source$.pipe(takeUntil(scope.onClose())).subscribe((v) => receivedSession2.push(v));
    source$.next(30);
    scope.deactivate();
    source$.next(40);

    expect(receivedSession2).toEqual([30]);
    scope.dispose();
  });

  it('cleans session subscriptions on deactivate while preserving host subscriptions until dispose', () => {
    const scope = new DrawerLifecycleScope();
    const sessionTeardown = jest.fn();
    const hostTeardown = jest.fn();
    const destroySpy = jest.fn();

    scope.onDestroy().subscribe(destroySpy);
    scope.trackHost(hostTeardown);

    scope.activate();
    scope.track(sessionTeardown);

    scope.deactivate();
    expect(sessionTeardown).toHaveBeenCalledTimes(1);
    expect(hostTeardown).not.toHaveBeenCalled();
    expect(destroySpy).not.toHaveBeenCalled();

    // Host still alive for next cycle
    scope.activate();
    expect(scope.isActive).toBe(true);

    scope.dispose();
    expect(scope.isDisposed).toBe(true);
    expect(scope.isActive).toBe(false);
    expect(hostTeardown).toHaveBeenCalledTimes(1);
    expect(destroySpy).toHaveBeenCalledTimes(1);
  });

  it('immediately runs teardown when track() is called while inactive or disposed', () => {
    const scope = new DrawerLifecycleScope();
    const inactiveTeardown = jest.fn();
    scope.track(inactiveTeardown);
    expect(inactiveTeardown).toHaveBeenCalledTimes(1);

    scope.dispose();
    const disposedHostTeardown = jest.fn();
    scope.trackHost(disposedHostTeardown);
    expect(disposedHostTeardown).toHaveBeenCalledTimes(1);
  });

  it('throws when activating a disposed scope and is idempotent on repeated deactivate/dispose', () => {
    const scope = new DrawerLifecycleScope();
    scope.deactivate();
    scope.dispose();
    scope.dispose();

    expect(() => scope.activate()).toThrow('Cannot activate a disposed DrawerLifecycleScope.');
  });
});

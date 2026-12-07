import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Input,
  OnDestroy,
  ViewChild,
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { DrawerCloseEvent, DrawerLike, DrawerState } from '../models/drawer.types';
import { NgxDrawerLifecycleModule } from '../ngx-drawer-lifecycle.module';
import { DrawerLifecycleManagerService } from '../services/drawer-lifecycle.service';
import { NgxDrawerHostDirective } from './drawer-host.directive';

@Component({
  selector: 'test-child-drawer-content',
  standalone: true,
  template: `<div class="child-content">Policy: {{ polNum }}</div>`,
})
class TestChildDrawerContentComponent implements OnDestroy {
  @Input() polNum = '';

  constructor(private readonly drawerManager: DrawerLifecycleManagerService) {}

  ngOnDestroy(): void {
    // Mirrors legacy child components that call close() inside ngOnDestroy
    void this.drawerManager.close('drawerPrePolicy');
  }
}

@Component({
  selector: 'test-host-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, NgxDrawerHostDirective, TestChildDrawerContentComponent],
  template: `
    <div
      class="fake-mat-drawer"
      [ngxDrawerHost]="['drawerEditPolicy', 'drawerPrePolicy']"
      [ngxDrawerTarget]="mockDrawer"
      #drawerHost="ngxDrawerHost"
      (drawerOpened)="openedEvents.push($event)"
      (drawerClosed)="closedEvents.push($event)"
      (activeKeyChange)="activeKeyHistory.push($event)"
    >
      <ng-container [ngSwitch]="drawerHost.activeKey">
        <div *ngSwitchCase="'drawerEditPolicy'" class="edit-view">
          Edit: {{ drawerHost.data?.polNum }}
        </div>
        <test-child-drawer-content
          *ngSwitchCase="'drawerPrePolicy'"
          [polNum]="drawerHost.data?.polNum"
        ></test-child-drawer-content>
      </ng-container>
    </div>
  `,
})
class TestHostPageComponent {
  @ViewChild('drawerHost', { static: true }) drawerHost!: NgxDrawerHostDirective;

  readonly closedStart$ = new Subject<void>();
  readonly openedEvents: DrawerState<unknown>[] = [];
  readonly closedEvents: DrawerCloseEvent<unknown>[] = [];
  readonly activeKeyHistory: Array<string | null> = [];

  mockDrawer: DrawerLike & { opened: boolean } = {
    opened: false,
    closedStart: this.closedStart$,
    open: () => {
      this.mockDrawer.opened = true;
    },
    close: () => {
      if (this.mockDrawer.opened) {
        this.mockDrawer.opened = false;
        this.closedStart$.next();
      }
    },
  };
}

@Component({
  selector: 'test-headless-host',
  template: `
    <section
      class="css-drawer"
      [ngxDrawerHost]="'settingsDrawer'"
      #host="ngxDrawerHost"
    >
      <span *ngIf="host.isOpen" class="settings-body">{{ host.data?.section }}</span>
    </section>
  `,
})
class TestHeadlessModuleComponent {
  @ViewChild('host', { static: true }) host!: NgxDrawerHostDirective;
}

describe('NgxDrawerHostDirective', () => {
  let drawerManager: DrawerLifecycleManagerService;

  describe('standalone + OnPush with multi-key drawer', () => {
    let fixture: ComponentFixture<TestHostPageComponent>;
    let component: TestHostPageComponent;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [TestHostPageComponent],
      }).compileComponents();

      drawerManager = TestBed.inject(DrawerLifecycleManagerService);
      fixture = TestBed.createComponent(TestHostPageComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
    });

    it('renders matching ngSwitch view, updates host attributes, and cleans up on destroy', async () => {
      const hostEl: HTMLElement = fixture.nativeElement.querySelector('.fake-mat-drawer');
      expect(hostEl.getAttribute('data-drawer-open')).toBe('false');
      expect(hostEl.classList.contains('ngx-drawer-open')).toBe(false);

      // Open preview drawer
      drawerManager.open('drawerPrePolicy', { polNum: 'ICL-100' });
      fixture.detectChanges();

      expect(component.mockDrawer.opened).toBe(true);
      expect(hostEl.getAttribute('data-drawer-open')).toBe('true');
      expect(hostEl.getAttribute('data-active-drawer')).toBe('drawerPrePolicy');
      expect(hostEl.classList.contains('ngx-drawer-open')).toBe(true);
      expect(fixture.nativeElement.querySelector('.child-content')?.textContent).toContain(
        'Policy: ICL-100',
      );

      // Switch directly to edit drawer (child ngOnDestroy calls close('drawerPrePolicy') safely!)
      drawerManager.open('drawerEditPolicy', { polNum: 'ICL-200' });
      fixture.detectChanges();

      expect(component.drawerHost.activeKey).toBe('drawerEditPolicy');
      expect(fixture.nativeElement.querySelector('.edit-view')?.textContent).toContain(
        'Edit: ICL-200',
      );
      expect(component.mockDrawer.opened).toBe(true);

      // Close via directive helper
      await component.drawerHost.close({ saved: true });
      fixture.detectChanges();

      expect(component.drawerHost.isOpen).toBe(false);
      expect(component.mockDrawer.opened).toBe(false);
      expect(component.openedEvents.length).toBe(2);
      expect(component.closedEvents.length).toBe(2);
      expect(component.activeKeyHistory).toEqual([
        'drawerPrePolicy',
        'drawerEditPolicy',
        null,
      ]);

      // Open again and destroy component (simulating route navigation away)
      drawerManager.open('drawerEditPolicy', { polNum: 'ICL-300' });
      fixture.detectChanges();
      fixture.destroy();

      expect(drawerManager.isOpen('drawerEditPolicy')).toBe(false);
      expect(component.mockDrawer.opened).toBe(false);
    });
  });

  describe('NgxDrawerLifecycleModule.forRoot() + headless CSS drawer', () => {
    beforeEach(async () => {
      await TestBed.configureTestingModule({
        declarations: [TestHeadlessModuleComponent],
        imports: [CommonModule, NgxDrawerLifecycleModule.forRoot({ debug: false })],
      }).compileComponents();

      drawerManager = TestBed.inject(DrawerLifecycleManagerService);
    });

    it('drives a headless CSS drawer without ngxDrawerTarget', async () => {
      const fixture = TestBed.createComponent(TestHeadlessModuleComponent);
      fixture.detectChanges();

      drawerManager.open('settingsDrawer', { section: 'Notifications' });
      fixture.detectChanges();

      const body = fixture.nativeElement.querySelector('.settings-body');
      expect(body?.textContent).toContain('Notifications');
      expect(fixture.componentInstance.host.isKeyOpen('settingsDrawer')).toBe(true);

      await drawerManager.close('settingsDrawer');
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.settings-body')).toBeNull();
      fixture.destroy();
    });
  });
});

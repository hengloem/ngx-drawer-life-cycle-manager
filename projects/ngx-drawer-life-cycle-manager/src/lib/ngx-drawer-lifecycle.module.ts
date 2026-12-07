import { ModuleWithProviders, NgModule } from '@angular/core';
import { NgxDrawerHostDirective } from './directives/drawer-host.directive';
import { NgxDrawerLifecycleConfig } from './models/drawer.types';
import { NGX_DRAWER_LIFECYCLE_CONFIG } from './tokens/drawer.tokens';

/**
 * Convenience NgModule for NgModule-based Angular applications.
 * Standalone applications can directly import `NgxDrawerHostDirective` and
 * call `provideNgxDrawerLifecycle()`.
 */
@NgModule({
  imports: [NgxDrawerHostDirective],
  exports: [NgxDrawerHostDirective],
})
export class NgxDrawerLifecycleModule {
  static forRoot(
    config: NgxDrawerLifecycleConfig = {},
  ): ModuleWithProviders<NgxDrawerLifecycleModule> {
    return {
      ngModule: NgxDrawerLifecycleModule,
      providers: [
        {
          provide: NGX_DRAWER_LIFECYCLE_CONFIG,
          useValue: config,
        },
      ],
    };
  }
}

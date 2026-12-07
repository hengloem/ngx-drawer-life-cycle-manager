import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { NgxDrawerLifecycleConfig } from '../models/drawer.types';
import { NGX_DRAWER_LIFECYCLE_CONFIG } from '../tokens/drawer.tokens';

/**
 * Configures `ngx-drawer-life-cycle-manager` for standalone Angular applications
 * (`bootstrapApplication`).
 *
 * @example
 * ```ts
 * bootstrapApplication(AppComponent, {
 *   providers: [
 *     provideNgxDrawerLifecycle({ defaultReopenPolicy: 'restart-session' }),
 *   ],
 * });
 * ```
 */
export function provideNgxDrawerLifecycle(
  config: NgxDrawerLifecycleConfig = {},
): EnvironmentProviders {
  return makeEnvironmentProviders([
    {
      provide: NGX_DRAWER_LIFECYCLE_CONFIG,
      useValue: config,
    },
  ]);
}

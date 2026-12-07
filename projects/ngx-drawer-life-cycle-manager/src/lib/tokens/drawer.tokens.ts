import { InjectionToken } from '@angular/core';
import { NgxDrawerLifecycleConfig } from '../models/drawer.types';

/**
 * Injection token for configuring `DrawerLifecycleManagerService`.
 */
export const NGX_DRAWER_LIFECYCLE_CONFIG =
  new InjectionToken<NgxDrawerLifecycleConfig>('NGX_DRAWER_LIFECYCLE_CONFIG');

import { Routes } from '@angular/router';
import { RouterDemoPageComponent } from './pages/router-demo-page.component';
import { WorkbenchPageComponent } from './pages/workbench-page.component';

export const DEMO_ROUTES: Routes = [
  { path: '', redirectTo: 'workbench', pathMatch: 'full' },
  { path: 'workbench', component: WorkbenchPageComponent },
  { path: 'router-test', component: RouterDemoPageComponent },
  { path: '**', redirectTo: 'workbench' },
];

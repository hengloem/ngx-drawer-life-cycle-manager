import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { provideNgxDrawerLifecycle } from 'ngx-drawer-life-cycle-manager';
import { AppComponent } from './app/app.component';
import { DEMO_ROUTES } from './app/app.routes';

bootstrapApplication(AppComponent, {
  providers: [
    provideRouter(DEMO_ROUTES),
    provideNgxDrawerLifecycle({
      defaultReopenPolicy: 'restart-session',
      debug: true,
    }),
  ],
}).catch((err: unknown) => console.error(err));

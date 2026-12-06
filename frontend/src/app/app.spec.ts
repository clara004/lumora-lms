import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { App } from './app';
import { AuthFlowService } from './core/services/auth-flow.service';
import { WelcomeComponent } from './features/auth/pages/welcome/welcome.component';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App, WelcomeComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthFlowService,
          useValue: {
            resolveCurrentAccountState: vi.fn().mockResolvedValue({ kind: 'unauthenticated' }),
          },
        },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the Lumora welcome page heading', async () => {
    const fixture = TestBed.createComponent(WelcomeComponent);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Learn with clarity.');
  });
});

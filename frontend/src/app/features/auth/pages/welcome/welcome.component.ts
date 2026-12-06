import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthFlowService } from '../../../../core/services/auth-flow.service';
import { AuthShellComponent } from '../../../../shared/components/auth-shell/auth-shell.component';

@Component({
  selector: 'app-welcome',
  standalone: true,
  imports: [RouterLink, AuthShellComponent],
  templateUrl: './welcome.component.html',
  styleUrl: './welcome.component.scss',
})
export class WelcomeComponent implements OnInit {
  private readonly authFlow = inject(AuthFlowService);

  readonly continueRoute = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    const resolution = await this.authFlow.resolveCurrentAccountState();
    switch (resolution.kind) {
      case 'unauthenticated':
        this.continueRoute.set(null);
        break;
      case 'unverified':
        this.continueRoute.set('/verify-email');
        break;
      case 'missing-profile':
      case 'profile-error':
        this.continueRoute.set('/account-recovery');
        break;
      case 'profile-ready':
        this.continueRoute.set(resolution.targetRoute);
        break;
    }
  }
}

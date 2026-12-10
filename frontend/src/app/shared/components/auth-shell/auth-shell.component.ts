import { Component, input } from '@angular/core';

import { BrandLogoComponent } from '../brand-logo/brand-logo.component';

@Component({
  selector: 'app-auth-shell',
  standalone: true,
  imports: [BrandLogoComponent],
  templateUrl: './auth-shell.component.html',
  styleUrl: './auth-shell.component.scss',
})
export class AuthShellComponent {
  readonly maxWidth = input<'narrow' | 'wide'>('narrow');
  readonly variant = input<'default' | 'login' | 'registration'>('default');
}

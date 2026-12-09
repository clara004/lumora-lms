import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-brand-logo',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './brand-logo.component.html',
  styleUrl: './brand-logo.component.scss',
})
export class BrandLogoComponent {
  readonly linkTo = input<string | null>('/');
  readonly compact = input<boolean>(false);
  readonly ariaLabel = input<string>('Lumora home');
  readonly markOnly = input<boolean>(false);
  readonly plain = input<boolean>(false);
}

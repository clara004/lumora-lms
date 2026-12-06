import { Component, input } from '@angular/core';

@Component({
  selector: 'app-surface-card',
  standalone: true,
  templateUrl: './surface-card.component.html',
  styleUrl: './surface-card.component.scss',
})
export class SurfaceCardComponent {
  readonly title = input<string | null>(null);
  readonly subtitle = input<string | null>(null);
  readonly compact = input<boolean>(false);
}

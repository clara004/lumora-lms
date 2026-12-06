import { Component, input } from '@angular/core';

@Component({
  selector: 'app-empty-state',
  standalone: true,
  templateUrl: './empty-state.component.html',
  styleUrl: './empty-state.component.scss',
})
export class EmptyStateComponent {
  readonly badge = input<string | null>(null);
  readonly title = input.required<string>();
  readonly description = input.required<string>();
}

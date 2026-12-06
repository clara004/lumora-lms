import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header.component';
import { SurfaceCardComponent } from '../../../../shared/components/surface-card/surface-card.component';

@Component({
  selector: 'app-section-placeholder',
  standalone: true,
  imports: [PageHeaderComponent, SurfaceCardComponent, EmptyStateComponent],
  templateUrl: './section-placeholder.component.html',
  styleUrl: './section-placeholder.component.scss',
})
export class SectionPlaceholderComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly eyebrow = signal('Workspace');
  readonly pageTitle = signal('Section');
  readonly description = signal('This section will be implemented in a later phase.');

  ngOnInit(): void {
    this.route.data
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((data) => {
        if (typeof data['eyebrow'] === 'string') {
          this.eyebrow.set(data['eyebrow']);
        }
        if (typeof data['pageTitle'] === 'string') {
          this.pageTitle.set(data['pageTitle']);
        }
        if (typeof data['description'] === 'string') {
          this.description.set(data['description']);
        }
      });
  }
}

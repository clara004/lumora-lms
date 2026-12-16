import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { DeadlineHighlightDirective } from './deadline-highlight.directive';

@Component({
  standalone: true,
  imports: [DeadlineHighlightDirective],
  template: `<span [appDeadlineHighlight]="dueDate()" [submitted]="submitted()">Due</span>`,
})
class TestHostComponent {
  readonly dueDate = signal<Date | null>(null);
  readonly submitted = signal(false);
}

describe('DeadlineHighlightDirective', () => {
  it('marks overdue and upcoming deadlines when unsubmitted', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    const host = fixture.componentInstance;

    host.dueDate.set(new Date(Date.now() - 3600_000));
    fixture.detectChanges();
    const el = fixture.nativeElement.querySelector('span') as HTMLElement;
    expect(el.classList.contains('deadline--overdue')).toBe(true);
    expect(el.dataset['deadlineState']).toBe('overdue');

    host.dueDate.set(new Date(Date.now() + 12 * 3600_000));
    fixture.detectChanges();
    expect(el.classList.contains('deadline--soon')).toBe(true);
    expect(el.dataset['deadlineState']).toBe('soon');

    host.submitted.set(true);
    fixture.detectChanges();
    expect(el.classList.contains('deadline--soon')).toBe(false);
    expect(el.dataset['deadlineState']).toBe('normal');
  });
});

import { Directive, HostBinding, input } from '@angular/core';

export type DeadlineDateLike = Date | { toDate(): Date } | string | null | undefined;

/**
 * Highlights upcoming (<48h) and overdue deadlines when an activity is not yet submitted.
 */
@Directive({
  selector: '[appDeadlineHighlight]',
  standalone: true,
})
export class DeadlineHighlightDirective {
  readonly dueDate = input<DeadlineDateLike>(null, { alias: 'appDeadlineHighlight' });
  readonly submitted = input<boolean>(false);

  private resolveDate(): Date | null {
    const raw = this.dueDate();
    if (!raw) {
      return null;
    }
    if (raw instanceof Date) {
      return Number.isNaN(raw.getTime()) ? null : raw;
    }
    if (typeof raw === 'string') {
      const parsed = new Date(raw);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    }
    if (typeof raw === 'object' && typeof raw.toDate === 'function') {
      const converted = raw.toDate();
      return Number.isNaN(converted.getTime()) ? null : converted;
    }
    return null;
  }

  private get state(): 'overdue' | 'soon' | 'normal' {
    if (this.submitted()) {
      return 'normal';
    }
    const date = this.resolveDate();
    if (!date) {
      return 'normal';
    }
    const diffMs = date.getTime() - Date.now();
    if (diffMs < 0) {
      return 'overdue';
    }
    if (diffMs <= 48 * 60 * 60 * 1000) {
      return 'soon';
    }
    return 'normal';
  }

  @HostBinding('class.deadline--overdue')
  get isOverdue(): boolean {
    return this.state === 'overdue';
  }

  @HostBinding('class.deadline--soon')
  get isSoon(): boolean {
    return this.state === 'soon';
  }

  @HostBinding('attr.data-deadline-state')
  get dataState(): string {
    return this.state;
  }
}

import { Pipe, PipeTransform } from '@angular/core';

const STATUS_LABELS: Record<string, string> = {
  in_progress: 'In Progress',
  short_answer: 'Short Answer',
  mcq: 'Multiple Choice',
  published: 'Published',
  draft: 'Draft',
  closed: 'Closed',
  archived: 'Archived',
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  suspended: 'Suspended',
  cancelled: 'Cancelled',
  active: 'Active',
  submitted: 'Submitted',
  late: 'Late',
  missing: 'Missing',
  graded: 'Graded',
  ungraded: 'Ungraded',
};

/**
 * Converts backend enum/snake_case status codes into readable title-cased labels.
 */
@Pipe({
  name: 'statusLabel',
  standalone: true,
})
export class StatusLabelPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    if (!value) {
      return '—';
    }
    const normalized = value.trim().toLowerCase();
    if (STATUS_LABELS[normalized]) {
      return STATUS_LABELS[normalized];
    }
    return normalized
      .split(/[_-]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }
}

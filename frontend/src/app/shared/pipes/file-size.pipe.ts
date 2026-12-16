import { Pipe, PipeTransform } from '@angular/core';

/**
 * Formats a byte count into a human-readable file size string (B, KB, MB, GB).
 */
@Pipe({
  name: 'fileSize',
  standalone: true,
})
export class FileSizePipe implements PipeTransform {
  transform(bytes: number | null | undefined): string {
    if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) {
      return '—';
    }
    if (bytes < 1024) {
      return `${Math.round(bytes)} B`;
    }
    const units = ['KB', 'MB', 'GB'] as const;
    let value = bytes / 1024;
    let unitIndex = 0;
    while (value >= 1024 && unitIndex < units.length - 1) {
      value /= 1024;
      unitIndex += 1;
    }
    const formatted = value >= 10 ? value.toFixed(1) : value.toFixed(2);
    return `${Number(formatted)} ${units[unitIndex]}`;
  }
}

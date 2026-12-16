import { FileSizePipe } from './file-size.pipe';

describe('FileSizePipe', () => {
  const pipe = new FileSizePipe();

  it('formats bytes, kilobytes, and megabytes cleanly', () => {
    expect(pipe.transform(512)).toBe('512 B');
    expect(pipe.transform(2048)).toBe('2 KB');
    expect(pipe.transform(1572864)).toBe('1.5 MB');
  });

  it('returns fallback for invalid or missing sizes', () => {
    expect(pipe.transform(null)).toBe('—');
    expect(pipe.transform(undefined)).toBe('—');
    expect(pipe.transform(-5)).toBe('—');
  });
});

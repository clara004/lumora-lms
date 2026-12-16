import { StatusLabelPipe } from './status-label.pipe';

describe('StatusLabelPipe', () => {
  const pipe = new StatusLabelPipe();

  it('maps known status codes and formats unknown snake_case values', () => {
    expect(pipe.transform('in_progress')).toBe('In Progress');
    expect(pipe.transform('published')).toBe('Published');
    expect(pipe.transform('pending_review')).toBe('Pending Review');
  });

  it('handles nullish or empty values gracefully', () => {
    expect(pipe.transform(null)).toBe('—');
    expect(pipe.transform('')).toBe('—');
  });
});

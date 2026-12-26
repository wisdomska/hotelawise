import { describe, expect, it } from 'vitest';
import { clockLabel, stayTimesLine, timeOptions } from '@/lib/check-in';

describe('check-in times (D-71)', () => {
  it('labels clock times', () => {
    expect(clockLabel('14:00')).toBe('2pm');
    expect(clockLabel('12:00')).toBe('12 noon');
    expect(clockLabel('00:00')).toBe('midnight');
    expect(clockLabel('09:30')).toBe('9:30am');
  });
  it('words the stay line for any-time check-in', () => {
    expect(stayTimesLine('14:00', '12:00')).toBe('Check-in from 2pm, check-out by 12 noon.');
    expect(stayTimesLine('anytime', '12:00')).toBe('Check in any time, check-out by 12 noon.');
  });
  it('offers any time first, then half hours', () => {
    const o = timeOptions({ anytime: true });
    expect(o[0]!.value).toBe('anytime');
    expect(o).toHaveLength(49);
    expect(timeOptions({ current: '14:15' }).at(-1)!.value).toBe('14:15');
  });
});

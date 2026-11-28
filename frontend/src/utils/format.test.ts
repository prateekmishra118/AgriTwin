import { describe, it, expect } from 'vitest';
import { fmt, fmtLiters, humanize, secondsAgo, signed } from './format';

describe('format helpers', () => {
  it('formats numbers with fixed decimals and dashes for missing values', () => {
    expect(fmt(12.345)).toBe('12.3');
    expect(fmt(12.345, 2)).toBe('12.35');
    expect(fmt(null)).toBe('—');
    expect(fmt(undefined)).toBe('—');
    expect(fmt(Number.NaN)).toBe('—');
  });

  it('humanizes enum names', () => {
    expect(humanize('LOW_SOIL_MOISTURE')).toBe('Low soil moisture');
  });

  it('formats litres and switches to kilolitres for large volumes', () => {
    expect(fmtLiters(180)).toBe('180 L');
    expect(fmtLiters(25000)).toBe('25.0 kL');
    expect(fmtLiters(null)).toBe('—');
  });

  it('adds an explicit sign to changes', () => {
    expect(signed(3.456)).toBe('+3.5');
    expect(signed(-2)).toBe('-2');
    expect(signed(0)).toBe('0');
  });

  it('computes seconds since the last synchronization', () => {
    expect(secondsAgo(1000, 6000)).toBe(5);
    expect(secondsAgo(null, 6000)).toBeNull();
    expect(secondsAgo(9000, 6000)).toBe(0);
  });
});

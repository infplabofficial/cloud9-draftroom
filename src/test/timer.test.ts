import { describe, expect, it } from 'vitest';
import {
  addTime,
  createTimer,
  displayRemaining,
  formatClock,
  pause,
  progress,
  restart,
  resume,
  tick,
  tone,
} from '../domain/timer';

const T0 = 1_000_000;

describe('draft clock', () => {
  it('counts down from the configured duration', () => {
    const timer = createTimer('g1:s0', 30_000, T0);
    expect(timer.remainingMs).toBe(30_000);
    expect(timer.running).toBe(true);

    const after = tick(timer, T0 + 12_000);
    expect(after.remainingMs).toBe(18_000);
    expect(progress(after)).toBeCloseTo(0.6, 5);
    expect(displayRemaining(timer, T0 + 12_000)).toBe(18_000);
  });

  it('stops at zero and reports expiry', () => {
    const timer = createTimer('g1:s0', 30_000, T0);
    const after = tick(timer, T0 + 31_000);
    expect(after.remainingMs).toBe(0);
    expect(after.running).toBe(false);
    expect(tone(after)).toBe('expired');
    expect(formatClock(after.remainingMs)).toBe('00');
  });

  it('freezes the remaining time while paused', () => {
    const timer = createTimer('g1:s0', 30_000, T0);
    const paused = pause(timer, T0 + 5_000);
    expect(paused.remainingMs).toBe(25_000);
    expect(paused.running).toBe(false);
    expect(tick(paused, T0 + 25_000).remainingMs).toBe(25_000);

    const resumed = resume(paused, T0 + 25_000);
    expect(resumed.running).toBe(true);
    expect(tick(resumed, T0 + 30_000).remainingMs).toBe(20_000);
  });

  it('does not resume a clock that already expired', () => {
    const expired = tick(createTimer('g1:s0', 10_000, T0), T0 + 10_000);
    expect(resume(expired, T0 + 11_000).running).toBe(false);
  });

  it('can add time and restart', () => {
    const timer = createTimer('g1:s0', 30_000, T0);
    expect(addTime(timer, 15_000, T0 + 1_000).remainingMs).toBe(44_000);
    expect(addTime(timer, -10_000, T0 + 1_000).remainingMs).toBe(19_000);
    const restarted = restart(tick(timer, T0 + 20_000), T0 + 20_000);
    expect(restarted.remainingMs).toBe(30_000);
    expect(restarted.running).toBe(true);
  });

  it('changes tone as the clock runs out', () => {
    const timer = createTimer('g1:s0', 30_000, T0);
    expect(tone(timer)).toBe('calm');
    expect(tone(tick(timer, T0 + 16_000))).toBe('warn');
    expect(tone(tick(timer, T0 + 25_000))).toBe('critical');
  });

  it('formats minutes and seconds', () => {
    expect(formatClock(30_000)).toBe('30');
    expect(formatClock(59_400)).toBe('1:00');
    expect(formatClock(90_000)).toBe('1:30');
    expect(formatClock(-5)).toBe('00');
  });
});

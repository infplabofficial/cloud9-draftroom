/**
 * Draft clock. Pure state machine so the UI only has to decide *when* to tick
 * (requestAnimationFrame) and what colour to paint.
 */

export type TimerTone = 'calm' | 'warn' | 'critical' | 'expired';

export interface TimerState {
  /** Step identity, e.g. "g3:s7". Changing it starts a new clock. */
  key: string;
  durationMs: number;
  remainingMs: number;
  running: boolean;
  /** Epoch ms of the last time `remainingMs` was made true. */
  updatedAt: number;
}

export function createTimer(key: string, durationMs: number, now: number): TimerState {
  return { key, durationMs, remainingMs: durationMs, running: true, updatedAt: now };
}

export function tick(timer: TimerState, now: number): TimerState {
  if (!timer.running) return timer;
  const elapsed = Math.max(0, now - timer.updatedAt);
  if (elapsed === 0) return timer;
  const remaining = Math.max(0, timer.remainingMs - elapsed);
  return { ...timer, remainingMs: remaining, running: remaining > 0, updatedAt: now };
}

export function pause(timer: TimerState, now: number): TimerState {
  const settled = tick(timer, now);
  return { ...settled, running: false, updatedAt: now };
}

export function resume(timer: TimerState, now: number): TimerState {
  if (timer.remainingMs <= 0) return { ...timer, running: false };
  return { ...timer, running: true, updatedAt: now };
}

export function restart(timer: TimerState, now: number): TimerState {
  return { ...timer, remainingMs: timer.durationMs, running: true, updatedAt: now };
}

export function addTime(timer: TimerState, deltaMs: number, now: number): TimerState {
  const settled = tick(timer, now);
  const remaining = Math.max(0, Math.min(timer.durationMs * 3, settled.remainingMs + deltaMs));
  return { ...settled, remainingMs: remaining, running: true, updatedAt: now };
}

export function progress(timer: TimerState): number {
  if (timer.durationMs <= 0) return 0;
  return Math.max(0, Math.min(1, timer.remainingMs / timer.durationMs));
}

export function tone(timer: TimerState): TimerTone {
  if (timer.remainingMs <= 0) return 'expired';
  const ratio = timer.remainingMs / timer.durationMs;
  if (ratio <= 0.2) return 'critical';
  if (ratio <= 0.5) return 'warn';
  return 'calm';
}

export function formatClock(ms: number): string {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes > 0 ? `${minutes}:${String(seconds).padStart(2, '0')}` : String(seconds).padStart(2, '0');
}

/** The clock value the UI shows, settled to "now". */
export function displayRemaining(timer: TimerState, now: number): number {
  return tick(timer, now).remainingMs;
}

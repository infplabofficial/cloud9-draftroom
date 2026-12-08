import { useCallback, useEffect, useMemo, useState } from 'react';
import { addTime, createTimer, pause, resume, tick, tone } from '../domain/timer';

/**
 * The draft clock as a hook: resets when the step key changes, pauses/resumes
 * on demand and reports a colour tone for the ring.
 */
export function useDraftTimer(stepKey: string | null, durationMs: number) {
  const key = stepKey ?? 'idle';
  const [timer, setTimer] = useState(() => createTimer(key, durationMs, Date.now()));
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    setTimer(createTimer(key, durationMs, Date.now()));
    setPaused(false);
  }, [key, durationMs]);

  useEffect(() => {
    setTimer((current) => (paused ? pause(current, Date.now()) : resume(current, Date.now())));
  }, [paused]);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => setTimer((current) => tick(current, Date.now())), 100);
    return () => window.clearInterval(id);
  }, [paused, key]);

  const toggle = useCallback(() => setPaused((value) => !value), []);

  const bump = useCallback((ms: number) => setTimer((current) => addTime(current, ms, Date.now())), []);

  const reset = useCallback(() => setTimer(createTimer(key, durationMs, Date.now())), [key, durationMs]);

  const current = useMemo(() => timer, [timer]);

  return {
    timer: current,
    tone: tone(current),
    paused,
    toggle,
    addTime: bump,
    reset,
  };
}

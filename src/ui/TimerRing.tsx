import { formatClock, type TimerState, type TimerTone } from '../domain/timer';

const TONE_COLOR: Record<TimerTone, string> = {
  calm: '#4b9dff',
  warn: '#f2c14e',
  critical: '#ff5d6c',
  expired: '#ff5d6c',
};

export function TimerRing({
  timer,
  tone,
  paused,
  onToggle,
  onAddTime,
}: {
  timer: TimerState;
  tone: TimerTone;
  paused: boolean;
  onToggle: () => void;
  onAddTime: (ms: number) => void;
}) {
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const ratio = timer.durationMs > 0 ? Math.max(0, Math.min(1, timer.remainingMs / timer.durationMs)) : 0;
  const color = TONE_COLOR[tone];

  return (
    <div className="timer" data-tone={tone}>
      <div
        className="timer-ring"
        role="timer"
        aria-live="off"
        aria-label={`${Math.ceil(timer.remainingMs / 1000)} seconds left in this step`}
      >
        <svg width="82" height="82" viewBox="0 0 82 82">
          <circle cx="41" cy="41" r={radius} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="6" />
          <circle
            cx="41"
            cy="41"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - ratio)}
            style={{ transition: 'stroke-dashoffset 120ms linear, stroke 200ms ease' }}
          />
        </svg>
        <div className="clock">{formatClock(timer.remainingMs)}</div>
      </div>
      <div className="timer-buttons">
        <button className="mini-btn" onClick={onToggle} aria-pressed={paused} title="Pause / resume (P)">
          {paused ? 'Resume' : 'Pause'}
        </button>
        <button className="mini-btn" onClick={() => onAddTime(15_000)} title="Add 15 seconds">
          +15s
        </button>
      </div>
    </div>
  );
}

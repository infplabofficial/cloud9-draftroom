import type { CSSProperties } from 'react';

/**
 * Procedural champion sigils.
 *
 * No image assets and no third-party artwork: every sigil is generated from the
 * champion id (hue + one of six geometric marks + initials). Deterministic, so
 * the same champion looks identical in the board, the grid and the PNG export.
 */

function hash(value: string): number {
  let h = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    h ^= value.charCodeAt(index);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const MARKS = [
  'M4 20 L16 6 L28 20 Z',
  'M6 6 h20 v20 h-20 z',
  'M16 3 L29 16 L16 29 L3 16 Z',
  'M4 16 a12 12 0 1 0 24 0 a12 12 0 1 0 -24 0',
  'M4 24 L16 4 L28 24 Z M8 24 L16 10 L24 24 Z',
  'M5 5 L27 27 M27 5 L5 27',
];

export interface SigilLook {
  hue: number;
  mark: string;
  initials: string;
}

export function sigilLook(id: string, name: string): SigilLook {
  const h = hash(id);
  const hue = h % 360;
  return {
    hue,
    mark: MARKS[(h >>> 9) % MARKS.length],
    initials: name
      .split(/\s+/)
      .map((part) => part[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase(),
  };
}

export function Sigil({ id, name, size = 32 }: { id: string; name: string; size?: number }) {
  const look = sigilLook(id, name);
  const style: CSSProperties = {
    width: size,
    height: size,
    background: `radial-gradient(120% 120% at 30% 20%, hsl(${look.hue} 78% 44%) 0%, hsl(${(look.hue + 42) % 360} 62% 22%) 78%)`,
    fontSize: Math.max(9, Math.round(size * 0.34)),
  };
  return (
    <div className="sigil" style={style} aria-hidden="true" title={name}>
      <svg viewBox="0 0 32 32" width={size} height={size} style={{ position: 'absolute', inset: 0, opacity: 0.28 }}>
        <path d={look.mark} fill="none" stroke="#ffffff" strokeWidth="1.4" />
      </svg>
      <span style={{ position: 'relative' }}>{look.initials}</span>
    </div>
  );
}

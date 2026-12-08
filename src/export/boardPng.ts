import { boardModel, type BoardTeam } from '../domain/board';
import { poolStats } from '../domain/fearless';
import type { Roster, SeriesState } from '../domain/types';
import { sigilLook } from '../ui/Sigil';

/**
 * PNG export drawn with the Canvas 2D API — no html2canvas, no external font,
 * no network. A coach drops the file straight into the team chat.
 */

const W = 1600;
const H = 900;
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
const SANS = 'ui-sans-serif, system-ui, "Segoe UI", Roboto, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function sigil(ctx: CanvasRenderingContext2D, id: string, name: string, x: number, y: number, size: number) {
  const look = sigilLook(id, name);
  rounded(ctx, x, y, size, size, size * 0.24);
  const gradient = ctx.createLinearGradient(x, y, x + size, y + size);
  gradient.addColorStop(0, `hsl(${look.hue} 78% 46%)`);
  gradient.addColorStop(1, `hsl(${(look.hue + 42) % 360} 62% 24%)`);
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.font = `700 ${Math.round(size * 0.36)}px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(look.initials, x + size / 2, y + size / 2 + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function teamColumn(
  ctx: CanvasRenderingContext2D,
  team: BoardTeam,
  side: 'blue' | 'red',
  x: number,
  y: number,
  width: number,
) {
  const accent = side === 'blue' ? '#4b9dff' : '#ff5d6c';
  const glow = side === 'blue' ? 'rgba(75,157,255,0.10)' : 'rgba(255,93,108,0.10)';

  rounded(ctx, x, y, width, 600, 20);
  ctx.fillStyle = 'rgba(255,255,255,0.022)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.font = `700 13px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(side.toUpperCase() + ' SIDE', x + 24, y + 40);

  ctx.fillStyle = '#eef2fb';
  ctx.font = `700 30px ${SANS}`;
  ctx.fillText(team.team.slice(0, 22), x + 24, y + 78);

  const gradient = ctx.createLinearGradient(x, y, x + width, y);
  gradient.addColorStop(0, glow);
  gradient.addColorStop(1, 'transparent');
  ctx.fillStyle = gradient;
  rounded(ctx, x, y, width, 100, 20);
  ctx.fill();

  let cursor = y + 118;
  for (const slot of team.picks) {
    const rowH = 62;
    rounded(ctx, x + 20, cursor, width - 40, rowH - 8, 12);
    ctx.fillStyle = slot.championId ? 'rgba(255,255,255,0.045)' : 'rgba(255,255,255,0.015)';
    ctx.fill();
    if (slot.championId) {
      ctx.strokeStyle = side === 'blue' ? 'rgba(75,157,255,0.4)' : 'rgba(255,93,108,0.4)';
      ctx.stroke();
      sigil(ctx, slot.championId, slot.name ?? slot.championId, x + 28, cursor + 6, 44);
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = '#77819a';
    ctx.font = `600 10px ${MONO}`;
    ctx.fillText(slot.role, x + 86, cursor + 20);
    ctx.fillStyle = slot.championId ? '#e9edf9' : '#4a5266';
    ctx.font = `600 ${slot.championId ? 20 : 15}px ${SANS}`;
    ctx.fillText(slot.name ?? 'empty', x + 86, cursor + 41);
    cursor += rowH;
  }

  if (team.flex.length > 0) {
    ctx.fillStyle = 'rgba(242,193,78,0.9)';
    ctx.font = `600 12px ${MONO}`;
    ctx.fillText(`FLEX ${team.flex.map((champion) => champion.name).join(', ')}`.slice(0, 40), x + 30, cursor + 10);
    cursor += 18;
  }

  // bans
  cursor += 6;
  ctx.fillStyle = '#77819a';
  ctx.font = `600 11px ${MONO}`;
  ctx.fillText('BANS', x + 24, cursor);
  cursor += 12;
  for (let index = 0; index < 5; index += 1) {
    const ban = team.bans[index];
    const bx = x + 20 + index * ((width - 40) / 5);
    const bw = (width - 40) / 5 - 6;
    rounded(ctx, bx, cursor, bw, 44, 9);
    ctx.fillStyle = ban ? 'rgba(255,93,108,0.12)' : 'rgba(255,255,255,0.02)';
    ctx.fill();
    ctx.strokeStyle = ban ? 'rgba(255,93,108,0.32)' : 'rgba(255,255,255,0.06)';
    ctx.stroke();
    ctx.fillStyle = ban ? '#ffc3c9' : 'rgba(255,255,255,0.16)';
    ctx.font = `600 13px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(ban ? ban.name.slice(0, 10) : '·', bx + bw / 2, cursor + 27);
    ctx.textAlign = 'left';
  }
}

function header(ctx: CanvasRenderingContext2D, title: string, subtitle: string, meta: string) {
  ctx.fillStyle = '#06070c';
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(180, -80, 30, 180, -80, 900);
  glow.addColorStop(0, 'rgba(75,157,255,0.22)');
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  const glow2 = ctx.createRadialGradient(W - 120, -60, 30, W - 120, -60, 800);
  glow2.addColorStop(0, 'rgba(255,93,108,0.16)');
  glow2.addColorStop(1, 'transparent');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 44) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y < H; y += 44) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  ctx.fillStyle = '#4b9dff';
  ctx.font = `700 13px ${MONO}`;
  ctx.fillText('DRAFTROOM', 60, 62);
  ctx.fillStyle = '#eef2fb';
  ctx.font = `700 40px ${SANS}`;
  ctx.fillText(title, 60, 106);
  ctx.fillStyle = 'rgba(233,237,249,0.55)';
  ctx.font = `400 16px ${SANS}`;
  ctx.fillText(subtitle, 60, 134);
  ctx.textAlign = 'right';
  ctx.font = `600 13px ${MONO}`;
  ctx.fillStyle = 'rgba(233,237,249,0.5)';
  ctx.fillText(meta, W - 60, 62);
  ctx.textAlign = 'left';
}

export function renderGamePng(series: SeriesState, gameNumber: number, roster: Roster, now = new Date()): string {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable in this browser.');

  const games = boardModel(series, roster);
  const game = games.find((candidate) => candidate.number === gameNumber) ?? games[0];
  const settings = series.settings;

  header(
    ctx,
    `GAME ${game.number}${game.complete ? ' — COMPLETE' : ''}`,
    `${settings.blueTeam}  vs  ${settings.redTeam}   ·   fearless: ${settings.fearless}   ·   ${game.lockedCount} champions locked`,
    now.toISOString().slice(0, 10),
  );

  teamColumn(ctx, game.blue, 'blue', 60, 168, 520);
  teamColumn(ctx, game.red, 'red', W - 60 - 520, 168, 520);

  // center summary
  const cx = 640;
  const cw = W - 1280;
  rounded(ctx, cx, 168, cw, 600, 20);
  ctx.fillStyle = 'rgba(13,17,25,0.75)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#77819a';
  ctx.font = `600 11px ${MONO}`;
  const pool = poolStats(series, game.number, roster);
  ctx.fillText('LEGAL THIS GAME', cx + cw / 2, 206);
  ctx.fillStyle = '#eef2fb';
  ctx.font = `700 54px ${MONO}`;
  ctx.fillText(String(pool.remaining), cx + cw / 2, 266);
  ctx.fillStyle = '#77819a';
  ctx.font = `500 14px ${SANS}`;
  ctx.fillText(`${pool.locked} locked · ${pool.usedInGame} used`, cx + cw / 2, 292);

  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.moveTo(cx + 40, 330);
  ctx.lineTo(cx + cw - 40, 330);
  ctx.stroke();

  ctx.fillStyle = '#77819a';
  ctx.font = `600 11px ${MONO}`;
  ctx.fillText('BAN / PICK CLOCK', cx + cw / 2, 366);
  ctx.fillStyle = '#eef2fb';
  ctx.font = `700 24px ${MONO}`;
  ctx.fillText(`${settings.banSeconds}s / ${settings.pickSeconds}s`, cx + cw / 2, 400);

  ctx.fillStyle = 'rgba(233,237,249,0.6)';
  ctx.font = `500 13px ${SANS}`;
  const summary = `${games.filter((candidate) => candidate.complete).length} of ${games.length} games complete`;
  ctx.fillText(summary, cx + cw / 2, 432);

  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.moveTo(cx + 40, 462);
  ctx.lineTo(cx + cw - 40, 462);
  ctx.stroke();

  ctx.fillStyle = '#77819a';
  ctx.font = `600 11px ${MONO}`;
  ctx.fillText('SERIES', cx + cw / 2, 492);

  games.forEach((entry, index) => {
    const rowY = 522 + index * 46;
    const isCurrent = entry.number === game.number;
    ctx.fillStyle = isCurrent ? 'rgba(75,157,255,0.16)' : 'rgba(255,255,255,0.03)';
    rounded(ctx, cx + 36, rowY - 24, cw - 72, 36, 8);
    ctx.fill();
    ctx.fillStyle = isCurrent ? '#cfe4ff' : '#aab3c7';
    ctx.font = `600 13px ${MONO}`;
    ctx.fillText(`G${entry.number}`, cx + 52, rowY);
    ctx.fillStyle = entry.complete ? '#46d9a0' : 'rgba(233,237,249,0.45)';
    ctx.font = `500 12px ${SANS}`;
    ctx.fillText(entry.complete ? 'complete' : `${entry.blue.picks.filter((slot) => slot.championId).length + entry.red.picks.filter((slot) => slot.championId).length}/10 picks`, cx + 96, rowY);
  });
  ctx.textAlign = 'left';

  return canvas.toDataURL('image/png');
}

export function renderSeriesPng(series: SeriesState, roster: Roster, now = new Date()): string {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  const games = boardModel(series, roster);
  canvas.height = 260 + games.length * 150;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable in this browser.');

  ctx.fillStyle = '#06070c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#4b9dff';
  ctx.font = `700 13px ${MONO}`;
  ctx.fillText('DRAFTROOM — SERIES SUMMARY', 60, 60);
  ctx.fillStyle = '#eef2fb';
  ctx.font = `700 34px ${SANS}`;
  ctx.fillText(`${series.settings.blueTeam}  vs  ${series.settings.redTeam}`, 60, 104);
  ctx.fillStyle = 'rgba(233,237,249,0.5)';
  ctx.font = `500 14px ${SANS}`;
  ctx.fillText(`best of ${series.settings.bestOf} · fearless: ${series.settings.fearless} · ${now.toISOString().slice(0, 10)}`, 60, 130);

  games.forEach((game, index) => {
    const y = 170 + index * 150;
    rounded(ctx, 60, y, W - 120, 128, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.stroke();

    ctx.fillStyle = '#eef2fb';
    ctx.font = `700 20px ${MONO}`;
    ctx.fillText(`G${game.number}`, 84, y + 34);

    const columns: Array<{ team: BoardTeam; side: 'blue' | 'red'; x: number }> = [
      { team: game.blue, side: 'blue', x: 150 },
      { team: game.red, side: 'red', x: 830 },
    ];
    for (const column of columns) {
      ctx.fillStyle = column.side === 'blue' ? '#8fc2ff' : '#ffa8b1';
      ctx.font = `600 11px ${MONO}`;
      ctx.fillText(column.team.team.toUpperCase().slice(0, 18), column.x, y + 34);

      column.team.picks.forEach((slot, slotIndex) => {
        const px = column.x + slotIndex * 132;
        ctx.fillStyle = slot.championId ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.02)';
        rounded(ctx, px, y + 46, 122, 52, 8);
        ctx.fill();
        ctx.fillStyle = '#77819a';
        ctx.font = `600 9px ${MONO}`;
        ctx.fillText(slot.role, px + 10, y + 64);
        ctx.fillStyle = slot.championId ? '#e9edf9' : 'rgba(255,255,255,0.2)';
        ctx.font = `600 14px ${SANS}`;
        ctx.fillText(slot.name ?? '—', px + 10, y + 88);
      });

      ctx.fillStyle = 'rgba(255,93,108,0.75)';
      ctx.font = `500 11px ${MONO}`;
      ctx.fillText(
        `BANS ${column.team.bans.map((ban) => ban.name).join(', ') || '—'}`.slice(0, 92),
        column.x,
        y + 118,
      );
    }
  });

  return canvas.toDataURL('image/png');
}

export function downloadDataUrl(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

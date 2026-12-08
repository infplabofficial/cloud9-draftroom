import { describe, expect, it } from 'vitest';
import { buildShareUrl, decodeSeries, encodeSeries, readShareHash, sanitizeSeries } from '../domain/share';
import { fillSteps, makeStore, selectMany } from './helpers';

const NOW = 1_700_000_000_000;

describe('share links', () => {
  it('round-trips a draft through the URL hash', () => {
    let store = selectMany(makeStore(), ['aurel', 'brakka', 'jorun', 'ordan', 'torvald', 'astrid', 'daimon']);
    store = fillSteps(store, 13);
    store = selectMany(store, ['kaelith']);

    const encoded = encodeSeries(store.series);
    const restored = decodeSeries(encoded, NOW);

    expect(restored).not.toBeNull();
    expect(restored!.settings).toMatchObject(store.series.settings);
    expect(restored!.games.map((game) => game.entries.map((entry) => entry.championId))).toEqual(
      store.series.games.map((game) => game.entries.map((entry) => entry.championId)),
    );
    expect(restored!.games[1].entries[0]).toMatchObject({ side: store.series.games[1].entries[0].side, kind: 'ban' });
    expect(restored!.activeGame).toBe(store.series.activeGame);
  });

  it('keeps non-ASCII team names intact', () => {
    const store = makeStore({ blueTeam: '김해 유나이티드', redTeam: '부산 레이더스' });
    const restored = decodeSeries(encodeSeries(store.series), NOW);
    expect(restored?.settings.blueTeam).toBe('김해 유나이티드');
    expect(restored?.settings.redTeam).toBe('부산 레이더스');
  });

  it('stays short enough for messengers on a full best-of-5 board', () => {
    const store = fillSteps(makeStore(), 100);
    const encoded = encodeSeries(store.series);
    const url = buildShareUrl(store.series, 'https://draftroom.example/');
    expect(url.startsWith('https://draftroom.example/#d=')).toBe(true);
    expect(url.length).toBeLessThan(3000);
    expect(encoded).not.toMatch(/[+/=]/);
  });

  it('rejects a tampered or truncated payload', () => {
    const encoded = encodeSeries(makeStore().series);
    expect(decodeSeries(encoded.slice(0, 10))).toBeNull();
    expect(decodeSeries('not-base64-$$$')).toBeNull();
    expect(decodeSeries('')).toBeNull();
  });

  it('rejects a payload from an unknown version', () => {
    const forged = btoa(JSON.stringify({ v: 99, g: [] })).replace(/=+$/, '');
    expect(decodeSeries(forged)).toBeNull();
  });

  it('refuses a 20 MB "link"', () => {
    expect(decodeSeries('a'.repeat(20001))).toBeNull();
  });

  it('drops impossible tuples instead of crashing', () => {
    const dto = {
      v: 1,
      f: 0,
      n: 3,
      b: 'B',
      r: 'R',
      bs: 30,
      ps: 30,
      a: 0,
      g: [[[9, 0, 'aurel'], [0, 0], ['x', 'y', 'z']], [], []],
    };
    const encoded = btoa(JSON.stringify(dto));
    const restored = decodeSeries(encoded, NOW);
    expect(restored).not.toBeNull();
    expect(restored!.games[0].entries).toHaveLength(0);
  });

  it('reads the d= parameter from a full URL hash', () => {
    expect(readShareHash('#d=abc_-123')).toBe('abc_-123');
    expect(readShareHash('#other=1&d=xyz')).toBe('xyz');
    expect(readShareHash('')).toBeNull();
  });
});

describe('sanitizeSeries', () => {
  it('accepts a real series unchanged', () => {
    const series = makeStore().series;
    const sanitized = sanitizeSeries(JSON.parse(JSON.stringify(series)), NOW);
    expect(sanitized?.games).toHaveLength(5);
    expect(sanitized?.settings.bestOf).toBe(5);
  });

  it('rejects a wrong version, wrong game count and bad entries', () => {
    const series = JSON.parse(JSON.stringify(makeStore().series));
    expect(sanitizeSeries({ ...series, version: 2 })).toBeNull();
    expect(sanitizeSeries({ ...series, games: series.games.slice(0, 2) })).toBeNull();

    const broken = JSON.parse(JSON.stringify(series));
    broken.games[0].entries = [{ side: 'purple', kind: 'ban', championId: 'aurel' }];
    expect(sanitizeSeries(broken)).toBeNull();

    const tooMany = JSON.parse(JSON.stringify(series));
    tooMany.games[0].entries = Array.from({ length: 21 }, () => ({
      side: 'blue',
      kind: 'ban',
      championId: 'aurel',
    }));
    expect(sanitizeSeries(tooMany)).toBeNull();
  });

  it('clamps settings instead of rejecting the whole board', () => {
    const series = JSON.parse(JSON.stringify(makeStore().series));
    series.settings.banSeconds = 1000;
    series.settings.pickSeconds = -4;
    series.settings.fearless = 'chaos';
    const sanitized = sanitizeSeries(series);
    expect(sanitized?.settings.banSeconds).toBe(180);
    expect(sanitized?.settings.pickSeconds).toBe(5);
    expect(sanitized?.settings.fearless).toBe('pick-only');
  });
});

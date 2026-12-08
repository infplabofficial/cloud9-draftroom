import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import { boardModel } from './domain/board';
import { poolStats } from './domain/fearless';
import { formatStep, nextStep } from './domain/order';
import { openRoles, picksFor, recommendForStep } from './domain/recommend';
import { ROLE_ORDER, championById, roster } from './domain/roster';
import { buildShareUrl, decodeSeries, encodeSeries, readShareHash, sanitizeSeries } from './domain/share';
import { browserStore, saveSeries } from './domain/storage';
import type { TendencyProfile } from './domain/tendencies';
import { downloadDataUrl, renderGamePng, renderSeriesPng } from './export/boardPng';
import { useDraftTimer } from './hooks/useDraftTimer';
import { draftReducer, initialStore } from './state';
import { ChampionGrid } from './ui/ChampionGrid';
import { RecommendPanel } from './ui/RecommendPanel';
import { SeriesStrip } from './ui/SeriesStrip';
import { SettingsDialog } from './ui/SettingsDialog';
import { TeamPanel } from './ui/TeamPanel';
import { TendencyDrawer } from './ui/TendencyDrawer';
import { TimerRing } from './ui/TimerRing';
import { TopBar } from './ui/TopBar';

export default function App() {
  const [store, dispatch] = useReducer(draftReducer, undefined, () => initialStore());
  const [saved, setSaved] = useState(true);
  const [scouting, setScouting] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [profile, setProfile] = useState<TendencyProfile | null>(null);

  const series = store.series;
  const settings = series.settings;
  const game = series.games[Math.min(series.activeGame, series.games.length - 1)];
  const step = game ? nextStep(game) : null;
  const board = useMemo(() => boardModel(series, roster), [series]);
  const boardGame = board[series.activeGame];

  const pool = useMemo(() => poolStats(series, game?.number ?? 1, roster), [series, game?.number]);

  const enemyTeam = step ? (step.side === 'blue' ? settings.redTeam : settings.blueTeam) : settings.redTeam;
  const activeProfile =
    profile && profile.team.toLowerCase() === enemyTeam.toLowerCase() ? profile : null;

  const { step: suggestStep, recommendations: allRecommendations } = useMemo(
    () => recommendForStep(series, roster, activeProfile, 200),
    [series, activeProfile],
  );

  const recommendations = allRecommendations.slice(0, 6);
  const recommendedIds = recommendations.map((recommendation) => recommendation.championId);
  const scores = useMemo(
    () => new Map(allRecommendations.map((recommendation) => [recommendation.championId, recommendation.score])),
    [allRecommendations],
  );
  const maxScore = allRecommendations[0]?.score ?? 1;

  const durationMs =
    (step?.kind === 'pick' ? settings.pickSeconds : settings.banSeconds) * 1000;
  const timer = useDraftTimer(step ? `g${game.number}:s${step.index}` : null, durationMs);

  const notify = useCallback((level: 'info' | 'warn', message: string) => {
    dispatch({ type: 'notify', notice: { level, code: 'ui', message, at: Date.now() } });
  }, []);

  const dismissNotice = useCallback(() => dispatch({ type: 'dismiss' }), []);

  // Persist on every change: the board has to survive a closed laptop.
  useEffect(() => {
    setSaved(saveSeries(browserStore(), series));
  }, [series]);

  const pick = useCallback((championId: string) => {
    dispatch({ type: 'select', championId, at: Date.now() });
  }, []);

  const undo = useCallback(() => dispatch({ type: 'undo', at: Date.now() }), []);

  const share = useCallback(async () => {
    const encoded = encodeSeries(series);
    const url = buildShareUrl(series, window.location.href);
    try {
      window.history.replaceState(null, '', `#d=${encoded}`);
    } catch {
      /* file:// pages can refuse history writes; the clipboard copy still works */
    }
    notify('info', `Link is in the address bar — the whole board is inside it (${url.length.toLocaleString()} characters).`);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt('Copy this link to share the board:', url);
    }
  }, [series, notify]);

  const exportPng = useCallback(() => {
    try {
      const dataUrl = renderGamePng(series, game.number, roster);
      downloadDataUrl(dataUrl, `draftroom-game-${game.number}.png`);
      notify('info', `Game ${game.number} exported as PNG.`);
    } catch (error) {
      notify('warn', `PNG export failed: ${(error as Error).message}`);
    }
  }, [series, game.number, notify]);

  const exportSeriesPng = useCallback(() => {
    try {
      const dataUrl = renderSeriesPng(series, roster);
      downloadDataUrl(dataUrl, 'draftroom-series.png');
      notify('info', 'Series summary exported as PNG.');
    } catch (error) {
      notify('warn', `PNG export failed: ${(error as Error).message}`);
    }
  }, [series, notify]);

  const loadSeriesState = useCallback(
    (incoming: unknown) => {
      const clean = sanitizeSeries(incoming);
      if (!clean) {
        notify('warn', 'That file is not a DraftRoom series.');
        return;
      }
      dispatch({ type: 'load', series: clean, message: 'Series imported.', at: Date.now() });
      setSettingsOpen(false);
    },
    [notify],
  );

  // Keyboard: "/" search, Esc close, Ctrl/Cmd+Z undo, P pause, U undo.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        !!target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
      if (event.key === '/' && !typing) {
        event.preventDefault();
        document.querySelector<HTMLInputElement>('.search input')?.focus();
        return;
      }
      if (event.key === 'Escape') {
        if (scouting) setScouting(false);
        else if (settingsOpen) setSettingsOpen(false);
        else if (typing) target?.blur();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        undo();
        return;
      }
      if (!typing && event.key.toLowerCase() === 'p') timer.toggle();
      if (!typing && event.key.toLowerCase() === 'u') undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [scouting, settingsOpen, timer, undo]);

  // Restore from a hash pasted into an already-open tab.
  useEffect(() => {
    const onHash = () => {
      const hash = readShareHash(window.location.hash);
      if (!hash) return;
      const shared = decodeSeries(hash);
      if (shared) dispatch({ type: 'load', series: shared, message: 'Shared board loaded.', at: Date.now() });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const nextRole = step ? openRoles(picksFor(step.side, game, roster))[0] ?? null : null;
  const sideLabel = step ? (step.side === 'blue' ? settings.blueTeam : settings.redTeam) : 'the board';

  return (
    <div className="app">
      <TopBar
        settings={settings}
        gameNumber={game?.number ?? 1}
        totalGames={series.games.length}
        canUndo={game ? game.entries.length > 0 || series.activeGame > 0 : false}
        onUndo={undo}
        onShare={share}
        onExportPng={exportPng}
        onScouting={() => setScouting(true)}
        onSettings={() => setSettingsOpen(true)}
        saved={saved}
      />

      <SeriesStrip
        series={series}
        onSelect={(index) => dispatch({ type: 'set-game', index, at: Date.now() })}
        poolRemaining={pool.remaining}
        poolTotal={pool.total}
        lockedCount={pool.locked}
      />

      <main className="stage">
        <TeamPanel
          side="blue"
          team={boardGame.blue}
          isTurn={step?.side === 'blue'}
          nextRole={step?.side === 'blue' ? nextRole : null}
          tagsOf={(id) => championById(id)?.tags.slice(0, 2).join(' · ') ?? ''}
        />

        <section className="center">
          <div className="step-card" data-side={step?.side ?? 'blue'}>
            <div className="step-main">
              <div className="step-eyebrow">
                Game {game?.number ?? 1} · {step ? formatStep(step) : 'series'}
              </div>
              <div className="step-title">
                {step ? (
                  <>
                    {step.kind === 'ban' ? 'Ban' : 'Pick'} <span className="side-name">{sideLabel}</span>
                  </>
                ) : (
                  'Draft complete'
                )}
              </div>
              <div className="step-sub">
                {step
                  ? step.kind === 'ban'
                    ? `${game.entries.length + 1} of 20 · ${pool.remaining} champions still legal this game`
                    : `${nextRole ? `Fill the ${nextRole} slot` : 'Flex pick'} · ${pool.remaining} legal`
                  : 'Open the next game, share the board or export it.'}
              </div>
            </div>
            {step ? (
              <TimerRing
                timer={timer.timer}
                tone={timer.tone}
                paused={timer.paused}
                onToggle={timer.toggle}
                onAddTime={timer.addTime}
              />
            ) : null}
          </div>

          <div className="pool">
            <div className="pool-top">
              <span className="pool-title">Fearless pool · game {game?.number ?? 1}</span>
              <span className="pool-value">
                {pool.remaining}
                <small> / {pool.total}</small>
              </span>
            </div>
            <div className="pool-bar" aria-hidden="true">
              <span
                className="locked"
                style={{ width: `${(pool.locked / pool.total) * 100}%` }}
                title={`${pool.locked} locked by earlier games`}
              />
              <span
                className="used"
                style={{ width: `${(pool.usedInGame / pool.total) * 100}%` }}
                title={`${pool.usedInGame} used in this game`}
              />
            </div>
            <div className="pool-roles">
              {ROLE_ORDER.map((role) => (
                <div
                  className="pool-role"
                  key={role}
                  data-low={pool.byRole[role] < 6}
                  title={`${pool.byRole[role]} champions can still play ${role} in this game`}
                >
                  <div className="r">{role}</div>
                  <div className="n">{pool.byRole[role]}</div>
                </div>
              ))}
            </div>
            <div className="pool-note">
              <b>{pool.locked}</b> locked by earlier games · <b>{pool.usedInGame}</b> used in this game
            </div>
          </div>

          <RecommendPanel
            step={suggestStep}
            sideLabel={sideLabel}
            recommendations={recommendations}
            onPick={pick}
            maxScore={maxScore}
          />
        </section>

        <TeamPanel
          side="red"
          team={boardGame.red}
          isTurn={step?.side === 'red'}
          nextRole={step?.side === 'red' ? nextRole : null}
          tagsOf={(id) => championById(id)?.tags.slice(0, 2).join(' · ') ?? ''}
        />
      </main>

      <ChampionGrid
        series={series}
        gameNumber={game?.number ?? 1}
        roster={roster}
        recommended={recommendedIds}
        scores={scores}
        onPick={pick}
        disabled={!step}
      />

      <footer className="hints">
        <span>
          <kbd>/</kbd> search
        </span>
        <span>
          <kbd>P</kbd> pause clock
        </span>
        <span>
          <kbd>U</kbd> undo
        </span>
        <span>
          <kbd>Esc</kbd> close panel
        </span>
        <span className="grow" />
        <span>Offline-first: this board lives in your browser, no account needed.</span>
      </footer>

      {store.notice ? <Toast notice={store.notice} onClose={dismissNotice} /> : null}

      <TendencyDrawer
        open={scouting}
        onClose={() => setScouting(false)}
        roster={roster}
        series={series}
        defaultTeam={settings.redTeam}
        onProfileChange={setProfile}
      />

      {settingsOpen ? (
        <SettingsDialog
          series={series}
          onClose={() => setSettingsOpen(false)}
          onPatch={(patch) => dispatch({ type: 'patch-settings', patch, at: Date.now() })}
          onResetSeries={() => {
            dispatch({ type: 'reset-series', at: Date.now() });
            setSettingsOpen(false);
          }}
          onResetGame={() => {
            dispatch({ type: 'reset-game', at: Date.now() });
            setSettingsOpen(false);
          }}
          onLoad={loadSeriesState}
          onNotify={notify}
          onExportSeriesPng={exportSeriesPng}
        />
      ) : null}
    </div>
  );
}

function Toast({
  notice,
  onClose,
}: {
  notice: { level: 'info' | 'warn'; message: string };
  onClose: () => void;
}) {
  useEffect(() => {
    const id = window.setTimeout(onClose, 5200);
    return () => window.clearTimeout(id);
  }, [notice, onClose]);

  return (
    <div className="toasts" role="status" aria-live="polite">
      <div className="toast" data-level={notice.level}>
        <span>{notice.message}</span>
        <button className="icon-btn" style={{ width: 22, height: 22 }} onClick={onClose} aria-label="Dismiss">
          ✕
        </button>
      </div>
    </div>
  );
}

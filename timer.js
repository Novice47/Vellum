/* ==========================================================================
   VELLUM — Optional Reading Timer & Reading Speed Engine (timer.js)
   - Timestamp-accurate Stopwatch & Countdown (5, 10, 15, 20, 30, Custom)
   - Survives page refreshes & chapter navigation via localStorage
   - Configurable reading speed (default 200 WPM)
   - Tracks per-book active reading time separately from session time
   ========================================================================== */

(() => {
  'use strict';

  const TIMER_KEY = 'vellum_timer_v1';

  const defaultTimerState = {
    wpm: 200,
    mode: 'stopwatch', // 'stopwatch' | 'countdown'
    countdownDurationMs: 15 * 60 * 1000,
    running: false,
    startedAt: null,
    accumulatedMs: 0,
    bookId: null,
    sessionId: null,
    sessionStartScrollPct: 0,
    countdownNotified: false,
    bookTimeMs: {},
    sessions: [] // { id, bookId, bookTitle, chapterIdx, chapterTitle, durationMs, wordsRead, finishedAt }
  };

  let timerState = loadTimerState();
  let tickInterval = null;
  let onTickCallback = null;
  let onCountdownCompleteCallback = null;

  function loadTimerState() {
    try {
      const raw = localStorage.getItem(TIMER_KEY);
      if (!raw) return structuredClone(defaultTimerState);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(defaultTimerState),
        ...parsed,
        bookTimeMs: parsed.bookTimeMs || {},
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : []
      };
    } catch {
      return structuredClone(defaultTimerState);
    }
  }

  function saveTimerState() {
    try {
      localStorage.setItem(TIMER_KEY, JSON.stringify(timerState));
    } catch {
      // Ignore quota errors
    }
  }

  function getElapsedMs() {
    if (!timerState.running || !timerState.startedAt) {
      return timerState.accumulatedMs;
    }
    return timerState.accumulatedMs + Math.max(0, Date.now() - timerState.startedAt);
  }

  function getDisplayMs() {
    const elapsed = getElapsedMs();
    if (timerState.mode === 'countdown') {
      return Math.max(0, timerState.countdownDurationMs - elapsed);
    }
    return elapsed;
  }

  function formatDuration(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
  }

  function estimateMinutes(wordCount) {
    const wpm = Math.max(60, Math.min(600, Number(timerState.wpm) || 200));
    return Math.max(1, Math.round(wordCount / wpm));
  }

  function start(bookId, currentScrollPct = 0) {
    if (timerState.running) return;
    if (!timerState.sessionId) {
      timerState.sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      timerState.sessionStartScrollPct = currentScrollPct;
    }
    timerState.bookId = bookId || timerState.bookId;
    timerState.startedAt = Date.now();
    timerState.running = true;
    timerState.countdownNotified = false;
    saveTimerState();
    ensureTicking();
    if (onTickCallback) onTickCallback();
  }

  function pause() {
    if (!timerState.running) return;
    const delta = timerState.startedAt ? Math.max(0, Date.now() - timerState.startedAt) : 0;
    timerState.accumulatedMs += delta;
    if (timerState.bookId && delta > 0) {
      timerState.bookTimeMs[timerState.bookId] = (timerState.bookTimeMs[timerState.bookId] || 0) + delta;
    }
    timerState.startedAt = null;
    timerState.running = false;
    saveTimerState();
    stopTicking();
    if (onTickCallback) onTickCallback();
  }

  function reset() {
    timerState.running = false;
    timerState.startedAt = null;
    timerState.accumulatedMs = 0;
    timerState.sessionId = null;
    timerState.countdownNotified = false;
    saveTimerState();
    stopTicking();
    if (onTickCallback) onTickCallback();
  }

  function setMode(mode) {
    if (mode !== 'stopwatch' && mode !== 'countdown') return;
    if (timerState.running) pause();
    timerState.mode = mode;
    timerState.accumulatedMs = 0;
    timerState.sessionId = null;
    timerState.countdownNotified = false;
    saveTimerState();
    if (onTickCallback) onTickCallback();
  }

  function setCountdownMinutes(minutes) {
    const mins = Math.max(1, Math.min(180, Number(minutes) || 15));
    if (timerState.running) pause();
    timerState.mode = 'countdown';
    timerState.countdownDurationMs = mins * 60 * 1000;
    timerState.accumulatedMs = 0;
    timerState.sessionId = null;
    timerState.countdownNotified = false;
    saveTimerState();
    if (onTickCallback) onTickCallback();
  }

  function setWpm(wpm) {
    timerState.wpm = Math.max(80, Math.min(500, Number(wpm) || 200));
    saveTimerState();
    if (onTickCallback) onTickCallback();
  }

  function finishSession({ book, chapterIdx, chapterTitle, scrollPct, chapterWords }) {
    if (timerState.running) pause();

    const durationMs = timerState.accumulatedMs;
    const sid = timerState.sessionId;
    let wordsRead = null;

    // Only calculate words read if we have reliable scroll progress delta in this chapter
    if (book && chapterWords > 0 && typeof scrollPct === 'number' && timerState.bookId === book.id) {
      const deltaPct = Math.max(0, scrollPct - (timerState.sessionStartScrollPct || 0));
      if (deltaPct > 0) {
        wordsRead = Math.round((chapterWords * deltaPct) / 100);
      }
    }

    const summary = {
      sessionId: sid || `sess_${Date.now()}`,
      bookId: book?.id || timerState.bookId || '',
      bookTitle: book?.title || 'Reading Session',
      chapterIdx,
      chapterTitle: chapterTitle || '',
      durationMs,
      wordsRead,
      scrollPct: typeof scrollPct === 'number' ? scrollPct : null,
      finishedAt: Date.now()
    };

    // Prevent duplicate session records
    if (durationMs >= 1000 && sid && !timerState.sessions.some((s) => s.sessionId === sid)) {
      timerState.sessions.unshift(summary);
      if (timerState.sessions.length > 100) timerState.sessions.length = 100;
    }

    timerState.accumulatedMs = 0;
    timerState.startedAt = null;
    timerState.running = false;
    timerState.sessionId = null;
    timerState.countdownNotified = false;
    saveTimerState();
    if (onTickCallback) onTickCallback();
    return summary;
  }

  function getBookTotalTimeMs(bookId) {
    let total = timerState.bookTimeMs[bookId] || 0;
    if (timerState.running && timerState.bookId === bookId && timerState.startedAt) {
      total += Math.max(0, Date.now() - timerState.startedAt);
    }
    return total;
  }

  function ensureTicking() {
    if (tickInterval) return;
    tickInterval = setInterval(() => {
      if (timerState.mode === 'countdown' && timerState.running && !timerState.countdownNotified) {
        if (getDisplayMs() <= 0) {
          timerState.countdownNotified = true;
          pause();
          if (onCountdownCompleteCallback) onCountdownCompleteCallback();
        }
      }
      if (onTickCallback) onTickCallback();
    }, 500);
  }

  function stopTicking() {
    if (tickInterval) {
      clearInterval(tickInterval);
      tickInterval = null;
    }
  }

  function init({ onTick, onCountdownComplete }) {
    onTickCallback = onTick;
    onCountdownCompleteCallback = onCountdownComplete;
    if (timerState.running) ensureTicking();
  }

  window.VellumTimer = {
    init,
    start,
    pause,
    reset,
    setMode,
    setCountdownMinutes,
    setWpm,
    finishSession,
    getState: () => timerState,
    getElapsedMs,
    getDisplayMs,
    getBookTotalTimeMs,
    formatDuration,
    estimateMinutes
  };
})();

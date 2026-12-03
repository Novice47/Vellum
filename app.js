/* ==========================================================================
   VELLUM — Application Logic & Reading Sanctuary Engine
   Pure Vanilla JS · Zero external runtime dependencies · Works offline
   ========================================================================== */

(() => {
  'use strict';

  const NOVELS = window.VELLUM_NOVELS || [];
  const STORAGE_KEY = 'vellum_sanctuary_v1';

  /* Clothbound cover palettes for books streamed from the Free Books API */
  const COVER_PALETTES = [
    { bg: '#16293D', accent: '#E4BA68', ink: '#F7F2E7' },
    { bg: '#4E2027', accent: '#E8CCA0', ink: '#FAF4EB' },
    { bg: '#1D332D', accent: '#D9B978', ink: '#F2EFE6' },
    { bg: '#37243D', accent: '#E6C67D', ink: '#F7F1FA' },
    { bg: '#3F2B1D', accent: '#EEBE6B', ink: '#FCF6EA' },
    { bg: '#253138', accent: '#DFBA75', ink: '#F4F3EE' },
    { bg: '#47341B', accent: '#F2C97D', ink: '#FBF7EE' },
    { bg: '#1F3A38', accent: '#EBC27C', ink: '#F4FAF8' }
  ];

  /* ---------- Custom SVG Motifs for 3D Clothbound Covers ---------- */
  const MOTIF_SVGS = {
    compass: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="16" cy="16" r="11"/><polygon points="16,8 19,16 16,24 13,16"/><circle cx="16" cy="16" r="1.5" fill="currentColor"/></svg>`,
    quill: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M25 6C17 7 11 13 8 24l6-3c5-3 9-8 11-15Z"/><path d="M7 26l4-5M15 15l5-4"/></svg>`,
    key: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="11" cy="12" r="5"/><path d="M15 15l11 11M22 22l3-3M19 19l3-3"/></svg>`,
    gear: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="16" cy="16" r="5"/><circle cx="16" cy="16" r="10" stroke-dasharray="3 3"/><path d="M16 3v4M16 25v4M3 16h4M25 16h4"/></svg>`,
    astrolabe: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="16" cy="17" r="10"/><circle cx="16" cy="17" r="5"/><path d="M16 3v4M9 24l14-14"/><circle cx="16" cy="5" r="2"/></svg>`,
    mirror: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5"><ellipse cx="16" cy="14" rx="7" ry="10"/><path d="M12 10l4-3M11 16l6-5M16 24v5M12 29h8" stroke-linecap="round"/></svg>`,
    heather: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M16 27V7M16 14l-5-3M16 19l5-3M16 10l4-3"/><circle cx="10" cy="10" r="1.5" fill="currentColor"/><circle cx="22" cy="15" r="1.5" fill="currentColor"/><circle cx="16" cy="5" r="1.5" fill="currentColor"/></svg>`,
    lantern: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M12 7h8l2 5v11l-2 3h-8l-2-3V12l2-5Z"/><path d="M13 7a3 3 0 0 1 6 0M16 14v5"/><circle cx="16" cy="17" r="1.5" fill="currentColor"/></svg>`,
    crown: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M5 23L7 10l6 6 3-7 3 7 6-6 2 13H5Z"/><path d="M6 26h20"/></svg>`,
    magnifier: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="14" cy="14" r="8"/><path d="M20 20l7 7M11 11a4 4 0 0 1 5 0"/></svg>`,
    lyre: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M10 8c-3 4-3 12 2 16h8c5-4 5-12 2-16"/><path d="M13 10v14M16 9v15M19 10v14M10 26h12"/></svg>`,
    rosewindow: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="16" cy="16" r="11"/><circle cx="16" cy="16" r="4"/><path d="M16 5v22M5 16h22M8.2 8.2l15.6 15.6M23.8 8.2L8.2 23.8"/></svg>`
  };

  /* ---------- Persistent State ---------- */
  const defaultState = {
    theme: 'paper',
    prefs: {
      font: 'newsreader',
      size: 19,
      lineHeight: 1.78,
      width: 'balanced',
      align: 'left',
      layout: 'scroll'
    },
    shelf: [],
    progress: {},
    bookmarks: {},
    notes: [],
    ratings: {},
    cachedBooks: {},
    totalSecondsRead: 0
  };

  let state = loadState();

  /* ---------- Runtime View State ---------- */
  let currentView = 'library'; // 'library' | 'stacks' | 'shelf' | 'reader'
  let lastBrowseView = 'library';
  let activeGenre = 'all';
  let searchQuery = '';
  let sortMode = 'curated';
  let spotlightIndex = 0;

  /* ---------- Open Stacks Free Library API State ---------- */
  const apiBooksMap = new Map();
  const stacksState = {
    topic: 'popular',
    query: '',
    page: 1,
    rows: 16,
    items: [],
    numFound: 0,
    loading: false,
    error: null
  };

  // Reader runtime state
  let activeBookId = null;
  let activeChapterIdx = 0;
  let focusMode = false;
  let lastScrollY = 0;
  let readingTimerInterval = null;
  let pendingSelection = null; // { text }
  let activeHighlightEditId = null;
  let editingNoteHighlightId = null;
  let pendingJumpQuote = null;
  let currentLang = 'en'; // 'en' | 'hi' | 'fr' | 'es'
  let bilingualMode = false;
  let translatedChapterData = null; // { title, epigraph, paragraphs, provider }
  let translatedParagraphOverrides = {}; // { [pIdx]: { text, provider } }
  let cpActiveTab = 'highlights';
  let pendingVocab = null;
  let currentPageIdx = 0;
  let totalPages = 1;
  let pageStridePx = 0;
  let pagesPerView = 1;
  let toastTimeout = null;

  /* ---------- DOM References ---------- */
  const $ = (id) => document.getElementById(id);
  const els = {
    body: document.body,
    libraryView: $('libraryView'),
    readerView: $('readerView'),
    navLibraryBtn: $('navLibraryBtn'),
    navStacksBtn: $('navStacksBtn'),
    navShelfBtn: $('navShelfBtn'),
    navCommonplaceBtn: $('navCommonplaceBtn'),
    stacksCountBadge: $('stacksCountBadge'),
    shelfCountBadge: $('shelfCountBadge'),
    commonplaceCountBadge: $('commonplaceCountBadge'),
    resumeReadingHeaderBtn: $('resumeReadingHeaderBtn'),
    brandHomeBtn: $('brandHomeBtn'),
    openSearchBtn: $('openSearchBtn'),

    heroSection: $('heroSection'),
    heroReadBtn: $('heroReadBtn'),
    heroReadBtnLabel: $('heroReadBtnLabel'),
    heroExploreBtn: $('heroExploreBtn'),
    heroStage: $('heroStage'),
    heroFeaturedTitle: $('heroFeaturedTitle'),
    heroFeaturedAuthor: $('heroFeaturedAuthor'),

    continueSection: $('continueSection'),
    continueGrid: $('continueGrid'),
    recommendationsSection: $('recommendationsSection'),
    recommendationsTitle: $('recommendationsTitle'),
    recommendationsSub: $('recommendationsSub'),
    recommendationsRail: $('recommendationsRail'),

    catalogSection: $('catalogSection'),
    catalogHeading: $('catalogHeading'),
    catalogSubheading: $('catalogSubheading'),
    searchInput: $('searchInput'),
    sortSelect: $('sortSelect'),
    genreTabs: $('genreTabs'),
    novelsGrid: $('novelsGrid'),
    emptyState: $('emptyState'),
    emptyTitle: $('emptyTitle'),
    emptyDesc: $('emptyDesc'),
    resetFiltersBtn: $('resetFiltersBtn'),

    // Open Stacks API Library
    openStacksSection: $('openStacksSection'),
    stacksHeading: $('stacksHeading'),
    stacksSubheading: $('stacksSubheading'),
    stacksSearchInput: $('stacksSearchInput'),
    stacksSearchBtn: $('stacksSearchBtn'),
    browseAllStacksBtn: $('browseAllStacksBtn'),
    stacksTopicTabs: $('stacksTopicTabs'),
    stacksStatusBar: $('stacksStatusBar'),
    stacksCountLabel: $('stacksCountLabel'),
    stacksGrid: $('stacksGrid'),
    stacksLoadMoreRow: $('stacksLoadMoreRow'),
    stacksLoadMoreBtn: $('stacksLoadMoreBtn'),

    // Commonplace Book
    commonplaceSection: $('commonplaceSection'),
    commonplaceTabs: $('commonplaceTabs'),
    cpSearchInput: $('cpSearchInput'),
    cpBookFilter: $('cpBookFilter'),
    cpColorFilter: $('cpColorFilter'),
    cpSortSelect: $('cpSortSelect'),
    commonplaceList: $('commonplaceList'),
    exportMarkdownBtn: $('exportMarkdownBtn'),

    // Reader
    readingProgressFill: $('readingProgressFill'),
    readerToolbar: $('readerToolbar'),
    exitReaderBtn: $('exitReaderBtn'),
    readerBookTitle: $('readerBookTitle'),
    readerChapterLabel: $('readerChapterLabel'),
    langSelector: $('langSelector'),
    toggleBilingualBtn: $('toggleBilingualBtn'),
    toggleTimerBtn: $('toggleTimerBtn'),
    toolbarTimerLabel: $('toolbarTimerLabel'),
    toggleTocBtn: $('toggleTocBtn'),
    toggleNotesBtn: $('toggleNotesBtn'),
    readerNotesCount: $('readerNotesCount'),
    toggleBookmarkBtn: $('toggleBookmarkBtn'),
    toggleAmbientBtn: $('toggleAmbientBtn'),
    toggleFocusModeBtn: $('toggleFocusModeBtn'),
    restartBookBtn: $('restartBookBtn'),
    toggleTypographyBtn: $('toggleTypographyBtn'),
    readerArticle: $('readerArticle'),
    chapterRoman: $('chapterRoman'),
    chapterTitle: $('chapterTitle'),
    chapterReadTime: $('chapterReadTime'),
    chapterWordCount: $('chapterWordCount'),
    translationBanner: $('translationBanner'),
    translationBannerText: $('translationBannerText'),
    translateChapterNowBtn: $('translateChapterNowBtn'),
    restoreOriginalBtn: $('restoreOriginalBtn'),
    bookViewport: $('bookViewport'),
    bookClip: $('bookClip'),
    proseContainer: $('proseContainer'),
    bookPaginationBar: $('bookPaginationBar'),
    prevPageBtn: $('prevPageBtn'),
    nextPageBtn: $('nextPageBtn'),
    bookPageIndicator: $('bookPageIndicator'),
    chapterCompletionNote: $('chapterCompletionNote'),
    prevChapterBtn: $('prevChapterBtn'),
    prevChapterName: $('prevChapterName'),
    nextChapterBtn: $('nextChapterBtn'),
    nextChapterName: $('nextChapterName'),
    statusChapterPos: $('statusChapterPos'),
    statusScrollPct: $('statusScrollPct'),
    statusTimeLeft: $('statusTimeLeft'),

    // Panels & Drawers
    typographyPanel: $('typographyPanel'),
    timerPanel: $('timerPanel'),
    ambientPanel: $('ambientPanel'),
    drawerBackdrop: $('drawerBackdrop'),
    tocDrawer: $('tocDrawer'),
    tocBookTitle: $('tocBookTitle'),
    tocProgressSummary: $('tocProgressSummary'),
    tocList: $('tocList'),
    closeTocBtn: $('closeTocBtn'),
    notesDrawer: $('notesDrawer'),
    notesList: $('notesList'),
    closeNotesBtn: $('closeNotesBtn'),

    // Timer Inputs
    timerModeStopwatchBtn: $('timerModeStopwatchBtn'),
    timerModeCountdownBtn: $('timerModeCountdownBtn'),
    timerClockFace: $('timerClockFace'),
    timerStartPauseBtn: $('timerStartPauseBtn'),
    timerResetBtn: $('timerResetBtn'),
    timerFinishBtn: $('timerFinishBtn'),
    countdownPresetsGroup: $('countdownPresetsGroup'),
    customTimerMins: $('customTimerMins'),
    applyCustomTimerBtn: $('applyCustomTimerBtn'),
    wpmRange: $('wpmRange'),
    wpmVal: $('wpmVal'),
    timerEstChapter: $('timerEstChapter'),
    timerEstRemaining: $('timerEstRemaining'),
    timerBookTotal: $('timerBookTotal'),

    // Typography Inputs
    fontSizeRange: $('fontSizeRange'),
    fontSizeVal: $('fontSizeVal'),
    fontDecBtn: $('fontDecBtn'),
    fontIncBtn: $('fontIncBtn'),
    lineHeightRange: $('lineHeightRange'),
    lineHeightVal: $('lineHeightVal'),

    // Ambient Inputs
    ambientVolRange: $('ambientVolRange'),
    ambientVolVal: $('ambientVolVal'),

    // Selection & Modals
    selectionPopover: $('selectionPopover'),
    addNoteFromSelBtn: $('addNoteFromSelBtn'),
    saveQuoteFromSelBtn: $('saveQuoteFromSelBtn'),
    saveVocabFromSelBtn: $('saveVocabFromSelBtn'),
    translateSelBtn: $('translateSelBtn'),
    copyQuoteBtn: $('copyQuoteBtn'),
    highlightEditPopover: $('highlightEditPopover'),
    editHighlightNoteBtn: $('editHighlightNoteBtn'),
    deleteHighlightBtn: $('deleteHighlightBtn'),
    noteModalBackdrop: $('noteModalBackdrop'),
    noteModalExcerpt: $('noteModalExcerpt'),
    noteModalTextarea: $('noteModalTextarea'),
    closeNoteModalBtn: $('closeNoteModalBtn'),
    cancelNoteBtn: $('cancelNoteBtn'),
    saveNoteBtn: $('saveNoteBtn'),

    sessionSummaryBackdrop: $('sessionSummaryBackdrop'),
    sessionSummaryBody: $('sessionSummaryBody'),
    closeSessionSummaryBtn: $('closeSessionSummaryBtn'),
    doneSessionSummaryBtn: $('doneSessionSummaryBtn'),

    vocabModalBackdrop: $('vocabModalBackdrop'),
    vocabModalWord: $('vocabModalWord'),
    vocabModalDef: $('vocabModalDef'),
    vocabModalSentence: $('vocabModalSentence'),
    vocabPersonalInput: $('vocabPersonalInput'),
    closeVocabModalBtn: $('closeVocabModalBtn'),
    cancelVocabBtn: $('cancelVocabBtn'),
    saveVocabBtn: $('saveVocabBtn'),

    translationModalBackdrop: $('translationModalBackdrop'),
    translationModalMeta: $('translationModalMeta'),
    translationModalSource: $('translationModalSource'),
    translationModalResult: $('translationModalResult'),
    closeTranslationModalBtn: $('closeTranslationModalBtn'),
    copyTranslationBtn: $('copyTranslationBtn'),
    doneTranslationModalBtn: $('doneTranslationModalBtn'),
    saveNoteBtn: $('saveNoteBtn'),

    dossierBackdrop: $('dossierBackdrop'),
    dossierContent: $('dossierContent'),
    closeDossierBtn: $('closeDossierBtn'),
    toast: $('toast')
  };

  /* ---------- Utilities ---------- */
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(defaultState);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(defaultState),
        ...parsed,
        prefs: { ...defaultState.prefs, ...(parsed.prefs || {}) }
      };
    } catch {
      return structuredClone(defaultState);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors silently
    }
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatProseHtml(rawText) {
    // Escape HTML then render *italic* literary emphasis
    return escapeHtml(rawText).replace(/\*([^*]+)\*/g, '<em>$1</em>');
  }

  function findBookById(bookId) {
    return NOVELS.find((n) => n.id === bookId) || apiBooksMap.get(bookId) || state.cachedBooks?.[bookId] || null;
  }

  function cacheApiBookMeta(book) {
    if (!book || !book.isApi) return;
    apiBooksMap.set(book.id, book);
    // Persist lightweight metadata (without full paragraphs) so My Shelf & Resume work across reloads
    if (!state.cachedBooks) state.cachedBooks = {};
    state.cachedBooks[book.id] = {
      id: book.id,
      iaId: book.iaId,
      isApi: true,
      title: book.title,
      author: book.author,
      year: book.year,
      genre: book.genre,
      themes: book.themes,
      cover: book.cover,
      quote: book.quote,
      synopsis: book.synopsis,
      chapterCountHint: book.chapters?.length || book.chapterCountHint || 0
    };
    saveState();
  }

  function countWords(text) {
    return text.trim().split(/\s+/).filter(Boolean).length;
  }

  function getBookWordCount(book) {
    if (!book?.chapters?.length) return 0;
    return book.chapters.reduce((sum, ch) => {
      return sum + ch.paragraphs.reduce((pSum, p) => pSum + countWords(p), 0);
    }, 0);
  }

  function getReadingMinutes(words) {
    if (window.VellumTimer) return window.VellumTimer.estimateMinutes(words);
    return Math.max(1, Math.round(words / 200));
  }

  function getBookContentSignature(book) {
    if (!book?.chapters?.length) return '';
    return `${book.chapters.length}:${book.chapters.slice(0, 6).map((c) => c.title).join('|').slice(0, 80)}`;
  }

  function getBookProgressPct(book) {
    const prog = state.progress[book.id];
    if (!prog) return 0;
    const total = book.chapters?.length || prog.totalChapters || 1;
    const completed = (prog.completedChapters || []).length;
    if (completed >= total && total > 0) return 100;
    const chapterWeight = 100 / total;
    const partial = (prog.scrollPct || 0) / 100;
    return Math.min(99, Math.round(completed * chapterWeight + partial * chapterWeight));
  }

  function getBookReadingStatus(book) {
    const prog = state.progress[book.id];
    if (!prog) return 'Not Started';
    const pct = getBookProgressPct(book);
    if (pct >= 100) return 'Completed';
    return 'Currently Reading';
  }

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      els.toast.classList.remove('show');
    }, 2600);
  }

  /* ---------- Theme & Typography Engine ---------- */
  function applyTheme(themeName) {
    state.theme = themeName;
    document.documentElement.setAttribute('data-theme', themeName);
    document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.themeChoice === themeName);
    });
    saveState();
  }

  function getNormalizedLayout() {
    const raw = state.prefs.layout || 'scroll';
    if (raw === 'single') return 'scroll';
    if (raw === 'spread') return 'page2';
    return raw;
  }

  function applyTypographyPrefs() {
    const { font, size, lineHeight, width, align } = state.prefs;
    const layout = getNormalizedLayout();
    const fontMap = {
      newsreader: "'Newsreader', 'Georgia', serif",
      baskerville: "'Libre Baskerville', 'Georgia', serif",
      cormorant: "'Cormorant Garamond', 'Georgia', serif",
      sans: "'Inter', -apple-system, sans-serif"
    };
    const widthMap = {
      narrow: '56ch',
      balanced: '66ch',
      wide: '78ch'
    };

    const root = document.documentElement.style;
    root.setProperty('--font-reader', fontMap[font] || fontMap.newsreader);
    root.setProperty('--reader-size', `${size}px`);
    root.setProperty('--reader-lh', String(lineHeight));
    root.setProperty('--reader-measure', widthMap[width] || '66ch');
    root.setProperty('--reader-align', align);

    // Sync UI controls
    els.fontSizeRange.value = size;
    els.fontSizeVal.textContent = `${size}px`;
    els.lineHeightRange.value = lineHeight;
    els.lineHeightVal.textContent = Number(lineHeight).toFixed(2);

    document.querySelectorAll('[data-font]').forEach((b) => {
      b.classList.toggle('active', b.dataset.font === font);
    });
    document.querySelectorAll('[data-width]').forEach((b) => {
      b.classList.toggle('active', b.dataset.width === width);
    });
    document.querySelectorAll('[data-align]').forEach((b) => {
      b.classList.toggle('active', b.dataset.align === align);
    });
    document.querySelectorAll('[data-layout]').forEach((b) => {
      b.classList.toggle('active', b.dataset.layout === layout);
    });

    saveState();
    if (currentView === 'reader') {
      layoutBookPages({ resetPage: false });
    }
  }

  /* ---------- 3D Cover Renderer ---------- */
  function buildCoverHtml(book) {
    const motif = MOTIF_SVGS[book.cover.motif] || MOTIF_SVGS.quill;
    const chLabel = book.chapters?.length
      ? `${book.chapters.length} Ch.`
      : (book.chapterCountHint ? `${book.chapterCountHint} Ch.` : 'Full Text');
    return `
      <div class="book-stage-wrap">
        <div class="book-cover-3d" data-cover-book-id="${escapeHtml(book.id)}" style="--cover-bg:${book.cover.bg}; --cover-accent:${book.cover.accent}; --cover-ink:${book.cover.ink};">
          <div class="cover-top">
            <span>${book.isApi ? 'Open Stacks' : 'Vellum Press'}</span>
            <span>${chLabel}</span>
          </div>
          <div class="cover-center">
            <div class="cover-motif" aria-hidden="true">${motif}</div>
            <h3 class="cover-title">${escapeHtml(book.title)}</h3>
            <div class="cover-rule"></div>
          </div>
          <div class="cover-bottom">
            <span class="cover-author">${escapeHtml(book.author)}</span>
            <span class="cover-year">${book.year || 'Classic'}</span>
          </div>
        </div>
      </div>
    `;
  }

  /* ---------- Hero & Library Rendering ---------- */
  function renderHero() {
    const entries = Object.entries(state.progress || {})
      .sort((a, b) => (b[1].lastReadAt || 0) - (a[1].lastReadAt || 0));
    const recentEntry = entries.find(([id]) => Boolean(findBookById(id)));
    const hasProgress = Boolean(recentEntry);
    const featuredBook = hasProgress ? findBookById(recentEntry[0]) : NOVELS[0];
    if (!featuredBook) return;

    els.heroStage.innerHTML = buildCoverHtml(featuredBook);
    window.VellumCovers?.observeCovers(els.heroStage, findBookById);
    els.heroFeaturedTitle.textContent = featuredBook.title;
    els.heroFeaturedAuthor.textContent = `by ${featuredBook.author}${featuredBook.year ? ` · ${featuredBook.year}` : ''}`;

    els.heroReadBtnLabel.textContent = hasProgress ? 'Continue Reading' : 'Start Reading';
    const launchHeroBook = () => openReader(featuredBook.id, null, { resumeSaved: true });
    els.heroReadBtn.onclick = launchHeroBook;
    els.heroStage.onclick = launchHeroBook;
    els.heroStage.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        launchHeroBook();
      }
    };
  }

  function renderHeaderState() {
    els.shelfCountBadge.textContent = state.shelf.length;
    if (els.commonplaceCountBadge && window.VellumHighlighter) {
      const studio = window.VellumHighlighter.getStudio();
      const bmkCount = Object.values(state.bookmarks || {}).reduce((s, arr) => s + (arr?.length || 0), 0);
      els.commonplaceCountBadge.textContent =
        studio.highlights.length + studio.quotations.length + studio.vocabulary.length + bmkCount;
    }

    const entries = Object.entries(state.progress);
    if (entries.length > 0) {
      entries.sort((a, b) => (b[1].lastReadAt || 0) - (a[1].lastReadAt || 0));
      const [recentId, recentProg] = entries[0];
      const book = findBookById(recentId);
      if (book) {
        els.resumeReadingHeaderBtn.hidden = false;
        els.resumeReadingHeaderBtn.onclick = () => openReader(book.id, recentProg.chapterIndex || 0);
        return;
      }
    }
    els.resumeReadingHeaderBtn.hidden = true;
  }

  function renderContinueSection() {
    if (currentView !== 'library') {
      els.continueSection.hidden = true;
      return;
    }

    const entries = Object.entries(state.progress)
      .sort((a, b) => (b[1].lastReadAt || 0) - (a[1].lastReadAt || 0))
      .slice(0, 3);

    if (entries.length === 0) {
      els.continueSection.hidden = true;
      return;
    }

    els.continueSection.hidden = false;
    els.continueGrid.innerHTML = entries.map(([bookId, prog]) => {
      const book = findBookById(bookId);
      if (!book) return '';
      const pct = getBookProgressPct(book);
      const chIdx = prog.chapterIndex || 0;
      const chLabel = book.chapters?.[chIdx]?.roman || `Chapter ${chIdx + 1}`;
      const pageHint = prog.pageNumber > 1 ? ` · Page ${prog.pageNumber}` : '';
      return `
        <button class="continue-card" data-open-book="${book.id}">
          <div class="continue-mini-cover" style="background:${book.cover.bg}; color:${book.cover.accent};">
            ${escapeHtml(book.title.slice(0, 2).toUpperCase())}
          </div>
          <div class="continue-info">
            <h3 class="continue-title">${escapeHtml(book.title)}</h3>
            <div class="continue-meta">${escapeHtml(chLabel)}${pageHint} · ${pct}%</div>
            <div class="mini-progress-track">
              <div class="mini-progress-fill" style="width:${pct}%"></div>
            </div>
          </div>
          <span class="continue-cta-pill">Continue Reading</span>
        </button>
      `;
    }).join('');

    els.continueGrid.querySelectorAll('.continue-card').forEach((card) => {
      card.addEventListener('click', () => {
        openReader(card.dataset.openBook, null, { resumeSaved: true });
      });
    });
  }

  function getFilteredNovels() {
    let list = [...NOVELS];

    if (currentView === 'shelf') {
      const shelfBooks = state.shelf.map((id) => findBookById(id)).filter(Boolean);
      list = shelfBooks;
    }

    if (activeGenre !== 'all') {
      list = list.filter((b) => b.genre === activeGenre);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((b) =>
        b.title.toLowerCase().includes(q) ||
        b.author.toLowerCase().includes(q) ||
        b.genre.toLowerCase().includes(q) ||
        (b.themes || []).some((t) => t.toLowerCase().includes(q))
      );
    }

    if (sortMode === 'year-asc') list.sort((a, b) => (Number(a.year) || 9999) - (Number(b.year) || 9999));
    else if (sortMode === 'year-desc') list.sort((a, b) => (Number(b.year) || 0) - (Number(a.year) || 0));
    else if (sortMode === 'title') list.sort((a, b) => a.title.localeCompare(b.title));
    else if (sortMode === 'shortest') list.sort((a, b) => getBookWordCount(a) - getBookWordCount(b));

    return list;
  }

  function formatRatingBadgeHtml(bookId) {
    const userRating = state.ratings?.[bookId];
    const meta = window.VellumCovers?.getCoverMeta(bookId);
    const readerAvg = meta?.ratingAvg;
    const readerCount = meta?.ratingCount;

    if (readerAvg && userRating) {
      return `<span class="rating-badge" data-rating-book="${escapeHtml(bookId)}" title="Readers: ${readerAvg}/5 (${readerCount.toLocaleString()} ratings) · Your rating: ${userRating}/5"><span class="star-icon">★</span> ${readerAvg} (${readerCount >= 1000 ? `${(readerCount / 1000).toFixed(1)}k` : readerCount}) · You: ${userRating}★</span>`;
    }
    if (readerAvg) {
      return `<span class="rating-badge" data-rating-book="${escapeHtml(bookId)}" title="Open Library reader rating from ${readerCount.toLocaleString()} readers"><span class="star-icon">★</span> ${readerAvg} (${readerCount >= 1000 ? `${(readerCount / 1000).toFixed(1)}k` : readerCount})</span>`;
    }
    if (userRating) {
      return `<span class="rating-badge" data-rating-book="${escapeHtml(bookId)}" title="Your rating"><span class="star-icon">★</span> ${userRating}/5</span>`;
    }
    return `<span class="rating-badge" data-rating-book="${escapeHtml(bookId)}"></span>`;
  }

  function setBookRating(bookId, stars) {
    if (!state.ratings) state.ratings = {};
    state.ratings[bookId] = stars;
    saveState();
    document.querySelectorAll(`[data-rating-book="${bookId}"]`).forEach((el) => {
      el.outerHTML = formatRatingBadgeHtml(bookId);
    });
    showToast(`Rated ${stars} out of 5 stars`);
  }

  function renderBookCardHtml(book) {
    const words = getBookWordCount(book);
    const mins = words > 0 ? getReadingMinutes(words) : null;
    const pct = getBookProgressPct(book);
    const status = getBookReadingStatus(book);
    const isSaved = state.shelf.includes(book.id);
    const prog = state.progress[book.id];
    const hasStarted = Boolean(prog);
    const footerStat = mins ? `~${mins} min (est.)` : 'Full Edition';
    const statusCls = status === 'Completed' ? 'completed' : (status === 'Currently Reading' ? 'reading' : '');
    const readBtnLabel = status === 'Completed' ? 'Read Again' : (hasStarted ? 'Continue Reading' : 'Read');

    return `
      <article class="book-card">
        <button class="book-cover-trigger" data-read-book="${book.id}" aria-label="Read ${escapeHtml(book.title)}">
          ${buildCoverHtml(book)}
        </button>

        <div class="book-card-meta">
          <div class="book-badges-row">
            <span class="genre-tag">${escapeHtml(book.genre)}</span>
            <button class="shelf-toggle-btn ${isSaved ? 'saved' : ''}" data-shelf-toggle="${book.id}" title="${isSaved ? 'Remove from My Shelf' : 'Save to My Shelf'}" aria-label="Toggle shelf bookmark">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="${isSaved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8">
                <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z"/>
              </svg>
            </button>
          </div>

          <button class="card-title-btn" data-read-book="${book.id}">
            <h3 class="card-title">${escapeHtml(book.title)}</h3>
          </button>
          <p class="card-author">${escapeHtml(book.author)}${book.year ? ` · ${book.year}` : ''}</p>
          ${formatRatingBadgeHtml(book.id)}
          <p class="card-blurb">${escapeHtml(book.synopsis)}</p>
          <div class="card-progress-wrap">
            <div class="card-status-row">
              <span class="card-status-pill ${statusCls}">${status}</span>
              ${hasStarted ? `<span>${pct}%</span>` : ''}
            </div>
            ${hasStarted ? `
              <div class="mini-progress-track">
                <div class="mini-progress-fill" style="width:${pct}%"></div>
              </div>
            ` : ''}
          </div>
        </div>

        <div class="card-footer">
          <span>${footerStat}</span>
          <div class="card-actions">
            <button class="card-info-link" data-inspect-book="${book.id}">Details</button>
            <button class="card-read-link" data-read-book="${book.id}">${readBtnLabel}</button>
          </div>
        </div>
      </article>
    `;
  }

  function wireBookCardActions(containerEl) {
    containerEl.querySelectorAll('[data-read-book]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openReader(btn.dataset.readBook, null, { resumeSaved: true });
      });
    });

    containerEl.querySelectorAll('[data-inspect-book]').forEach((btn) => {
      btn.addEventListener('click', () => openDossier(btn.dataset.inspectBook));
    });

    containerEl.querySelectorAll('[data-shelf-toggle]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleShelf(btn.dataset.shelfToggle);
      });
    });

    window.VellumCovers?.observeCovers(containerEl, findBookById);
  }

  function getSimilarBooks(seedBook, limit = 8) {
    if (!seedBook) return [];
    const pool = [...NOVELS];
    for (const apiBook of apiBooksMap.values()) {
      if (!pool.some((b) => b.id === apiBook.id)) pool.push(apiBook);
    }
    const seedThemes = new Set((seedBook.themes || []).map((t) => t.toLowerCase()));

    const scored = pool
      .filter((b) => b.id !== seedBook.id)
      .map((b) => {
        let score = 0;
        if (b.genre === seedBook.genre) score += 5;
        if (b.author && seedBook.author && b.author.toLowerCase() === seedBook.author.toLowerCase()) score += 3;
        (b.themes || []).forEach((t) => {
          if (seedThemes.has(t.toLowerCase())) score += 2;
        });
        return { book: b, score };
      })
      .sort((a, b) => b.score - a.score);

    const matched = scored.filter((x) => x.score > 0).slice(0, limit).map((x) => x.book);
    if (matched.length < 6) {
      const seen = new Set(matched.map((b) => b.id));
      for (const item of scored) {
        if (!seen.has(item.book.id)) {
          matched.push(item.book);
          seen.add(item.book.id);
        }
        if (matched.length >= Math.min(6, limit)) break;
      }
    }
    return matched;
  }

  function renderRecommendations() {
    if (!els.recommendationsSection) return;
    if (currentView !== 'library') {
      els.recommendationsSection.hidden = true;
      return;
    }

    // Pick seed book from most recently read, or shelf, or current spotlight
    const progEntries = Object.entries(state.progress || {})
      .sort((a, b) => (b[1].lastReadAt || 0) - (a[1].lastReadAt || 0));
    let seedBook = progEntries.length ? findBookById(progEntries[0][0]) : null;
    let isPersonalized = Boolean(seedBook);
    if (!seedBook && state.shelf?.length) {
      seedBook = findBookById(state.shelf[0]);
      isPersonalized = Boolean(seedBook);
    }
    if (!seedBook) {
      seedBook = NOVELS[spotlightIndex % NOVELS.length];
    }

    const recs = getSimilarBooks(seedBook, 8);
    if (!recs.length) {
      els.recommendationsSection.hidden = true;
      return;
    }

    els.recommendationsSection.hidden = false;
    els.recommendationsTitle.textContent = isPersonalized
      ? `Because You Read “${seedBook.title}”`
      : `More in ${seedBook.genre}`;
    els.recommendationsSub.textContent = `Similar genre & themes · ${seedBook.genre}`;
    els.recommendationsRail.innerHTML = recs.map(renderBookCardHtml).join('');
    wireBookCardActions(els.recommendationsRail);
  }

  function setActiveView(viewName) {
    currentView = viewName;
    lastBrowseView = viewName;
    els.navLibraryBtn.classList.toggle('active', viewName === 'library');
    els.navStacksBtn.classList.toggle('active', viewName === 'stacks');
    els.navShelfBtn.classList.toggle('active', viewName === 'shelf');
    els.navCommonplaceBtn.classList.toggle('active', viewName === 'commonplace');

    els.heroSection.hidden = viewName !== 'library';
    els.catalogSection.hidden = viewName === 'stacks' || viewName === 'commonplace';
    els.openStacksSection.hidden = viewName === 'shelf' || viewName === 'commonplace';
    els.commonplaceSection.hidden = viewName !== 'commonplace';
    els.openStacksSection.classList.toggle('is-standalone', viewName === 'stacks');
    els.browseAllStacksBtn.hidden = viewName === 'stacks';

    renderContinueSection();
    renderRecommendations();
    if (viewName === 'library' || viewName === 'shelf') renderCatalog();
    if (viewName === 'library' || viewName === 'stacks') renderStacksGrid();
    if (viewName === 'commonplace') renderCommonplaceBook();
  }

  function renderCatalog() {
    const isShelf = currentView === 'shelf';
    els.catalogHeading.textContent = isShelf ? 'My Personal Shelf' : 'Curated Folio Editions';
    els.catalogSubheading.textContent = isShelf
      ? 'Novels saved from both Curated Editions and the Open Stacks Archive.'
      : `${NOVELS.length} curated & imported English novels, typeset for unhurried reading.`;

    const books = getFilteredNovels();

    if (books.length === 0) {
      els.novelsGrid.innerHTML = '';
      els.emptyState.hidden = false;
      if (isShelf && state.shelf.length === 0) {
        els.emptyTitle.textContent = 'Your shelf is waiting';
        els.emptyDesc.textContent = 'Click the bookmark ribbon on any novel in the Library or Open Stacks to save it here.';
      } else {
        els.emptyTitle.textContent = 'No matching editions found';
        els.emptyDesc.textContent = 'Try clearing your search or switching genres to explore the full shelf.';
      }
      return;
    }

    els.emptyState.hidden = true;
    els.novelsGrid.innerHTML = books.map(renderBookCardHtml).join('');
    wireBookCardActions(els.novelsGrid);
  }

  /* ---------- Open Stacks: Free Public Domain Library API (Archive.org / Gutenberg) ---------- */
  function hashCode(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) {
      h = (h * 31 + str.charCodeAt(i)) | 0;
    }
    return Math.abs(h);
  }

  function cleanCreatorName(raw) {
    if (!raw) return 'Classic Author';
    const first = Array.isArray(raw) ? raw[0] : raw;
    // Convert "Austen, Jane, 1775-1817" -> "Jane Austen"
    const cleaned = String(first).replace(/,?\s*\d{4}-(\d{4})?.*$/, '').replace(/\s*\[.*?\]\s*/g, '').trim();
    const parts = cleaned.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length === 2) return `${parts[1]} ${parts[0]}`;
    return cleaned || 'Classic Author';
  }

  function mapArchiveDocToBook(doc) {
    const id = `ia_${doc.identifier}`;
    const existing = apiBooksMap.get(id);
    if (existing) return existing;

    const title = String(doc.title || 'Untitled Classic').trim();
    const author = cleanCreatorName(doc.creator);
    const h = hashCode(doc.identifier || title);
    const palette = COVER_PALETTES[h % COVER_PALETTES.length];
    const motifKeys = Object.keys(MOTIF_SVGS);
    const motif = motifKeys[h % motifKeys.length];

    const rawSubjects = Array.isArray(doc.subject) ? doc.subject : (doc.subject ? [doc.subject] : []);
    const cleanThemes = rawSubjects
      .map((s) => String(s).split('--')[0].trim())
      .filter((s) => s.length > 2 && s.length < 28)
      .slice(0, 4);

    let genre = 'Public Domain Classic';
    const subjLower = rawSubjects.join(' ').toLowerCase();
    if (/mystery|detective|crime|murder/.test(subjLower)) genre = 'Gothic & Mystery';
    else if (/horror|ghost|gothic|vampire/.test(subjLower)) genre = 'Gothic & Mystery';
    else if (/romance|love|marriage|manners/.test(subjLower)) genre = 'Romance & Society';
    else if (/science fiction|utopia|future|mars/.test(subjLower)) genre = 'Adventure & Fantasy';
    else if (/adventure|sea|voyage|pirate|island/.test(subjLower)) genre = 'Adventure & Fantasy';
    else if (/history|historical|war/.test(subjLower)) genre = 'Victorian & Historical';

    const yearMatch = String(doc.date || '').match(/\d{4}/);
    const year = yearMatch ? Number(yearMatch[0]) : '';
    const downloads = Number(doc.downloads || 0);

    const book = {
      id,
      iaId: doc.identifier,
      isApi: true,
      title,
      author,
      year,
      genre,
      themes: cleanThemes.length ? cleanThemes : ['Project Gutenberg', 'English Literature'],
      cover: { ...palette, motif },
      quote: 'Streamed in full from the Project Gutenberg public-domain archive.',
      synopsis: `${title} by ${author}. ${cleanThemes.length ? `Subjects: ${cleanThemes.join(', ')}. ` : ''}${downloads ? `Read ${downloads.toLocaleString()} times in the open archive.` : 'Full-length English edition ready to read.'}`,
      chapters: null
    };

    apiBooksMap.set(id, book);
    return book;
  }

  async function fetchOpenStacksBooks({ reset = false } = {}) {
    if (stacksState.loading) return;
    if (reset) {
      stacksState.page = 1;
      stacksState.items = [];
    }

    stacksState.loading = true;
    stacksState.error = null;
    renderStacksGrid();

    try {
      const baseFilter = 'collection:gutenberg AND mediatype:texts AND (language:eng OR language:English)';
      const topicMap = {
        popular: '(subject:Fiction OR subject:Novels OR subject:"English fiction")',
        Mystery: '(subject:Mystery OR subject:Detective OR subject:"Detective and mystery stories")',
        Horror: '(subject:Horror OR subject:Ghost OR subject:Gothic)',
        Romance: '(subject:Romance OR subject:"Love stories" OR subject:Courtship)',
        Adventure: '(subject:Adventure OR subject:Sea OR subject:Voyages)',
        'Science fiction': '(subject:"Science fiction" OR subject:Fantastic)',
        Historical: '(subject:"Historical fiction" OR subject:History)',
        'Short stories': '(subject:"Short stories" OR subject:Tales)'
      };

      const parts = [baseFilter];
      if (stacksState.query.trim()) {
        const cleanQ = stacksState.query.trim().replace(/["()]/g, '');
        parts.push(`(title:("${cleanQ}") OR creator:("${cleanQ}") OR title:(${cleanQ}) OR creator:(${cleanQ}))`);
      } else {
        parts.push(topicMap[stacksState.topic] || topicMap.popular);
      }

      const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(parts.join(' AND '))}` +
        `&fl[]=identifier,title,creator,date,subject,downloads` +
        `&sort[]=downloads+desc&rows=${stacksState.rows}&page=${stacksState.page}&output=json`;

      const res = await fetch(url);
      if (!res.ok) throw new Error(`Archive API returned ${res.status}`);
      const data = await res.json();
      const docs = data?.response?.docs || [];
      stacksState.numFound = Number(data?.response?.numFound || 0);

      const mapped = docs.map(mapArchiveDocToBook);
      stacksState.items = reset ? mapped : [...stacksState.items, ...mapped];
      if (stacksState.numFound > 0) {
        els.stacksCountBadge.textContent = stacksState.numFound > 999
          ? `${(stacksState.numFound / 1000).toFixed(1)}k`
          : String(stacksState.numFound);
        els.statOpenStacksCount.textContent = `${stacksState.numFound.toLocaleString()}+`;
      }
    } catch (err) {
      stacksState.error = err.message || 'Unable to reach the Archive library right now.';
    } finally {
      stacksState.loading = false;
      renderStacksGrid();
      if (currentView === 'library') renderRecommendations();
    }
  }

  function renderStacksGrid() {
    if (currentView === 'shelf') return;

    const previewLimit = currentView === 'library' ? 8 : stacksState.items.length;
    const visibleItems = stacksState.items.slice(0, previewLimit);

    if (stacksState.loading && visibleItems.length === 0) {
      els.stacksCountLabel.textContent = 'Browsing Open Stacks archive…';
      els.stacksLoadMoreRow.hidden = true;
      els.stacksGrid.innerHTML = Array.from({ length: currentView === 'library' ? 4 : 8 }, () => `
        <div class="skeleton-card" aria-hidden="true">
          <div class="skeleton-block skeleton-cover"></div>
          <div class="skeleton-block skeleton-line"></div>
          <div class="skeleton-block skeleton-line short"></div>
        </div>
      `).join('');
      return;
    }

    if (stacksState.error && visibleItems.length === 0) {
      els.stacksCountLabel.textContent = 'Offline or Archive unavailable';
      els.stacksLoadMoreRow.hidden = true;
      els.stacksGrid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <div class="empty-ornament">❦</div>
          <h3>Could not reach the Open Stacks API</h3>
          <p>${escapeHtml(stacksState.error)} Your 12 Curated Editions remain ready offline.</p>
          <button class="btn-secondary" id="retryStacksBtn">Try Again</button>
        </div>
      `;
      $('retryStacksBtn')?.addEventListener('click', () => fetchOpenStacksBooks({ reset: true }));
      return;
    }

    if (visibleItems.length === 0) {
      els.stacksCountLabel.textContent = '0 books matched';
      els.stacksLoadMoreRow.hidden = true;
      els.stacksGrid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <div class="empty-ornament">❦</div>
          <h3>No classics matched “${escapeHtml(stacksState.query)}”</h3>
          <p>Try searching by last name (e.g. Austen, Dickens, Verne) or switching topic shelves.</p>
        </div>
      `;
      return;
    }

    const totalText = stacksState.numFound ? `${stacksState.numFound.toLocaleString()} public-domain works` : 'Open archive';
    els.stacksCountLabel.textContent = `Showing ${visibleItems.length} of ${totalText}`;
    els.stacksGrid.innerHTML = visibleItems.map(renderBookCardHtml).join('');
    wireBookCardActions(els.stacksGrid);

    const hasMore = currentView === 'stacks' && stacksState.items.length < stacksState.numFound;
    els.stacksLoadMoreRow.hidden = !hasMore;
    els.stacksLoadMoreBtn.disabled = stacksState.loading;
    els.stacksLoadMoreBtn.textContent = stacksState.loading ? 'Loading more editions…' : 'Load More Books from Archive';
  }

  /* ---------- Gutenberg Full-Text Fetcher & Smart Chapter Parser ---------- */
  function parseGutenbergBookText(rawText, bookTitle) {
    let text = rawText.replace(/\r\n?/g, '\n');

    // Strip Project Gutenberg header & footer boilerplate if present
    const startMatch = text.match(/\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i);
    if (startMatch) {
      text = text.slice(startMatch.index + startMatch[0].length);
    }
    const endMatch = text.match(/\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK/i)
      || text.match(/End of (?:the )?Project Gutenberg(?:'s)?/i);
    if (endMatch) {
      text = text.slice(0, endMatch.index);
    }

    // Split into blank-line separated blocks and unwrap hard 72-column line breaks
    const blocks = text
      .split(/\n\s*\n+/)
      .map((blk) => blk.replace(/\n+/g, ' ').replace(/\s{2,}/g, ' ').trim())
      .filter((blk) => blk.length > 0);

    const chapterHeadingRe = /^(?:CHAPTER|Chapter|BOOK|Book|PART|Part|LETTER|Letter|STAVE|Stave|CANTO|Canto|VOLUME|Volume)\s+(?:[IVXLCDM]+|\d+|[A-Z][a-z]+)\b/;
    const romanOnlyRe = /^[IVXLCDM]{1,7}\.?$/;

    const chapters = [];
    let current = { roman: 'OPENING', title: bookTitle, paragraphs: [] };
    let chapterIdx = 0;

    for (let i = 0; i < blocks.length; i++) {
      const blk = blocks[i];
      const isHeading = (blk.length < 95 && chapterHeadingRe.test(blk)) || (blk.length < 10 && romanOnlyRe.test(blk));

      if (isHeading) {
        if (current.paragraphs.length > 1) {
          chapters.push(current);
        }
        chapterIdx += 1;
        // Split "CHAPTER I. The Beginning" into roman label + title if possible
        const colonSplit = blk.match(/^([^.:—-]+)[.:—-]+\s*(.+)$/);
        let roman = `SECTION ${chapterIdx}`;
        let chTitle = blk;
        if (colonSplit && colonSplit[1].length < 24) {
          roman = colonSplit[1].toUpperCase();
          chTitle = colonSplit[2].trim();
        } else if (blk.length < 24) {
          roman = blk.toUpperCase();
          // Check if next block looks like a short chapter subtitle
          const nextBlk = blocks[i + 1];
          if (nextBlk && nextBlk.length < 75 && !/[.!?]$/.test(nextBlk)) {
            chTitle = nextBlk;
            i += 1;
          } else {
            chTitle = `Chapter ${chapterIdx}`;
          }
        }
        current = { roman, title: chTitle, paragraphs: [] };
      } else {
        // Skip early table-of-contents lines if huge gap before real prose
        current.paragraphs.push(blk);
      }
    }

    if (current.paragraphs.length > 0) {
      chapters.push(current);
    }

    // Fallback: if book had no detected headings (or only 1 giant section), chunk cleanly into ~2,200-word sections
    if (chapters.length <= 1) {
      const allParas = chapters[0]?.paragraphs || blocks;
      const chunked = [];
      let bucket = [];
      let words = 0;
      let partNum = 1;
      for (const p of allParas) {
        bucket.push(p);
        words += countWords(p);
        if (words >= 2200) {
          chunked.push({ roman: `PART ${partNum}`, title: `${bookTitle} (Part ${partNum})`, paragraphs: bucket });
          bucket = [];
          words = 0;
          partNum += 1;
        }
      }
      if (bucket.length > 0) {
        chunked.push({ roman: `PART ${partNum}`, title: `${bookTitle} (Part ${partNum})`, paragraphs: bucket });
      }
      return chunked.length ? chunked : [{ roman: 'TEXT', title: bookTitle, paragraphs: ['No readable paragraphs found in this archive file.'] }];
    }

    return chapters;
  }

  async function loadApiBookChapters(book) {
    if (book.chapters && book.chapters.length > 0) return book.chapters;

    const metaRes = await fetch(`https://archive.org/metadata/${encodeURIComponent(book.iaId)}`);
    if (!metaRes.ok) throw new Error('Could not fetch book metadata from Archive.org');
    const meta = await metaRes.json();

    const candidates = (meta.files || []).filter((f) =>
      f.name &&
      f.name.toLowerCase().endsWith('.txt') &&
      !f.name.endsWith('_meta.txt') &&
      !f.name.endsWith('_djvu.txt') &&
      f.format !== 'Metadata'
    );

    candidates.sort((a, b) => {
      const score = (n) => (n.includes('-0.txt') ? 4 : n.includes('-8.txt') ? 3 : n.startsWith('pg') ? 2 : 1);
      return score(b.name) - score(a.name) || (Number(b.size || 0) - Number(a.size || 0));
    });

    if (candidates.length === 0) {
      throw new Error('This archive edition does not include a clean plain-text file.');
    }

    const txtRes = await fetch(`https://archive.org/download/${encodeURIComponent(book.iaId)}/${encodeURIComponent(candidates[0].name)}`);
    if (!txtRes.ok) throw new Error('Could not download full text from Archive.org');
    const rawText = await txtRes.text();

    const parsed = parseGutenbergBookText(rawText, book.title);
    book.chapters = parsed;
    book.chapterCountHint = parsed.length;
    cacheApiBookMeta(book);
    return parsed;
  }

  function toggleShelf(bookId) {
    const book = findBookById(bookId);
    if (book && book.isApi) cacheApiBookMeta(book);

    const idx = state.shelf.indexOf(bookId);
    if (idx === -1) {
      state.shelf.push(bookId);
      showToast('Added to My Shelf');
    } else {
      state.shelf.splice(idx, 1);
      showToast('Removed from My Shelf');
    }
    saveState();
    renderHeaderState();
    if (currentView !== 'stacks') renderCatalog();
    if (currentView !== 'shelf') renderStacksGrid();
  }

  /* ---------- Dossier Modal ---------- */
  function openDossier(bookId) {
    const book = findBookById(bookId);
    if (!book) return;
    const prog = state.progress[book.id] || { completedChapters: [], chapterIndex: 0 };
    const totalWords = getBookWordCount(book);
    const totalMins = totalWords > 0 ? getReadingMinutes(totalWords) : null;
    const chapters = book.chapters || [];

    els.dossierContent.innerHTML = `
      <div>${buildCoverHtml(book)}</div>
      <div>
        <div class="eyebrow"><span class="eyebrow-ornament">❦</span> ${escapeHtml(book.genre)}</div>
        <h2 class="dossier-title" id="dossierTitle">${escapeHtml(book.title)}</h2>
        <p class="dossier-author">by ${escapeHtml(book.author)}${book.year ? ` · ${book.year}` : ''}${totalMins ? ` · ~${totalMins} min read` : ' · Full Public Domain Edition'}</p>
        <div class="dossier-tags">
          ${(book.themes || []).map((t) => `<span class="dossier-tag">${escapeHtml(t)}</span>`).join('')}
        </div>
        <div class="dossier-rating-box">
          <div>
            <strong>Reader Rating:</strong>
            ${(() => {
              const m = window.VellumCovers?.getCoverMeta(book.id);
              return m?.ratingAvg
                ? ` <span class="star-icon" style="color:var(--gold);">★</span> <strong>${m.ratingAvg}</strong>/5 (${m.ratingCount.toLocaleString()} Open Library readers)`
                : ' <span style="color:var(--ink-muted);">No public rating data yet</span>';
            })()}
          </div>
          <div class="star-rating-row" id="dossierStarRow" role="group" aria-label="Your rating">
            <span style="color:var(--ink-muted);margin-right:4px;">Your rating:</span>
            ${[1, 2, 3, 4, 5].map((n) => `<button class="star-btn ${(state.ratings?.[book.id] || 0) >= n ? 'filled' : ''}" data-rate-star="${n}" title="Rate ${n} star${n > 1 ? 's' : ''}">★</button>`).join('')}
          </div>
        </div>
        <blockquote class="hero-quote">“${escapeHtml(book.quote)}”</blockquote>
        <p class="dossier-synopsis">${escapeHtml(book.synopsis)}</p>
        ${chapters.length > 0 ? `
          <h4 class="dossier-chapters-title">Chapters in this Edition</h4>
          <div class="dossier-chapter-list">
            ${chapters.slice(0, 12).map((ch, idx) => {
              const cWords = ch.paragraphs.reduce((s, p) => s + countWords(p), 0);
              const done = (prog.completedChapters || []).includes(idx);
              return `
                <button class="dossier-chap-btn" data-dossier-read="${idx}">
                  <span><strong>${escapeHtml(ch.roman)}</strong> — ${escapeHtml(ch.title)}</span>
                  <span>${done ? '✓ ' : ''}${getReadingMinutes(cWords)}m</span>
                </button>
              `;
            }).join('')}
            ${chapters.length > 12 ? `<p style="font-size:0.8rem;color:var(--ink-muted);margin:6px 0 0;">+ ${chapters.length - 12} more chapters inside the Reader Table of Contents</p>` : ''}
          </div>
        ` : `<p style="font-size:0.86rem;color:var(--ink-muted);margin-bottom:20px;">Full text streams live from Project Gutenberg via Internet Archive when you begin reading.</p>`}
        <div class="hero-cta-row" style="margin-bottom:0">
          <button class="btn-primary" id="dossierStartBtn">${state.progress[book.id] ? 'Continue Reading' : 'Begin Reading'}</button>
          <button class="btn-secondary" id="dossierShelfBtn">${state.shelf.includes(book.id) ? 'Saved on Shelf' : 'Save to Shelf'}</button>
          ${state.progress[book.id] ? `<button class="btn-ghost" id="dossierRestartBtn">Restart from Beginning</button>` : ''}
        </div>
        ${(() => {
          const similar = getSimilarBooks(book, 4);
          if (!similar.length) return '';
          return `
            <div class="dossier-similar">
              <h4 class="dossier-chapters-title">More Like This (${escapeHtml(book.genre)})</h4>
              <div class="dossier-similar-grid">
                ${similar.map((s) => `
                  <button class="dossier-sim-card" data-sim-book="${escapeHtml(s.id)}">
                    <span class="dossier-sim-title">${escapeHtml(s.title)}</span>
                    <span class="dossier-sim-author">${escapeHtml(s.author)}</span>
                  </button>
                `).join('')}
              </div>
            </div>
          `;
        })()}
      </div>
    `;

    els.dossierBackdrop.hidden = false;
    window.VellumCovers?.observeCovers(els.dossierContent, findBookById);

    els.dossierContent.querySelectorAll('[data-sim-book]').forEach((btn) => {
      btn.addEventListener('click', () => openDossier(btn.dataset.simBook));
    });

    els.dossierContent.querySelectorAll('[data-rate-star]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stars = Number(btn.dataset.rateStar);
        setBookRating(book.id, stars);
        els.dossierContent.querySelectorAll('[data-rate-star]').forEach((b) => {
          b.classList.toggle('filled', Number(b.dataset.rateStar) <= stars);
        });
      });
    });

    els.dossierContent.querySelectorAll('[data-dossier-read]').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeDossier();
        openReader(book.id, Number(btn.dataset.dossierRead));
      });
    });

    $('dossierStartBtn').addEventListener('click', () => {
      closeDossier();
      openReader(book.id, null, { resumeSaved: true });
    });

    $('dossierRestartBtn')?.addEventListener('click', () => {
      closeDossier();
      restartBookProgress(book.id);
    });

    $('dossierShelfBtn').addEventListener('click', () => {
      toggleShelf(book.id);
      $('dossierShelfBtn').textContent = state.shelf.includes(book.id) ? 'Saved on Shelf' : 'Save to Shelf';
    });
  }

  function closeDossier() {
    els.dossierBackdrop.hidden = true;
  }

  /* ---------- Reader Sanctuary Engine ---------- */
  let progressDebounceTimer = null;
  let periodicSaveCounter = 0;

  function buildProgressSnapshot(book) {
    if (!book || !book.chapters?.length) return null;
    const prev = state.progress[book.id] || {};
    const layout = getNormalizedLayout();
    const isPaginated = (layout === 'page1' || layout === 'page2') && !bilingualMode;

    let pct = 0;
    if (isPaginated) {
      const endPage = Math.min(totalPages, currentPageIdx + pagesPerView);
      pct = Math.min(100, Math.max(0, Math.round((endPage / totalPages) * 100)));
    } else {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      pct = docHeight > 0 ? Math.min(100, Math.max(0, Math.round((window.scrollY / docHeight) * 100))) : 100;
    }

    const completed = Array.isArray(prev.completedChapters) ? [...prev.completedChapters] : [];
    if (pct >= 88 && !completed.includes(activeChapterIdx)) {
      completed.push(activeChapterIdx);
    }

    return {
      bookId: book.id,
      bookTitle: book.title,
      chapterIndex: activeChapterIdx,
      pageNumber: isPaginated ? (currentPageIdx + 1) : (prev.pageNumber || 1),
      scrollY: isPaginated ? 0 : Math.max(0, Math.round(window.scrollY)),
      scrollPct: pct,
      completedChapters: completed,
      totalChapters: book.chapters.length,
      contentSignature: getBookContentSignature(book),
      lastReadAt: Date.now()
    };
  }

  function flushBookProgress() {
    if (currentView !== 'reader' || !activeBookId) return;
    const book = findBookById(activeBookId);
    const snap = buildProgressSnapshot(book);
    if (!snap) return;
    state.progress[book.id] = snap;
    saveState();
  }

  function debouncedSaveBookProgress() {
    clearTimeout(progressDebounceTimer);
    progressDebounceTimer = setTimeout(() => {
      flushBookProgress();
    }, 280);
  }

  function restoreReadingPosition(book, prog) {
    if (!prog || !book?.chapters?.length) return;
    const sig = getBookContentSignature(book);
    if (prog.contentSignature && prog.contentSignature !== sig) {
      // Chapter structure changed; do not restore outdated scroll/page offset
      return;
    }

    requestAnimationFrame(() => {
      const layout = getNormalizedLayout();
      const isPaginated = (layout === 'page1' || layout === 'page2') && !bilingualMode;
      if (isPaginated && prog.pageNumber > 1) {
        let targetIdx = Math.max(0, prog.pageNumber - 1);
        if (targetIdx >= totalPages) targetIdx = Math.max(0, totalPages - pagesPerView);
        if (pagesPerView === 2 && targetIdx % 2 !== 0) targetIdx = Math.max(0, targetIdx - 1);
        currentPageIdx = targetIdx;
        applyBookPageOffset();
      } else if (!isPaginated && prog.scrollY > 0) {
        window.scrollTo({ top: prog.scrollY, behavior: 'instant' });
        updateScrollMetrics();
      } else if (!isPaginated && prog.scrollPct > 0) {
        const docHeight = document.documentElement.scrollHeight - window.innerHeight;
        if (docHeight > 0) {
          window.scrollTo({ top: Math.round((docHeight * prog.scrollPct) / 100), behavior: 'instant' });
          updateScrollMetrics();
        }
      }
    });
  }

  function restartBookProgress(bookId) {
    const book = findBookById(bookId);
    if (!book) return;
    delete state.progress[bookId];
    saveState();
    showToast(`Restarted “${book.title}” from Chapter I`);
    openReader(bookId, 0, { resumeSaved: false });
  }

  async function openReader(bookId, explicitChapterIdx = null, { resumeSaved = false } = {}) {
    const book = findBookById(bookId);
    if (!book) return;

    activeBookId = bookId;
    currentView = 'reader';
    translatedChapterData = null;
    translatedParagraphOverrides = {};

    els.body.classList.add('in-reader');
    els.libraryView.hidden = true;
    els.readerView.hidden = false;
    els.readerToolbar.classList.remove('is-hidden');
    window.scrollTo({ top: 0, behavior: 'instant' });

    if (book.isApi && (!book.chapters || book.chapters.length === 0)) {
      cacheApiBookMeta(book);
      els.readerBookTitle.textContent = book.title;
      els.readerChapterLabel.textContent = 'Typesetting from Archive…';
      els.chapterRoman.textContent = 'OPEN STACKS EDITION';
      els.chapterTitle.textContent = book.title;
      els.chapterReadTime.textContent = 'Fetching full text';
      els.chapterWordCount.textContent = 'Project Gutenberg';
      els.proseContainer.innerHTML = `
        <div class="reader-loading-state">
          <div class="reader-spinner" aria-hidden="true"></div>
          <p>Retrieving &amp; typesetting <strong>${escapeHtml(book.title)}</strong> from the Internet Archive…</p>
        </div>
      `;
      els.prevChapterBtn.disabled = true;
      els.nextChapterBtn.disabled = true;

      try {
        await loadApiBookChapters(book);
      } catch (err) {
        els.proseContainer.innerHTML = `
          <div class="empty-state">
            <div class="empty-ornament">❦</div>
            <h3>Unable to load this edition</h3>
            <p>${escapeHtml(err.message || 'Network error while fetching book text.')}</p>
            <button class="btn-secondary" id="readerBackOnErrBtn">Return to Library</button>
          </div>
        `;
        $('readerBackOnErrBtn')?.addEventListener('click', exitReader);
        return;
      }
    }

    const savedProg = state.progress[bookId];
    const sig = getBookContentSignature(book);
    const canResume = Boolean(
      savedProg &&
      (explicitChapterIdx === null || resumeSaved) &&
      (!savedProg.contentSignature || savedProg.contentSignature === sig)
    );

    const targetChapterIdx = explicitChapterIdx !== null
      ? explicitChapterIdx
      : (canResume ? (savedProg.chapterIndex || 0) : 0);

    activeChapterIdx = Math.max(0, Math.min(targetChapterIdx, book.chapters.length - 1));

    if (!state.progress[bookId]) {
      state.progress[bookId] = {
        bookId: book.id,
        bookTitle: book.title,
        chapterIndex: activeChapterIdx,
        pageNumber: 1,
        scrollY: 0,
        scrollPct: 0,
        completedChapters: [],
        totalChapters: book.chapters.length,
        contentSignature: sig,
        lastReadAt: Date.now()
      };
      saveState();
    } else if (explicitChapterIdx !== null && explicitChapterIdx !== savedProg.chapterIndex) {
      state.progress[bookId].chapterIndex = activeChapterIdx;
      state.progress[bookId].pageNumber = 1;
      state.progress[bookId].scrollY = 0;
      state.progress[bookId].scrollPct = 0;
      state.progress[bookId].lastReadAt = Date.now();
      saveState();
    }

    renderChapter();
    if (canResume && (explicitChapterIdx === null || explicitChapterIdx === savedProg.chapterIndex)) {
      restoreReadingPosition(book, savedProg);
    }
    startReadingTimer();
  }

  function exitReader() {
    flushBookProgress();
    clearTimeout(progressDebounceTimer);
    stopReadingTimer();
    closeAllPanelsAndDrawers();
    hideSelectionPopover();

    els.body.classList.remove('in-reader');
    els.readerView.hidden = true;
    els.libraryView.hidden = false;

    renderHero();
    renderHeaderState();
    setActiveView(lastBrowseView || 'library');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function applyNotesAndHighlightsToParagraph(html, bookId, chapterIdx) {
    const matching = window.VellumHighlighter
      ? window.VellumHighlighter.getHighlightsForChapter(bookId, chapterIdx)
      : [];
    let result = html;
    matching.forEach((h) => {
      const safeQuote = escapeHtml(h.text);
      if (safeQuote.length > 1 && result.includes(safeQuote)) {
        const markHtml = `<mark class="hl-mark hl-${h.color || 'yellow'}" data-hl-id="${h.id}" data-has-note="${h.note ? 'true' : 'false'}" title="${h.note ? escapeHtml(h.note) : 'Click to edit highlight'}">${safeQuote}</mark>`;
        result = result.replace(safeQuote, markHtml);
      }
    });
    return result;
  }

  function renderChapter() {
    const book = findBookById(activeBookId);
    if (!book) return;
    const ch = book.chapters[activeChapterIdx];
    const isTranslated = currentLang !== 'en';

    const displayTitle = (isTranslated && translatedChapterData?.title) ? translatedChapterData.title : ch.title;
    const displayEpigraph = (isTranslated && translatedChapterData?.epigraph) ? translatedChapterData.epigraph : (ch.epigraph || '');

    els.readerBookTitle.textContent = book.title;
    els.readerChapterLabel.textContent = `${ch.roman} · ${displayTitle}`;
    els.chapterRoman.textContent = ch.roman;
    els.chapterTitle.textContent = displayTitle;

    const words = ch.paragraphs.reduce((sum, p) => sum + countWords(p), 0);
    const mins = getReadingMinutes(words);
    els.chapterReadTime.textContent = `~${mins} min (est.)`;
    els.chapterWordCount.textContent = `${words.toLocaleString()} words`;

    // Translation banner & bilingual state
    els.translationBanner.hidden = !isTranslated;
    els.toggleBilingualBtn.classList.toggle('active', isTranslated && bilingualMode);
    els.readerArticle.classList.toggle('is-bilingual', isTranslated && bilingualMode);
    if (isTranslated) {
      const langName = window.VellumTranslation?.LANGUAGES?.[currentLang]?.native || currentLang;
      const prov = translatedChapterData?.provider || 'Machine Translation';
      els.translationBannerText.textContent = translatedChapterData
        ? `${langName} · ${prov} (Machine-generated; original English preserved)`
        : `${langName} selected · Translate any paragraph or the full chapter (Machine-generated)`;
      els.translateChapterNowBtn.hidden = Boolean(translatedChapterData);
    }

    let html = '';
    if (displayEpigraph) {
      html += `<blockquote class="chapter-epigraph">${formatProseHtml(displayEpigraph)}</blockquote>`;
    }

    html += ch.paragraphs.map((origP, idx) => {
      const cls = idx === 0 ? 'is-opening' : '';
      const origFormatted = applyNotesAndHighlightsToParagraph(formatProseHtml(origP), book.id, activeChapterIdx);
      const transP = isTranslated
        ? (translatedChapterData?.paragraphs?.[idx] || translatedParagraphOverrides[idx]?.text || null)
        : null;

      if (isTranslated && bilingualMode) {
        const langLabel = window.VellumTranslation?.LANGUAGES?.[currentLang]?.native || currentLang;
        return `
          <div class="bilingual-row" data-p-idx="${idx}">
            <div>
              <div class="bilingual-col-label">Original (English)</div>
              <p class="${cls}">${origFormatted}</p>
            </div>
            <div>
              <div class="bilingual-col-label">${escapeHtml(langLabel)} (Machine-generated)</div>
              <p class="${cls}">${transP ? formatProseHtml(transP) : `<span style="color:var(--ink-muted);font-style:italic;">Not yet translated — <button class="banner-link-btn" data-translate-p="${idx}">Translate paragraph</button></span>`}</p>
            </div>
          </div>
        `;
      }

      if (isTranslated && transP) {
        return `<p class="${cls}" data-p-idx="${idx}">${formatProseHtml(transP)}</p>`;
      }

      const inlineTranslateBtn = isTranslated
        ? `<button class="para-translate-btn" data-translate-p="${idx}" title="Translate this paragraph">Translate ¶</button>`
        : '';
      return `<p class="${cls}" data-p-idx="${idx}">${origFormatted}${inlineTranslateBtn}</p>`;
    }).join('');

    els.proseContainer.innerHTML = html;
    els.proseContainer.classList.toggle('focus-mode', focusMode);

    // Wire clickable highlights for color edit / note edit / delete
    els.proseContainer.querySelectorAll('mark.hl-mark[data-hl-id]').forEach((mark) => {
      mark.addEventListener('click', (e) => {
        e.stopPropagation();
        openHighlightEditPopover(mark.dataset.hlId, mark.getBoundingClientRect());
      });
    });

    // Wire per-paragraph translate buttons
    els.proseContainer.querySelectorAll('[data-translate-p]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        translateSingleParagraph(Number(btn.dataset.translateP));
      });
    });

    // Chapter completion footer & Prev/Next buttons
    const hasPrev = activeChapterIdx > 0;
    const hasNext = activeChapterIdx < book.chapters.length - 1;
    els.prevChapterBtn.disabled = !hasPrev;
    els.nextChapterBtn.disabled = !hasNext;
    els.prevChapterName.textContent = hasPrev ? book.chapters[activeChapterIdx - 1].title : 'Beginning of Book';
    els.nextChapterName.textContent = hasNext ? book.chapters[activeChapterIdx + 1].title : 'Finis · End of Edition';
    els.chapterCompletionNote.textContent = hasNext
      ? `End of ${ch.roman} of ${book.chapters.length}`
      : `You have reached the closing page of “${book.title}”.`;

    // Bookmark icon state
    const isBookmarked = (state.bookmarks[book.id] || []).includes(activeChapterIdx);
    els.toggleBookmarkBtn.classList.toggle('active', isBookmarked);

    // Notes badge count for current book
    const bookHighlights = window.VellumHighlighter
      ? window.VellumHighlighter.getHighlightsForBook(book.id)
      : [];
    els.readerNotesCount.hidden = bookHighlights.length === 0;
    els.readerNotesCount.textContent = bookHighlights.length;

    updateScrollMetrics();
    updateTimerStatsDisplay();
    layoutBookPages({ resetPage: true });

    if (pendingJumpQuote) {
      const targetQuote = pendingJumpQuote;
      pendingJumpQuote = null;
      scrollToPassageInChapter(targetQuote);
    }
  }

  function layoutBookPages({ resetPage = false } = {}) {
    if (!els.bookViewport || !els.proseContainer) return;
    const layout = getNormalizedLayout();
    const isPaginated = (layout === 'page1' || layout === 'page2') && !bilingualMode;

    els.readerArticle.classList.toggle('is-page1', layout === 'page1' && !bilingualMode);
    els.readerArticle.classList.toggle('is-page2', layout === 'page2' && !bilingualMode);
    els.bookViewport.classList.toggle('is-paginated', isPaginated);
    els.bookViewport.classList.toggle('is-page2', layout === 'page2' && !bilingualMode);
    els.proseContainer.classList.toggle('is-paginated', isPaginated);
    els.bookPaginationBar.hidden = !isPaginated;

    if (!isPaginated) {
      els.proseContainer.style.columnWidth = '';
      els.proseContainer.style.columnGap = '';
      els.proseContainer.style.transform = '';
      currentPageIdx = 0;
      totalPages = 1;
      updateScrollMetrics();
      return;
    }

    if (resetPage) currentPageIdx = 0;

    pagesPerView = (layout === 'page2' && window.innerWidth > 900) ? 2 : 1;
    const innerW = Math.max(240, (els.bookClip ? els.bookClip.clientWidth : els.bookViewport.clientWidth));
    const gap = pagesPerView === 2 ? 64 : 48;
    const colW = pagesPerView === 2 ? Math.floor((innerW - gap - 4) / 2) : innerW;

    els.proseContainer.style.columnWidth = `${colW}px`;
    els.proseContainer.style.columnGap = `${gap}px`;
    els.proseContainer.style.transform = 'translateX(0px)';

    pageStridePx = pagesPerView === 2 ? (innerW + gap) / 2 : (innerW + gap);
    totalPages = Math.max(1, Math.round((els.proseContainer.scrollWidth + gap) / pageStridePx));
    if (currentPageIdx >= totalPages) currentPageIdx = Math.max(0, totalPages - pagesPerView);
    if (pagesPerView === 2 && currentPageIdx % 2 !== 0) currentPageIdx = Math.max(0, currentPageIdx - 1);

    applyBookPageOffset();
  }

  function applyBookPageOffset() {
    if (!els.bookViewport.classList.contains('is-paginated')) return;
    els.proseContainer.style.transform = `translateX(-${currentPageIdx * pageStridePx}px)`;

    const book = findBookById(activeBookId);
    const endPage = Math.min(totalPages, currentPageIdx + pagesPerView);
    els.bookPageIndicator.textContent = pagesPerView === 2 && endPage > currentPageIdx + 1
      ? `Pages ${currentPageIdx + 1}–${endPage} of ${totalPages}`
      : `Page ${currentPageIdx + 1} of ${totalPages}`;

    const atStart = currentPageIdx <= 0;
    const atEnd = currentPageIdx + pagesPerView >= totalPages;
    els.prevPageBtn.disabled = atStart && activeChapterIdx <= 0;
    els.nextPageBtn.disabled = atEnd && (!book || activeChapterIdx >= book.chapters.length - 1);
    els.prevPageBtn.textContent = atStart && activeChapterIdx > 0 ? '← Prev Chapter' : '← Prev Page';
    els.nextPageBtn.textContent = atEnd && book && activeChapterIdx < book.chapters.length - 1 ? 'Next Chapter →' : 'Next Page →';

    const pct = Math.min(100, Math.max(0, Math.round((endPage / totalPages) * 100)));
    els.readingProgressFill.style.width = `${pct}%`;
    els.statusScrollPct.textContent = `${pct}%`;
    flushBookProgress();
  }

  function turnBookPage(direction) {
    if (!els.bookViewport.classList.contains('is-paginated')) return;
    const book = findBookById(activeBookId);
    if (direction > 0) {
      if (currentPageIdx + pagesPerView < totalPages) {
        currentPageIdx += pagesPerView;
        applyBookPageOffset();
      } else if (book && activeChapterIdx < book.chapters.length - 1) {
        goToChapter(activeChapterIdx + 1);
      }
    } else if (direction < 0) {
      if (currentPageIdx > 0) {
        currentPageIdx = Math.max(0, currentPageIdx - pagesPerView);
        applyBookPageOffset();
      } else if (activeChapterIdx > 0) {
        goToChapter(activeChapterIdx - 1);
      }
    }
  }

  function goToChapter(idx) {
    const book = findBookById(activeBookId);
    if (!book || idx < 0 || idx >= book.chapters.length) return;
    activeChapterIdx = idx;
    translatedChapterData = null;
    translatedParagraphOverrides = {};
    currentPageIdx = 0;
    const prev = state.progress[book.id] || {};
    state.progress[book.id] = {
      ...prev,
      bookId: book.id,
      bookTitle: book.title,
      chapterIndex: idx,
      pageNumber: 1,
      scrollY: 0,
      scrollPct: 0,
      totalChapters: book.chapters.length,
      contentSignature: getBookContentSignature(book),
      lastReadAt: Date.now()
    };
    saveState();
    renderChapter();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateScrollMetrics() {
    if (currentView !== 'reader') return;
    const book = findBookById(activeBookId);
    if (!book || !book.chapters || !book.chapters.length) return;

    const scrollTop = window.scrollY;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docHeight > 0 ? Math.min(100, Math.max(0, Math.round((scrollTop / docHeight) * 100))) : 100;

    els.readingProgressFill.style.width = `${pct}%`;
    els.statusChapterPos.textContent = `Ch. ${activeChapterIdx + 1} / ${book.chapters.length}`;
    els.statusScrollPct.textContent = `${pct}%`;

    const ch = book.chapters[activeChapterIdx];
    const chWords = ch.paragraphs.reduce((s, p) => s + countWords(p), 0);
    const totalMins = getReadingMinutes(chWords);
    const minsLeft = Math.max(0, Math.ceil((totalMins * (100 - pct)) / 100));
    els.statusTimeLeft.textContent = minsLeft === 0 ? 'End of chapter' : `~${minsLeft} min left (est.)`;
    if (els.timerEstRemaining) {
      els.timerEstRemaining.textContent = minsLeft === 0 ? '0 min' : `~${minsLeft} min (est.)`;
    }

    // Debounced automatic reading position save
    debouncedSaveBookProgress();

    // Auto-hide reader toolbar on scroll down
    if (scrollTop > 120 && scrollTop > lastScrollY + 6) {
      els.readerToolbar.classList.add('is-hidden');
      closeFloatingPanels();
    } else if (scrollTop < lastScrollY - 6 || scrollTop < 90) {
      els.readerToolbar.classList.remove('is-hidden');
    }
    lastScrollY = scrollTop;

    // Focus Mode: spotlight paragraph near viewport center
    if (focusMode) {
      updateFocusedParagraph();
    }
  }

  function updateFocusedParagraph() {
    const paragraphs = els.proseContainer.querySelectorAll('p');
    const midY = window.innerHeight * 0.42;
    let closest = null;
    let minDist = Infinity;
    paragraphs.forEach((p) => {
      const rect = p.getBoundingClientRect();
      const center = rect.top + rect.height / 2;
      const dist = Math.abs(center - midY);
      if (dist < minDist) {
        minDist = dist;
        closest = p;
      }
      p.classList.remove('is-focused');
    });
    if (closest) closest.classList.add('is-focused');
  }

  function startReadingTimer() {
    stopReadingTimer();
    periodicSaveCounter = 0;
    readingTimerInterval = setInterval(() => {
      if (currentView === 'reader' && !document.hidden) {
        state.totalSecondsRead += 5;
        periodicSaveCounter += 1;
        if (periodicSaveCounter % 3 === 0) {
          flushBookProgress();
        } else {
          saveState();
        }
      }
    }, 5000);
  }

  function stopReadingTimer() {
    if (readingTimerInterval) {
      clearInterval(readingTimerInterval);
      readingTimerInterval = null;
    }
  }

  /* ---------- TOC & Notes Drawers ---------- */
  function openTocDrawer() {
    const book = findBookById(activeBookId);
    if (!book) return;
    closeFloatingPanels();
    els.notesDrawer.hidden = true;

    const prog = state.progress[book.id] || { completedChapters: [] };
    els.tocBookTitle.textContent = book.title;
    els.tocProgressSummary.textContent = `${prog.completedChapters.length} of ${book.chapters.length} chapters completed`;

    els.tocList.innerHTML = book.chapters.map((ch, idx) => {
      const words = ch.paragraphs.reduce((s, p) => s + countWords(p), 0);
      const isCurrent = idx === activeChapterIdx;
      const isDone = prog.completedChapters.includes(idx);
      const isBmk = (state.bookmarks[book.id] || []).includes(idx);
      return `
        <li>
          <button class="toc-item-btn ${isCurrent ? 'current' : ''}" data-toc-idx="${idx}">
            <div>
              <span class="toc-chap-title">${escapeHtml(ch.roman)}: ${escapeHtml(ch.title)}</span>
              <span class="toc-chap-sub">${getReadingMinutes(words)} min read ${isBmk ? '· Bookmarked' : ''}</span>
            </div>
            <span>${isDone ? '✓' : (isCurrent ? '●' : '')}</span>
          </button>
        </li>
      `;
    }).join('');

    els.tocList.querySelectorAll('[data-toc-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeAllPanelsAndDrawers();
        goToChapter(Number(btn.dataset.tocIdx));
      });
    });

    els.drawerBackdrop.hidden = false;
    els.tocDrawer.hidden = false;
  }

  function openNotesDrawer() {
    const book = findBookById(activeBookId);
    if (!book) return;
    closeFloatingPanels();
    els.tocDrawer.hidden = true;

    const bookHighlights = window.VellumHighlighter
      ? window.VellumHighlighter.getHighlightsForBook(book.id)
      : [];
    if (bookHighlights.length === 0) {
      els.notesList.innerHTML = `
        <div class="empty-state" style="padding:36px 16px;">
          <div class="empty-ornament">❦</div>
          <h3 style="font-size:1.3rem;">No highlights or notes yet</h3>
          <p style="font-size:0.85rem;">Select any sentence while reading to highlight it, save a quotation, or add a note.</p>
        </div>
      `;
    } else {
      els.notesList.innerHTML = bookHighlights.map((h) => {
        const ch = book.chapters[h.chapterIdx];
        const colorLabel = window.VellumHighlighter.COLORS[h.color]?.label || h.color;
        return `
          <div class="note-card">
            <div class="note-card-top">
              <span>${ch ? escapeHtml(ch.roman) : 'Chapter'} · <span class="cp-color-pill ${h.color}">${escapeHtml(colorLabel)}</span></span>
              <button class="note-delete-btn" data-delete-note="${h.id}">Remove</button>
            </div>
            <blockquote class="note-quote" data-jump-hl="${h.id}" style="cursor:pointer;" title="Jump to passage">“${escapeHtml(h.text)}”</blockquote>
            ${h.note ? `<p class="note-body">${escapeHtml(h.note)}</p>` : ''}
          </div>
        `;
      }).join('');

      els.notesList.querySelectorAll('[data-jump-hl]').forEach((el) => {
        el.addEventListener('click', () => {
          const item = bookHighlights.find((h) => h.id === el.dataset.jumpHl);
          if (!item) return;
          closeAllPanelsAndDrawers();
          jumpToPassage(item.bookId, item.chapterIdx, item.text);
        });
      });

      els.notesList.querySelectorAll('[data-delete-note]').forEach((btn) => {
        btn.addEventListener('click', () => {
          window.VellumHighlighter.deleteHighlight(btn.dataset.deleteNote);
          openNotesDrawer();
          renderChapter();
          renderHeaderState();
          showToast('Highlight removed');
        });
      });
    }

    els.drawerBackdrop.hidden = false;
    els.notesDrawer.hidden = false;
  }

  function closeFloatingPanels() {
    els.typographyPanel.hidden = true;
    els.timerPanel.hidden = true;
    els.ambientPanel.hidden = true;
    els.toggleTypographyBtn.classList.remove('active');
    els.toggleTimerBtn.classList.remove('active');
    els.toggleAmbientBtn.classList.remove('active');
  }

  function closeAllPanelsAndDrawers() {
    closeFloatingPanels();
    hideHighlightEditPopover();
    els.tocDrawer.hidden = true;
    els.notesDrawer.hidden = true;
    els.drawerBackdrop.hidden = true;
  }

  /* ---------- Multilingual Translation Helpers ---------- */
  async function setReaderLanguage(lang) {
    if (!window.VellumTranslation?.LANGUAGES[lang]) return;
    currentLang = lang;
    els.langSelector.querySelectorAll('.lang-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.lang === lang);
    });
    translatedChapterData = null;
    translatedParagraphOverrides = {};
    if (lang === 'en') bilingualMode = false;
    els.toggleBilingualBtn.classList.toggle('active', bilingualMode);
    renderChapter();
  }

  async function translateSingleParagraph(pIdx) {
    const book = findBookById(activeBookId);
    const ch = book?.chapters?.[activeChapterIdx];
    const origText = ch?.paragraphs?.[pIdx];
    if (!origText || currentLang === 'en') return;

    showToast('Translating paragraph…');
    try {
      const res = await window.VellumTranslation.translateParagraph({
        bookId: book.id,
        chapterIdx: activeChapterIdx,
        pIdx,
        sourceText: origText,
        targetLang: currentLang
      });
      translatedParagraphOverrides[pIdx] = { text: res.text, provider: res.provider };
      renderChapter();
      showToast(res.fromCache ? 'Loaded cached translation' : 'Paragraph translated (machine-generated)');
    } catch (err) {
      showToast(`Translation unavailable: ${err.message}`);
    }
  }

  async function translateCurrentChapter() {
    const book = findBookById(activeBookId);
    const ch = book?.chapters?.[activeChapterIdx];
    if (!ch || currentLang === 'en') return;

    els.translateChapterNowBtn.disabled = true;
    els.translateChapterNowBtn.textContent = 'Translating chapter…';
    try {
      const res = await window.VellumTranslation.translateChapter({
        bookId: book.id,
        chapterIdx: activeChapterIdx,
        chapter: ch,
        targetLang: currentLang,
        onProgress: (done, total) => {
          els.translateChapterNowBtn.textContent = `Translating (${done}/${total})…`;
        }
      });
      translatedChapterData = res;
      renderChapter();
      showToast(res.fromCache ? 'Loaded cached chapter translation' : 'Chapter translated (machine-generated)');
    } catch (err) {
      showToast(`Chapter translation failed: ${err.message}`);
    } finally {
      els.translateChapterNowBtn.disabled = false;
      els.translateChapterNowBtn.textContent = 'Translate Full Chapter';
    }
  }

  async function translateSelectedText(text) {
    const targetLang = currentLang === 'en' ? 'hi' : currentLang;
    const langInfo = window.VellumTranslation.LANGUAGES[targetLang];
    els.translationModalMeta.textContent = `English → ${langInfo.native} · Machine-generated translation`;
    els.translationModalSource.textContent = `“${text}”`;
    els.translationModalResult.textContent = 'Translating…';
    els.translationModalBackdrop.hidden = false;

    try {
      const res = await window.VellumTranslation.translateSelection({
        bookId: activeBookId || 'selection',
        chapterIdx: activeChapterIdx,
        selectedText: text,
        targetLang
      });
      els.translationModalResult.textContent = res.text;
    } catch (err) {
      els.translationModalResult.textContent = `Translation failed: ${err.message}`;
    }
  }

  /* ---------- Reading Timer & Session Summary Helpers ---------- */
  function updateTimerStatsDisplay() {
    if (!window.VellumTimer) return;
    const ts = window.VellumTimer.getState();
    const displayStr = window.VellumTimer.formatDuration(window.VellumTimer.getDisplayMs());
    if (els.timerClockFace) els.timerClockFace.textContent = displayStr;
    if (els.toolbarTimerLabel) {
      els.toolbarTimerLabel.textContent = (ts.running || ts.accumulatedMs > 0) ? displayStr : 'Timer';
    }
    if (els.toggleTimerBtn) {
      els.toggleTimerBtn.classList.toggle('active', ts.running);
    }
    if (els.timerStartPauseBtn) {
      els.timerStartPauseBtn.textContent = ts.running ? 'Pause' : (ts.accumulatedMs > 0 ? 'Resume' : 'Start');
    }
    if (els.countdownPresetsGroup) {
      els.countdownPresetsGroup.hidden = ts.mode !== 'countdown';
    }
    els.timerModeStopwatchBtn?.classList.toggle('active', ts.mode === 'stopwatch');
    els.timerModeCountdownBtn?.classList.toggle('active', ts.mode === 'countdown');
    if (els.wpmRange) {
      els.wpmRange.value = ts.wpm;
      els.wpmVal.textContent = `${ts.wpm} WPM`;
    }

    const book = findBookById(activeBookId);
    const ch = book?.chapters?.[activeChapterIdx];
    if (ch) {
      const chWords = ch.paragraphs.reduce((s, p) => s + countWords(p), 0);
      els.timerEstChapter.textContent = `~${getReadingMinutes(chWords)} min (est.)`;
    }
    if (activeBookId && els.timerBookTotal) {
      els.timerBookTotal.textContent = window.VellumTimer.formatDuration(window.VellumTimer.getBookTotalTimeMs(activeBookId));
    }
  }

  function showSessionSummaryModal(summary) {
    const timeStr = window.VellumTimer.formatDuration(summary.durationMs);
    const progressStr = summary.scrollPct !== null ? `${summary.scrollPct}% of chapter` : '—';
    const wordsStr = summary.wordsRead !== null ? `${summary.wordsRead.toLocaleString()} words` : 'Not tracked';
    els.sessionSummaryBody.innerHTML = `
      <div class="summary-stat-card"><span>Time Spent</span><strong>${timeStr}</strong></div>
      <div class="summary-stat-card"><span>Chapter Progress</span><strong>${progressStr}</strong></div>
      <div class="summary-stat-card"><span>Book</span><strong style="font-size:1.05rem;">${escapeHtml(summary.bookTitle)}</strong></div>
      <div class="summary-stat-card"><span>Words Read</span><strong style="font-size:1.05rem;">${wordsStr}</strong></div>
    `;
    els.sessionSummaryBackdrop.hidden = false;
  }

  /* ---------- Highlighter Studio, Edit Popover & Commonplace Book ---------- */
  function openHighlightEditPopover(hlId, rect) {
    activeHighlightEditId = hlId;
    hideSelectionPopover();
    const left = Math.max(130, Math.min(window.innerWidth - 130, rect.left + rect.width / 2));
    const top = Math.max(60, rect.top - 10);
    els.highlightEditPopover.style.left = `${left}px`;
    els.highlightEditPopover.style.top = `${top}px`;
    els.highlightEditPopover.hidden = false;
  }

  function hideHighlightEditPopover() {
    els.highlightEditPopover.hidden = true;
    activeHighlightEditId = null;
  }

  function scrollToPassageInChapter(quoteText) {
    const marks = els.proseContainer.querySelectorAll('mark.hl-mark');
    for (const m of marks) {
      if (m.textContent.includes(quoteText.slice(0, 32))) {
        m.scrollIntoView({ behavior: 'smooth', block: 'center' });
        m.classList.add('hl-pulse');
        setTimeout(() => m.classList.remove('hl-pulse'), 2200);
        return;
      }
    }
    const paragraphs = els.proseContainer.querySelectorAll('p');
    for (const p of paragraphs) {
      if (p.textContent.includes(quoteText.slice(0, 32))) {
        p.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }
  }

  async function jumpToPassage(bookId, chapterIdx, quoteText = '') {
    pendingJumpQuote = quoteText || null;
    await openReader(bookId, chapterIdx);
  }

  function renderCommonplaceBook() {
    if (!window.VellumHighlighter) return;
    const studio = window.VellumHighlighter.getStudio();
    const q = (els.cpSearchInput.value || '').trim().toLowerCase();
    const bookFilter = els.cpBookFilter.value || 'all';
    const colorFilter = els.cpColorFilter.value || 'all';
    const sortDir = els.cpSortSelect.value || 'newest';

    // Populate book filter options dynamically from all saved items
    const bookMap = new Map();
    [...studio.highlights, ...studio.quotations, ...studio.vocabulary].forEach((x) => {
      if (x.bookId) bookMap.set(x.bookId, x.bookTitle || x.bookId);
    });
    Object.keys(state.bookmarks || {}).forEach((bid) => {
      if ((state.bookmarks[bid] || []).length) {
        const b = findBookById(bid);
        if (b) bookMap.set(bid, b.title);
      }
    });
    const prevVal = els.cpBookFilter.value;
    els.cpBookFilter.innerHTML = `<option value="all">All Books</option>` +
      [...bookMap.entries()].map(([id, title]) => `<option value="${escapeHtml(id)}">${escapeHtml(title)}</option>`).join('');
    if ([...bookMap.keys()].includes(prevVal)) els.cpBookFilter.value = prevVal;

    els.cpColorFilter.hidden = !(cpActiveTab === 'highlights' || cpActiveTab === 'notes');

    let html = '';
    const sortFn = (a, b) => sortDir === 'oldest' ? (a.createdAt - b.createdAt) : (b.createdAt - a.createdAt);

    if (cpActiveTab === 'highlights' || cpActiveTab === 'notes') {
      let items = studio.highlights.filter((h) => cpActiveTab === 'notes' ? Boolean(h.note) : true);
      if (bookFilter !== 'all') items = items.filter((h) => h.bookId === bookFilter);
      if (colorFilter !== 'all') items = items.filter((h) => h.color === colorFilter);
      if (q) items = items.filter((h) => h.text.toLowerCase().includes(q) || (h.note || '').toLowerCase().includes(q) || h.bookTitle.toLowerCase().includes(q));
      items.sort(sortFn);

      if (!items.length) {
        html = `<div class="empty-state" style="grid-column:1/-1;"><div class="empty-ornament">❦</div><h3>No matching ${cpActiveTab === 'notes' ? 'personal notes' : 'highlights'}</h3><p>Select text while reading to highlight or attach a note.</p></div>`;
      } else {
        html = items.map((h) => {
          const colorInfo = window.VellumHighlighter.COLORS[h.color] || window.VellumHighlighter.COLORS.yellow;
          return `
            <article class="cp-card">
              <div class="cp-card-head">
                <span>${escapeHtml(h.bookTitle)} · ${escapeHtml(h.chapterLabel)}</span>
                <span class="cp-color-pill ${h.color}">${escapeHtml(colorInfo.label)}</span>
              </div>
              <blockquote class="note-quote">“${escapeHtml(h.text)}”</blockquote>
              ${h.note ? `<p class="note-body">${escapeHtml(h.note)}</p>` : ''}
              <div class="cp-card-actions">
                <button class="card-read-link" data-cp-jump="${h.bookId}" data-cp-ch="${h.chapterIdx}" data-cp-quote="${escapeHtml(h.text)}">Open Passage</button>
                <button class="card-info-link" data-cp-edit-hl="${h.id}">Edit Note</button>
                <button class="card-info-link" data-cp-del-hl="${h.id}">Delete</button>
              </div>
            </article>
          `;
        }).join('');
      }
    } else if (cpActiveTab === 'quotations') {
      let items = [...studio.quotations];
      if (bookFilter !== 'all') items = items.filter((x) => x.bookId === bookFilter);
      if (q) items = items.filter((x) => x.text.toLowerCase().includes(q) || x.bookTitle.toLowerCase().includes(q));
      items.sort(sortFn);

      if (!items.length) {
        html = `<div class="empty-state" style="grid-column:1/-1;"><div class="empty-ornament">❦</div><h3>No saved quotations yet</h3><p>Select a passage in any book and click <strong>Quote</strong> to collect favourite lines here.</p></div>`;
      } else {
        html = items.map((qt) => `
          <article class="cp-card">
            <div class="cp-card-head">
              <span>${escapeHtml(qt.bookTitle)}${qt.author ? ` · ${escapeHtml(qt.author)}` : ''}</span>
              <span>${escapeHtml(qt.locationLabel)}</span>
            </div>
            <blockquote class="note-quote">“${escapeHtml(qt.text)}”</blockquote>
            <div class="cp-card-actions">
              <button class="card-read-link" data-cp-jump="${qt.bookId}" data-cp-ch="${qt.chapterIdx}" data-cp-quote="${escapeHtml(qt.text)}">Open Passage</button>
              <button class="card-info-link" data-cp-copy-qt="${escapeHtml(qt.text)} — ${escapeHtml(qt.bookTitle)}">Copy</button>
              <button class="card-info-link" data-cp-del-qt="${qt.id}">Delete</button>
            </div>
          </article>
        `).join('');
      }
    } else if (cpActiveTab === 'vocabulary') {
      let items = [...studio.vocabulary];
      if (bookFilter !== 'all') items = items.filter((v) => v.bookId === bookFilter);
      if (q) items = items.filter((v) => v.word.toLowerCase().includes(q) || (v.definition || '').toLowerCase().includes(q) || (v.personalMeaning || '').toLowerCase().includes(q));
      items.sort(sortFn);

      if (!items.length) {
        html = `<div class="empty-state" style="grid-column:1/-1;"><div class="empty-ornament">❦</div><h3>Vocabulary notebook is empty</h3><p>Select any unfamiliar word while reading and click <strong>Vocab</strong> to save it.</p></div>`;
      } else {
        html = items.map((v) => `
          <article class="cp-card">
            <div class="cp-card-head">
              <span>${escapeHtml(v.bookTitle)} · ${escapeHtml(v.chapterLabel)}</span>
            </div>
            <div class="vocab-word-head" style="font-size:1.45rem;margin-bottom:2px;">${escapeHtml(v.word)}</div>
            ${v.definition ? `<p class="note-body"><strong>Definition:</strong> ${escapeHtml(v.definition)}</p>` : ''}
            ${v.personalMeaning ? `<p class="note-body"><strong>Note:</strong> ${escapeHtml(v.personalMeaning)}</p>` : ''}
            ${v.sentence ? `<blockquote class="note-quote">“${escapeHtml(v.sentence)}”</blockquote>` : ''}
            <div class="cp-card-actions">
              <button class="card-read-link" data-cp-jump="${v.bookId}" data-cp-ch="${v.chapterIdx}" data-cp-quote="${escapeHtml(v.sentence || v.word)}">Open Context</button>
              <button class="card-info-link" data-cp-del-voc="${v.id}">Delete</button>
            </div>
          </article>
        `).join('');
      }
    } else if (cpActiveTab === 'bookmarks') {
      const bmkRows = [];
      Object.entries(state.bookmarks || {}).forEach(([bid, chArr]) => {
        if (bookFilter !== 'all' && bid !== bookFilter) return;
        const b = findBookById(bid);
        if (!b) return;
        (chArr || []).forEach((chIdx) => {
          const ch = b.chapters?.[chIdx];
          const label = ch ? `${ch.roman}: ${ch.title}` : `Chapter ${chIdx + 1}`;
          if (q && !b.title.toLowerCase().includes(q) && !label.toLowerCase().includes(q)) return;
          bmkRows.push({ bookId: bid, bookTitle: b.title, author: b.author, chapterIdx: chIdx, label });
        });
      });

      if (!bmkRows.length) {
        html = `<div class="empty-state" style="grid-column:1/-1;"><div class="empty-ornament">❦</div><h3>No bookmarks saved</h3><p>Use the bookmark icon in the reader toolbar to mark chapters.</p></div>`;
      } else {
        html = bmkRows.map((b) => `
          <article class="cp-card">
            <div class="cp-card-head">
              <span>${escapeHtml(b.bookTitle)}</span>
              <span>Bookmark</span>
            </div>
            <h3 class="card-title" style="margin:0;">${escapeHtml(b.label)}</h3>
            <div class="cp-card-actions">
              <button class="card-read-link" data-cp-jump="${b.bookId}" data-cp-ch="${b.chapterIdx}" data-cp-quote="">Resume Chapter</button>
              <button class="card-info-link" data-cp-del-bmk="${b.bookId}::${b.chapterIdx}">Remove</button>
            </div>
          </article>
        `).join('');
      }
    }

    els.commonplaceList.innerHTML = html;

    els.commonplaceList.querySelectorAll('[data-cp-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        jumpToPassage(btn.dataset.cpJump, Number(btn.dataset.cpCh), btn.dataset.cpQuote || '');
      });
    });

    els.commonplaceList.querySelectorAll('[data-cp-edit-hl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hl = studio.highlights.find((x) => x.id === btn.dataset.cpEditHl);
        if (!hl) return;
        editingNoteHighlightId = hl.id;
        els.noteModalExcerpt.textContent = `“${hl.text}”`;
        els.noteModalTextarea.value = hl.note || '';
        els.noteModalBackdrop.hidden = false;
        els.noteModalTextarea.focus();
      });
    });

    els.commonplaceList.querySelectorAll('[data-cp-del-hl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.VellumHighlighter.deleteHighlight(btn.dataset.cpDelHl);
        renderCommonplaceBook();
        renderHeaderState();
        showToast('Highlight deleted');
      });
    });

    els.commonplaceList.querySelectorAll('[data-cp-copy-qt]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(btn.dataset.cpCopyQt);
          showToast('Quotation copied');
        } catch {
          showToast('Copy unavailable');
        }
      });
    });

    els.commonplaceList.querySelectorAll('[data-cp-del-qt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.VellumHighlighter.deleteQuotation(btn.dataset.cpDelQt);
        renderCommonplaceBook();
        renderHeaderState();
        showToast('Quotation removed');
      });
    });

    els.commonplaceList.querySelectorAll('[data-cp-del-voc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.VellumHighlighter.deleteVocabulary(btn.dataset.cpDelVoc);
        renderCommonplaceBook();
        renderHeaderState();
        showToast('Vocabulary word removed');
      });
    });

    els.commonplaceList.querySelectorAll('[data-cp-del-bmk]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [bid, cidx] = btn.dataset.cpDelBmk.split('::');
        state.bookmarks[bid] = (state.bookmarks[bid] || []).filter((x) => x !== Number(cidx));
        saveState();
        renderCommonplaceBook();
        renderHeaderState();
        showToast('Bookmark removed');
      });
    });
  }

  /* ---------- Text Selection, Highlighting & Vocabulary ---------- */
  function handleTextSelection() {
    if (currentView !== 'reader') return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      hideSelectionPopover();
      return;
    }

    const text = sel.toString().trim();
    if (text.length < 2 || !els.proseContainer.contains(sel.anchorNode)) {
      hideSelectionPopover();
      return;
    }

    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    let sentence = text;
    const pEl = sel.anchorNode?.parentElement?.closest('p');
    if (pEl) {
      const pText = pEl.textContent || '';
      const firstWord = text.split(/\s+/)[0];
      const matchSent = pText.split(/(?<=[.!?])\s+/).find((s) => s.includes(firstWord));
      if (matchSent) sentence = matchSent.trim();
    }
    pendingSelection = { text, sentence };

    const left = Math.max(165, Math.min(window.innerWidth - 165, rect.left + rect.width / 2));
    const top = Math.max(60, rect.top - 10);
    els.selectionPopover.style.left = `${left}px`;
    els.selectionPopover.style.top = `${top}px`;
    els.selectionPopover.hidden = false;
  }

  function hideSelectionPopover() {
    els.selectionPopover.hidden = true;
  }

  function saveHighlightOrNote(color = 'yellow', noteText = '') {
    if (!pendingSelection || !activeBookId || !window.VellumHighlighter) return;
    const book = findBookById(activeBookId);
    if (!book) return;
    window.VellumHighlighter.addHighlight({
      book,
      chapterIdx: activeChapterIdx,
      text: pendingSelection.text,
      color,
      note: noteText
    });
    window.getSelection()?.removeAllRanges();
    hideSelectionPopover();
    renderChapter();
    renderHeaderState();
    showToast(noteText ? 'Margin note saved' : 'Passage highlighted');
  }

  async function openVocabModalFromSelection() {
    if (!pendingSelection || !activeBookId) return;
    const word = pendingSelection.text.split(/\s+/)[0].replace(/[^a-zA-Z'-]/g, '');
    if (!word) {
      showToast('Select a word to add to Vocabulary');
      return;
    }
    const sentence = pendingSelection.sentence || pendingSelection.text;
    pendingVocab = { word, sentence, definition: '' };
    hideSelectionPopover();

    els.vocabModalWord.textContent = word;
    els.vocabModalDef.textContent = 'Looking up dictionary definition…';
    els.vocabModalSentence.textContent = `“${sentence}”`;
    els.vocabPersonalInput.value = '';
    els.vocabModalBackdrop.hidden = false;
    els.vocabPersonalInput.focus();

    try {
      const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word.toLowerCase())}`);
      if (!res.ok) throw new Error('Not found');
      const data = await res.json();
      const meaning = data[0]?.meanings?.[0];
      const def = meaning?.definitions?.[0]?.definition;
      if (def) {
        const formatted = `(${meaning.partOfSpeech}) ${def}`;
        pendingVocab.definition = formatted;
        els.vocabModalDef.textContent = formatted;
        return;
      }
      els.vocabModalDef.textContent = 'No dictionary entry found; add your personal meaning below.';
    } catch {
      els.vocabModalDef.textContent = 'Dictionary unavailable offline; add your personal meaning below.';
    }
  }

  /* ---------- Web Audio API Ambient Soundscape ---------- */
  const ambientEngine = {
    ctx: null,
    gainNode: null,
    activeNode: null,
    mode: 'off',
    volume: 0.35,

    setMode(mode) {
      this.mode = mode;
      document.querySelectorAll('.sound-chip').forEach((c) => {
        c.classList.toggle('active', c.dataset.sound === mode);
      });
      els.toggleAmbientBtn.classList.toggle('active', mode !== 'off');

      this.stop();
      if (mode === 'off') return;

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        showToast('Web Audio is unavailable in this browser');
        return;
      }
      if (!this.ctx) this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') this.ctx.resume();

      const bufferSize = this.ctx.sampleRate * 3;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = buffer.getChannelData(0);

      // Generate warm brown/pink noise base
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        if (mode === 'brown') {
          output[i] = (lastOut + 0.02 * white) / 1.02;
          lastOut = output[i];
          output[i] *= 2.8;
        } else if (mode === 'fire') {
          const crackle = Math.random() > 0.9985 ? (Math.random() * 0.65) : 0;
          output[i] = ((lastOut + 0.03 * white) / 1.03) * 2.2 + crackle;
          lastOut = output[i] * 0.35;
        } else {
          // Soft rain
          output[i] = ((lastOut + 0.08 * white) / 1.08) * 1.4;
          lastOut = output[i] * 0.5;
        }
      }

      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = mode === 'rain' ? 1400 : mode === 'fire' ? 750 : 480;

      const gain = this.ctx.createGain();
      gain.gain.value = this.volume * 0.35;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      source.start();

      this.activeNode = source;
      this.gainNode = gain;
    },

    setVolume(val) {
      this.volume = val / 100;
      if (this.gainNode) {
        this.gainNode.gain.value = this.volume * 0.35;
      }
    },

    stop() {
      if (this.activeNode) {
        try { this.activeNode.stop(); } catch {}
        this.activeNode.disconnect();
        this.activeNode = null;
      }
    }
  };

  /* ---------- Event Wiring ---------- */
  function bindEvents() {
    // View navigation
    els.navLibraryBtn.addEventListener('click', () => setActiveView('library'));
    els.navStacksBtn.addEventListener('click', () => {
      setActiveView('stacks');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    els.navShelfBtn.addEventListener('click', () => setActiveView('shelf'));
    els.navCommonplaceBtn.addEventListener('click', () => {
      setActiveView('commonplace');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    els.browseAllStacksBtn.addEventListener('click', () => {
      setActiveView('stacks');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    els.brandHomeBtn.addEventListener('click', () => {
      setActiveView('library');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    els.openSearchBtn.addEventListener('click', () => {
      const targetInput = currentView === 'stacks' ? els.stacksSearchInput : els.searchInput;
      targetInput.focus();
      targetInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    // Open Stacks API search, topics & pagination
    els.stacksTopicTabs.querySelectorAll('.genre-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        stacksState.topic = pill.dataset.topic;
        els.stacksTopicTabs.querySelectorAll('.genre-pill').forEach((p) => {
          p.classList.toggle('active', p === pill);
          p.setAttribute('aria-selected', String(p === pill));
        });
        fetchOpenStacksBooks({ reset: true });
      });
    });

    els.stacksSearchBtn.addEventListener('click', () => {
      stacksState.query = els.stacksSearchInput.value;
      fetchOpenStacksBooks({ reset: true });
    });

    els.stacksSearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        stacksState.query = els.stacksSearchInput.value;
        fetchOpenStacksBooks({ reset: true });
      }
    });

    els.stacksLoadMoreBtn.addEventListener('click', () => {
      stacksState.page += 1;
      fetchOpenStacksBooks({ reset: false });
    });

    // Hero Explore Library CTA
    els.heroExploreBtn?.addEventListener('click', () => {
      setActiveView('library');
      els.catalogSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // Restart book from beginning
    els.restartBookBtn?.addEventListener('click', () => {
      if (activeBookId) restartBookProgress(activeBookId);
    });

    // Persist progress when navigating away or hiding tab
    window.addEventListener('pagehide', flushBookProgress);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) flushBookProgress();
    });

    // Search, filter & sort
    els.searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderCatalog();
    });

    els.sortSelect.addEventListener('change', (e) => {
      sortMode = e.target.value;
      renderCatalog();
    });

    els.genreTabs.querySelectorAll('.genre-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        activeGenre = pill.dataset.genre;
        els.genreTabs.querySelectorAll('.genre-pill').forEach((p) => {
          p.classList.toggle('active', p === pill);
          p.setAttribute('aria-selected', String(p === pill));
        });
        renderCatalog();
      });
    });

    els.resetFiltersBtn.addEventListener('click', () => {
      activeGenre = 'all';
      searchQuery = '';
      els.searchInput.value = '';
      els.genreTabs.querySelector('[data-genre="all"]').click();
      if (currentView === 'shelf') els.navLibraryBtn.click();
    });

    // Commonplace Book controls
    els.commonplaceTabs.querySelectorAll('[data-cp-tab]').forEach((tab) => {
      tab.addEventListener('click', () => {
        cpActiveTab = tab.dataset.cpTab;
        els.commonplaceTabs.querySelectorAll('[data-cp-tab]').forEach((t) => {
          t.classList.toggle('active', t === tab);
          t.setAttribute('aria-selected', String(t === tab));
        });
        renderCommonplaceBook();
      });
    });

    els.cpSearchInput.addEventListener('input', renderCommonplaceBook);
    els.cpBookFilter.addEventListener('change', renderCommonplaceBook);
    els.cpColorFilter.addEventListener('change', renderCommonplaceBook);
    els.cpSortSelect.addEventListener('change', renderCommonplaceBook);

    els.exportMarkdownBtn.addEventListener('click', () => {
      if (!window.VellumHighlighter) return;
      const md = window.VellumHighlighter.exportMarkdown();
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'vellum-commonplace-book.md';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Exported Commonplace Book (.md)');
    });

    // Reader language & bilingual controls
    els.langSelector.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => setReaderLanguage(btn.dataset.lang));
    });
    els.toggleBilingualBtn.addEventListener('click', () => {
      bilingualMode = !bilingualMode;
      els.toggleBilingualBtn.classList.toggle('active', bilingualMode);
      renderChapter();
    });
    els.translateChapterNowBtn.addEventListener('click', translateCurrentChapter);
    els.restoreOriginalBtn.addEventListener('click', () => setReaderLanguage('en'));

    // Optional Reading Timer controls
    els.toggleTimerBtn.addEventListener('click', () => {
      const wasHidden = els.timerPanel.hidden;
      closeFloatingPanels();
      els.timerPanel.hidden = !wasHidden;
      els.toggleTimerBtn.classList.toggle('active', wasHidden || window.VellumTimer?.getState().running);
      updateTimerStatsDisplay();
    });

    els.timerModeStopwatchBtn.addEventListener('click', () => {
      window.VellumTimer.setMode('stopwatch');
      updateTimerStatsDisplay();
    });
    els.timerModeCountdownBtn.addEventListener('click', () => {
      window.VellumTimer.setMode('countdown');
      updateTimerStatsDisplay();
    });
    els.timerStartPauseBtn.addEventListener('click', () => {
      const ts = window.VellumTimer.getState();
      if (ts.running) {
        window.VellumTimer.pause();
      } else {
        const pct = parseInt(els.statusScrollPct.textContent || '0', 10) || 0;
        window.VellumTimer.start(activeBookId, pct);
      }
      updateTimerStatsDisplay();
    });
    els.timerResetBtn.addEventListener('click', () => {
      window.VellumTimer.reset();
      updateTimerStatsDisplay();
    });
    els.timerFinishBtn.addEventListener('click', () => {
      const book = findBookById(activeBookId);
      const ch = book?.chapters?.[activeChapterIdx];
      const chWords = ch ? ch.paragraphs.reduce((s, p) => s + countWords(p), 0) : 0;
      const pct = parseInt(els.statusScrollPct.textContent || '0', 10) || 0;
      const summary = window.VellumTimer.finishSession({
        book,
        chapterIdx: activeChapterIdx,
        chapterTitle: ch?.title || '',
        scrollPct: pct,
        chapterWords: chWords
      });
      updateTimerStatsDisplay();
      showSessionSummaryModal(summary);
    });
    els.countdownPresetsGroup.querySelectorAll('.preset-chip[data-mins]').forEach((btn) => {
      btn.addEventListener('click', () => {
        els.countdownPresetsGroup.querySelectorAll('.preset-chip[data-mins]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        window.VellumTimer.setCountdownMinutes(Number(btn.dataset.mins));
        updateTimerStatsDisplay();
      });
    });
    els.applyCustomTimerBtn.addEventListener('click', () => {
      const val = Number(els.customTimerMins.value);
      if (!val || val < 1) return;
      els.countdownPresetsGroup.querySelectorAll('.preset-chip[data-mins]').forEach((b) => b.classList.remove('active'));
      window.VellumTimer.setCountdownMinutes(val);
      updateTimerStatsDisplay();
    });
    els.wpmRange.addEventListener('input', (e) => {
      window.VellumTimer.setWpm(Number(e.target.value));
      updateTimerStatsDisplay();
      renderChapter();
    });
    els.closeSessionSummaryBtn.addEventListener('click', () => { els.sessionSummaryBackdrop.hidden = true; });
    els.doneSessionSummaryBtn.addEventListener('click', () => { els.sessionSummaryBackdrop.hidden = true; });

    // Theme switches (both header and typography panel)
    document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
      btn.addEventListener('click', () => applyTheme(btn.dataset.themeChoice));
    });

    // Reader controls
    els.exitReaderBtn.addEventListener('click', exitReader);
    els.prevChapterBtn.addEventListener('click', () => goToChapter(activeChapterIdx - 1));
    els.nextChapterBtn.addEventListener('click', () => goToChapter(activeChapterIdx + 1));

    els.toggleTocBtn.addEventListener('click', openTocDrawer);
    els.closeTocBtn.addEventListener('click', closeAllPanelsAndDrawers);
    els.toggleNotesBtn.addEventListener('click', openNotesDrawer);
    els.closeNotesBtn.addEventListener('click', closeAllPanelsAndDrawers);
    els.drawerBackdrop.addEventListener('click', closeAllPanelsAndDrawers);

    els.toggleBookmarkBtn.addEventListener('click', () => {
      if (!activeBookId) return;
      const list = state.bookmarks[activeBookId] || [];
      const i = list.indexOf(activeChapterIdx);
      if (i === -1) {
        list.push(activeChapterIdx);
        showToast('Chapter bookmarked');
      } else {
        list.splice(i, 1);
        showToast('Bookmark removed');
      }
      state.bookmarks[activeBookId] = list;
      saveState();
      els.toggleBookmarkBtn.classList.toggle('active', i === -1);
    });

    els.toggleFocusModeBtn.addEventListener('click', () => {
      focusMode = !focusMode;
      els.toggleFocusModeBtn.classList.toggle('active', focusMode);
      els.proseContainer.classList.toggle('focus-mode', focusMode);
      if (focusMode) updateFocusedParagraph();
      showToast(focusMode ? 'Focus Spotlight enabled' : 'Focus Spotlight off');
    });

    els.toggleTypographyBtn.addEventListener('click', () => {
      const wasHidden = els.typographyPanel.hidden;
      closeFloatingPanels();
      els.typographyPanel.hidden = !wasHidden;
      els.toggleTypographyBtn.classList.toggle('active', wasHidden);
    });

    els.toggleAmbientBtn.addEventListener('click', () => {
      const wasHidden = els.ambientPanel.hidden;
      closeFloatingPanels();
      els.ambientPanel.hidden = !wasHidden;
      els.toggleAmbientBtn.classList.toggle('active', wasHidden || ambientEngine.mode !== 'off');
    });

    document.querySelectorAll('[data-close-panel]').forEach((btn) => {
      btn.addEventListener('click', closeFloatingPanels);
    });

    // Typography controls
    document.querySelectorAll('[data-font]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.prefs.font = btn.dataset.font;
        applyTypographyPrefs();
      });
    });

    document.querySelectorAll('[data-width]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.prefs.width = btn.dataset.width;
        applyTypographyPrefs();
      });
    });

    document.querySelectorAll('[data-align]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.prefs.align = btn.dataset.align;
        applyTypographyPrefs();
      });
    });

    document.querySelectorAll('[data-layout]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.prefs.layout = btn.dataset.layout;
        applyTypographyPrefs();
      });
    });

    els.prevPageBtn.addEventListener('click', () => turnBookPage(-1));
    els.nextPageBtn.addEventListener('click', () => turnBookPage(1));
    window.addEventListener('resize', () => {
      if (currentView === 'reader') layoutBookPages({ resetPage: false });
    });

    els.fontSizeRange.addEventListener('input', (e) => {
      state.prefs.size = Number(e.target.value);
      applyTypographyPrefs();
    });
    els.fontDecBtn.addEventListener('click', () => {
      state.prefs.size = Math.max(15, state.prefs.size - 1);
      applyTypographyPrefs();
    });
    els.fontIncBtn.addEventListener('click', () => {
      state.prefs.size = Math.min(26, state.prefs.size + 1);
      applyTypographyPrefs();
    });
    els.lineHeightRange.addEventListener('input', (e) => {
      state.prefs.lineHeight = Number(e.target.value);
      applyTypographyPrefs();
    });

    // Ambient sound controls
    document.querySelectorAll('.sound-chip').forEach((chip) => {
      chip.addEventListener('click', () => ambientEngine.setMode(chip.dataset.sound));
    });
    els.ambientVolRange.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      els.ambientVolVal.textContent = `${val}%`;
      ambientEngine.setVolume(val);
    });

    // Selection popover & notes modal
    document.addEventListener('mouseup', () => setTimeout(handleTextSelection, 10));
    document.addEventListener('keyup', (e) => {
      if (e.shiftKey) setTimeout(handleTextSelection, 10);
    });
    document.addEventListener('click', (e) => {
      if (!els.highlightEditPopover.hidden && !els.highlightEditPopover.contains(e.target) && !e.target.closest('mark.hl-mark')) {
        hideHighlightEditPopover();
      }
    });

    els.selectionPopover.querySelectorAll('[data-hl-color]').forEach((btn) => {
      btn.addEventListener('click', () => saveHighlightOrNote(btn.dataset.hlColor, ''));
    });

    els.addNoteFromSelBtn.addEventListener('click', () => {
      if (!pendingSelection) return;
      editingNoteHighlightId = null;
      hideSelectionPopover();
      els.noteModalExcerpt.textContent = `“${pendingSelection.text}”`;
      els.noteModalTextarea.value = '';
      els.noteModalBackdrop.hidden = false;
      els.noteModalTextarea.focus();
    });

    els.saveQuoteFromSelBtn.addEventListener('click', () => {
      if (!pendingSelection || !activeBookId || !window.VellumHighlighter) return;
      const book = findBookById(activeBookId);
      if (!book) return;
      window.VellumHighlighter.addQuotation({
        book,
        chapterIdx: activeChapterIdx,
        text: pendingSelection.text
      });
      window.getSelection()?.removeAllRanges();
      hideSelectionPopover();
      renderHeaderState();
      showToast('Saved to Favourite Quotations');
    });

    els.saveVocabFromSelBtn.addEventListener('click', openVocabModalFromSelection);

    els.translateSelBtn.addEventListener('click', () => {
      if (!pendingSelection) return;
      const txt = pendingSelection.text;
      hideSelectionPopover();
      translateSelectedText(txt);
    });

    els.copyQuoteBtn.addEventListener('click', async () => {
      if (!pendingSelection) return;
      const book = findBookById(activeBookId);
      const quote = `“${pendingSelection.text}” — ${book ? `${book.title}, ${book.author}` : 'Vellum'}`;
      try {
        await navigator.clipboard.writeText(quote);
        showToast('Quote copied to clipboard');
      } catch {
        showToast('Copy unavailable in this context');
      }
      hideSelectionPopover();
    });

    // Existing highlight edit popover actions
    els.highlightEditPopover.querySelectorAll('[data-edit-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!activeHighlightEditId || !window.VellumHighlighter) return;
        window.VellumHighlighter.updateHighlight(activeHighlightEditId, { color: btn.dataset.editColor });
        hideHighlightEditPopover();
        renderChapter();
        showToast('Highlight colour updated');
      });
    });

    els.editHighlightNoteBtn.addEventListener('click', () => {
      if (!activeHighlightEditId || !window.VellumHighlighter) return;
      const studio = window.VellumHighlighter.getStudio();
      const hl = studio.highlights.find((h) => h.id === activeHighlightEditId);
      if (!hl) return;
      editingNoteHighlightId = hl.id;
      hideHighlightEditPopover();
      els.noteModalExcerpt.textContent = `“${hl.text}”`;
      els.noteModalTextarea.value = hl.note || '';
      els.noteModalBackdrop.hidden = false;
      els.noteModalTextarea.focus();
    });

    els.deleteHighlightBtn.addEventListener('click', () => {
      if (!activeHighlightEditId || !window.VellumHighlighter) return;
      window.VellumHighlighter.deleteHighlight(activeHighlightEditId);
      hideHighlightEditPopover();
      renderChapter();
      renderHeaderState();
      showToast('Highlight deleted');
    });

    els.saveNoteBtn.addEventListener('click', () => {
      if (editingNoteHighlightId && window.VellumHighlighter) {
        window.VellumHighlighter.updateHighlight(editingNoteHighlightId, { note: els.noteModalTextarea.value });
        editingNoteHighlightId = null;
        els.noteModalBackdrop.hidden = true;
        if (currentView === 'commonplace') renderCommonplaceBook();
        else renderChapter();
        showToast('Note updated');
        return;
      }
      saveHighlightOrNote('purple', els.noteModalTextarea.value);
      els.noteModalBackdrop.hidden = true;
    });
    els.cancelNoteBtn.addEventListener('click', () => { editingNoteHighlightId = null; els.noteModalBackdrop.hidden = true; });
    els.closeNoteModalBtn.addEventListener('click', () => { editingNoteHighlightId = null; els.noteModalBackdrop.hidden = true; });

    // Vocabulary modal actions
    els.saveVocabBtn.addEventListener('click', () => {
      if (!pendingVocab || !activeBookId || !window.VellumHighlighter) return;
      const book = findBookById(activeBookId);
      if (!book) return;
      window.VellumHighlighter.addVocabulary({
        book,
        chapterIdx: activeChapterIdx,
        word: pendingVocab.word,
        definition: pendingVocab.definition,
        sentence: pendingVocab.sentence,
        personalMeaning: els.vocabPersonalInput.value
      });
      pendingVocab = null;
      els.vocabModalBackdrop.hidden = true;
      renderHeaderState();
      showToast('Saved to Vocabulary Notebook');
    });
    els.cancelVocabBtn.addEventListener('click', () => { els.vocabModalBackdrop.hidden = true; });
    els.closeVocabModalBtn.addEventListener('click', () => { els.vocabModalBackdrop.hidden = true; });

    // Translation modal actions
    els.closeTranslationModalBtn.addEventListener('click', () => { els.translationModalBackdrop.hidden = true; });
    els.doneTranslationModalBtn.addEventListener('click', () => { els.translationModalBackdrop.hidden = true; });
    els.copyTranslationBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(els.translationModalResult.textContent || '');
        showToast('Translation copied');
      } catch {
        showToast('Copy unavailable');
      }
    });

    // Dossier close
    els.closeDossierBtn.addEventListener('click', closeDossier);
    els.dossierBackdrop.addEventListener('click', (e) => {
      if (e.target === els.dossierBackdrop) closeDossier();
    });

    // Scroll metrics
    window.addEventListener('scroll', updateScrollMetrics, { passive: true });

    // Global keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'Escape') {
        if (!els.noteModalBackdrop.hidden) { els.noteModalBackdrop.hidden = true; return; }
        if (!els.dossierBackdrop.hidden) { closeDossier(); return; }
        if (!els.tocDrawer.hidden || !els.notesDrawer.hidden) { closeAllPanelsAndDrawers(); return; }
        if (!els.typographyPanel.hidden || !els.ambientPanel.hidden) { closeFloatingPanels(); return; }
        if (currentView === 'reader') { exitReader(); return; }
      }

      if (isTyping) return;

      if (e.key === '/' && currentView !== 'reader') {
        e.preventDefault();
        els.searchInput.focus();
      } else if (currentView === 'reader') {
        if (e.key === 'ArrowLeft') goToChapter(activeChapterIdx - 1);
        else if (e.key === 'ArrowRight') goToChapter(activeChapterIdx + 1);
        else if (e.key.toLowerCase() === 't') openTocDrawer();
        else if (e.key.toLowerCase() === 'n') openNotesDrawer();
        else if (e.key.toLowerCase() === 's') els.toggleTypographyBtn.click();
        else if (e.key.toLowerCase() === 'f') els.toggleFocusModeBtn.click();
        else if (e.key.toLowerCase() === 'b') els.toggleBookmarkBtn.click();
      }
    });

    // Live-update reader rating badges as Open Library metadata arrives
    window.addEventListener('vellum:book-meta', (e) => {
      const bookId = e.detail?.bookId;
      if (!bookId) return;
      document.querySelectorAll(`[data-rating-book="${bookId}"]`).forEach((el) => {
        el.outerHTML = formatRatingBadgeHtml(bookId);
      });
    });
  }

  /* ---------- Initialize ---------- */
  function init() {
    if (window.VellumHighlighter && state.notes?.length) {
      window.VellumHighlighter.migrateLegacyNotes(state.notes, findBookById);
    }
    if (window.VellumTimer) {
      window.VellumTimer.init({
        onTick: updateTimerStatsDisplay,
        onCountdownComplete: () => {
          updateTimerStatsDisplay();
          showToast('Countdown complete — great reading session!');
        }
      });
    }
    applyTheme(state.theme);
    applyTypographyPrefs();
    bindEvents();
    renderHero();
    renderHeaderState();
    setActiveView('library');
    fetchOpenStacksBooks({ reset: true });
  }

  init();
})();

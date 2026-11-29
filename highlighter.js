/* ==========================================================================
   VELLUM — Highlighter Studio & Commonplace Book (highlighter.js)
   - 6 semantic ink colors (yellow, green, blue, pink, orange, purple)
   - MongoDB-ready normalized collections stored cleanly in localStorage
   - Highlights + Personal Notes, Quotations, Vocabulary Notebook, Markdown Export
   ========================================================================== */

(() => {
  'use strict';

  const STUDIO_KEY = 'vellum_studio_v1';

  const COLORS = {
    yellow: { id: 'yellow', label: 'Important', meaning: 'Important information' },
    green: { id: 'green', label: 'Inspiring', meaning: 'Inspiring passages' },
    blue: { id: 'blue', label: 'Ideas', meaning: 'Interesting ideas' },
    pink: { id: 'pink', label: 'Favourite', meaning: 'Favourite passages' },
    orange: { id: 'orange', label: 'Revisit', meaning: 'Words or passages to revisit' },
    purple: { id: 'purple', label: 'Reflection', meaning: 'Personal reflections' }
  };

  const LEGACY_COLOR_MAP = {
    gold: 'yellow',
    rose: 'pink',
    sage: 'green'
  };

  const defaultStudio = {
    version: 1,
    highlights: [],
    quotations: [],
    vocabulary: []
  };

  let studio = loadStudio();

  function loadStudio() {
    try {
      const raw = localStorage.getItem(STUDIO_KEY);
      if (!raw) return structuredClone(defaultStudio);
      const parsed = JSON.parse(raw);
      return {
        version: 1,
        highlights: Array.isArray(parsed.highlights) ? parsed.highlights : [],
        quotations: Array.isArray(parsed.quotations) ? parsed.quotations : [],
        vocabulary: Array.isArray(parsed.vocabulary) ? parsed.vocabulary : []
      };
    } catch {
      return structuredClone(defaultStudio);
    }
  }

  function saveStudio() {
    try {
      localStorage.setItem(STUDIO_KEY, JSON.stringify(studio));
    } catch {
      // Ignore quota errors
    }
  }

  function migrateLegacyNotes(legacyNotes, findBookFn) {
    if (!Array.isArray(legacyNotes) || legacyNotes.length === 0) return false;
    const existingIds = new Set(studio.highlights.map((h) => h.id));
    let migrated = false;

    for (const n of legacyNotes) {
      if (!n?.id || existingIds.has(n.id)) continue;
      const book = findBookFn ? findBookFn(n.bookId) : null;
      const ch = book?.chapters?.[n.chapterIndex];
      studio.highlights.push({
        id: n.id,
        bookId: n.bookId,
        bookTitle: book?.title || 'Book',
        author: book?.author || '',
        chapterIdx: n.chapterIndex || 0,
        chapterLabel: ch ? `${ch.roman}: ${ch.title}` : `Chapter ${(n.chapterIndex || 0) + 1}`,
        text: n.quote || '',
        color: LEGACY_COLOR_MAP[n.color] || (COLORS[n.color] ? n.color : 'yellow'),
        note: n.note || '',
        createdAt: n.createdAt || Date.now(),
        updatedAt: n.createdAt || Date.now()
      });
      migrated = true;
    }

    if (migrated) saveStudio();
    return migrated;
  }

  /* ---------- Highlights & Notes ---------- */
  function addHighlight({ book, chapterIdx, text, color = 'yellow', note = '' }) {
    const ch = book.chapters?.[chapterIdx];
    const item = {
      id: `hl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      bookId: book.id,
      bookTitle: book.title,
      author: book.author || '',
      chapterIdx,
      chapterLabel: ch ? `${ch.roman}: ${ch.title}` : `Chapter ${chapterIdx + 1}`,
      text: text.trim(),
      color: COLORS[color] ? color : 'yellow',
      note: note.trim(),
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    studio.highlights.unshift(item);
    saveStudio();
    return item;
  }

  function updateHighlight(id, patch) {
    const target = studio.highlights.find((h) => h.id === id);
    if (!target) return null;
    if (patch.color && COLORS[patch.color]) target.color = patch.color;
    if (typeof patch.note === 'string') target.note = patch.note.trim();
    target.updatedAt = Date.now();
    saveStudio();
    return target;
  }

  function deleteHighlight(id) {
    studio.highlights = studio.highlights.filter((h) => h.id !== id);
    saveStudio();
  }

  function getHighlightsForChapter(bookId, chapterIdx) {
    return studio.highlights.filter((h) => h.bookId === bookId && h.chapterIdx === chapterIdx);
  }

  function getHighlightsForBook(bookId) {
    return studio.highlights.filter((h) => h.bookId === bookId);
  }

  /* ---------- Quotations ---------- */
  function addQuotation({ book, chapterIdx, text }) {
    const ch = book.chapters?.[chapterIdx];
    const item = {
      id: `qt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      bookId: book.id,
      bookTitle: book.title,
      author: book.author || '',
      chapterIdx,
      chapterLabel: ch ? `${ch.roman}: ${ch.title}` : `Chapter ${chapterIdx + 1}`,
      locationLabel: ch ? ch.roman : `Ch. ${chapterIdx + 1}`,
      text: text.trim(),
      createdAt: Date.now()
    };
    studio.quotations.unshift(item);
    saveStudio();
    return item;
  }

  function deleteQuotation(id) {
    studio.quotations = studio.quotations.filter((q) => q.id !== id);
    saveStudio();
  }

  /* ---------- Vocabulary Notebook ---------- */
  function addVocabulary({ book, chapterIdx, word, definition = '', sentence = '', personalMeaning = '', translation = '' }) {
    const ch = book.chapters?.[chapterIdx];
    const item = {
      id: `voc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      bookId: book.id,
      bookTitle: book.title,
      author: book.author || '',
      chapterIdx,
      chapterLabel: ch ? `${ch.roman}: ${ch.title}` : `Chapter ${chapterIdx + 1}`,
      word: word.trim(),
      definition: definition.trim(),
      sentence: sentence.trim(),
      personalMeaning: personalMeaning.trim(),
      translation: translation.trim(),
      createdAt: Date.now()
    };
    studio.vocabulary.unshift(item);
    saveStudio();
    return item;
  }

  function updateVocabulary(id, patch) {
    const target = studio.vocabulary.find((v) => v.id === id);
    if (!target) return null;
    if (typeof patch.personalMeaning === 'string') target.personalMeaning = patch.personalMeaning.trim();
    if (typeof patch.definition === 'string') target.definition = patch.definition.trim();
    if (typeof patch.translation === 'string') target.translation = patch.translation.trim();
    saveStudio();
    return target;
  }

  function deleteVocabulary(id) {
    studio.vocabulary = studio.vocabulary.filter((v) => v.id !== id);
    saveStudio();
  }

  /* ---------- Markdown Export ---------- */
  function exportMarkdown() {
    const lines = [
      '# Vellum Commonplace Book',
      `Exported on ${new Date().toLocaleDateString()}`,
      ''
    ];

    if (studio.quotations.length) {
      lines.push('## Favourite Quotations', '');
      for (const q of studio.quotations) {
        lines.push(`> “${q.text}”`);
        lines.push(`— *${q.bookTitle}*${q.author ? `, ${q.author}` : ''} (${q.chapterLabel})`, '');
      }
    }

    const withNotes = studio.highlights.filter((h) => h.note);
    if (withNotes.length) {
      lines.push('## Personal Notes & Highlights', '');
      for (const h of withNotes) {
        const colorName = COLORS[h.color]?.label || h.color;
        lines.push(`### ${h.bookTitle} · ${h.chapterLabel} [${colorName}]`);
        lines.push(`> “${h.text}”`);
        lines.push('', `**Note:** ${h.note}`, '');
      }
    }

    if (studio.vocabulary.length) {
      lines.push('## Vocabulary Notebook', '');
      for (const v of studio.vocabulary) {
        lines.push(`- **${v.word}** (${v.bookTitle} · ${v.chapterLabel})`);
        if (v.definition) lines.push(`  - Definition: ${v.definition}`);
        if (v.personalMeaning) lines.push(`  - Personal note: ${v.personalMeaning}`);
        if (v.translation) lines.push(`  - Translation: ${v.translation}`);
        if (v.sentence) lines.push(`  - Context: *“${v.sentence}”*`);
      }
      lines.push('');
    }

    return lines.join('\n');
  }

  window.VellumHighlighter = {
    COLORS,
    getStudio: () => studio,
    migrateLegacyNotes,
    addHighlight,
    updateHighlight,
    deleteHighlight,
    getHighlightsForChapter,
    getHighlightsForBook,
    addQuotation,
    deleteQuotation,
    addVocabulary,
    updateVocabulary,
    deleteVocabulary,
    exportMarkdown
  };
})();

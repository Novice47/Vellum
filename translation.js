/* ==========================================================================
   VELLUM — Multilingual Reading System (translation.js)
   Supports: English (en), Hindi (hi), French (fr), Spanish (es)
   - Never mutates original source chapters.
   - Caches translations by bookId + chapterIdx + targetLang + contentHash + providerVersion.
   - Includes pluggable backend endpoint hook (/api/translate) + keyless MyMemory dev fallback.
   ========================================================================== */

(() => {
  'use strict';

  const CACHE_KEY = 'vellum_translation_cache_v1';
  const PROVIDER_VERSION = 'mymemory-v1';
  const LANGUAGES = {
    en: { code: 'en', label: 'English', native: 'English' },
    hi: { code: 'hi', label: 'Hindi', native: 'हिंदी' },
    fr: { code: 'fr', label: 'French', native: 'Français' },
    es: { code: 'es', label: 'Spanish', native: 'Español' }
  };

  // Optional backend endpoint (configure if running an Express + Google Cloud Translation server)
  const BACKEND_ENDPOINT = window.VELLUM_TRANSLATE_ENDPOINT || null;

  let cache = loadCache();

  function loadCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveCache() {
    try {
      const keys = Object.keys(cache);
      // Keep cache bounded (~200 chapter/paragraph entries) so localStorage stays healthy
      if (keys.length > 220) {
        keys.sort((a, b) => (cache[a].cachedAt || 0) - (cache[b].cachedAt || 0));
        keys.slice(0, keys.length - 180).forEach((k) => delete cache[k]);
      }
      localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
    } catch {
      // Ignore quota errors silently
    }
  }

  function hashText(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  function buildCacheKey({ bookId, chapterIdx, scopeKey, targetLang, sourceText }) {
    const contentHash = hashText(sourceText);
    const provider = BACKEND_ENDPOINT ? 'backend-v1' : PROVIDER_VERSION;
    return `${bookId}::${chapterIdx}::${scopeKey}::${targetLang}::${contentHash}::${provider}`;
  }

  async function callBackendProvider(text, targetLang) {
    const res = await fetch(BACKEND_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, sourceLang: 'en', targetLang })
    });
    if (!res.ok) throw new Error(`Backend translation failed (${res.status})`);
    const data = await res.json();
    if (!data?.translatedText) throw new Error('Empty translation from backend');
    return { translatedText: data.translatedText, provider: data.provider || 'Backend Translation' };
  }

  async function callMyMemoryChunk(chunk, targetLang) {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=en|${encodeURIComponent(targetLang)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Translation service returned ${res.status}`);
    const data = await res.json();
    if (data?.responseStatus && Number(data.responseStatus) >= 400) {
      throw new Error(data.responseDetails || 'Translation limit reached');
    }
    const translated = data?.responseData?.translatedText;
    if (!translated) throw new Error('No translation returned');
    return translated;
  }

  async function translateString(text, targetLang) {
    if (!text || targetLang === 'en') {
      return { translatedText: text, provider: 'Original' };
    }

    if (BACKEND_ENDPOINT) {
      return callBackendProvider(text, targetLang);
    }

    // Split long paragraphs (>450 chars) at sentence boundaries for MyMemory GET limits
    if (text.length <= 450) {
      const translatedText = await callMyMemoryChunk(text, targetLang);
      return { translatedText, provider: 'MyMemory Machine Translation' };
    }

    const sentences = text.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) || [text];
    const chunks = [];
    let current = '';
    for (const s of sentences) {
      if ((current + s).length > 430 && current) {
        chunks.push(current.trim());
        current = s;
      } else {
        current += s;
      }
    }
    if (current.trim()) chunks.push(current.trim());

    const results = [];
    for (const chunk of chunks) {
      results.push(await callMyMemoryChunk(chunk, targetLang));
    }
    return {
      translatedText: results.join(' '),
      provider: 'MyMemory Machine Translation'
    };
  }

  async function translateParagraph({ bookId, chapterIdx, pIdx, sourceText, targetLang }) {
    if (targetLang === 'en') return { text: sourceText, fromCache: true, provider: 'Original' };

    const key = buildCacheKey({
      bookId,
      chapterIdx,
      scopeKey: `p${pIdx}`,
      targetLang,
      sourceText
    });

    if (cache[key]) {
      return { text: cache[key].text, fromCache: true, provider: cache[key].provider };
    }

    const { translatedText, provider } = await translateString(sourceText, targetLang);
    cache[key] = { text: translatedText, provider, cachedAt: Date.now() };
    saveCache();
    return { text: translatedText, fromCache: false, provider };
  }

  async function translateSelection({ bookId, chapterIdx, selectedText, targetLang }) {
    if (targetLang === 'en') return { text: selectedText, fromCache: true, provider: 'Original' };

    const key = buildCacheKey({
      bookId,
      chapterIdx,
      scopeKey: `sel_${hashText(selectedText)}`,
      targetLang,
      sourceText: selectedText
    });

    if (cache[key]) {
      return { text: cache[key].text, fromCache: true, provider: cache[key].provider };
    }

    const { translatedText, provider } = await translateString(selectedText, targetLang);
    cache[key] = { text: translatedText, provider, cachedAt: Date.now() };
    saveCache();
    return { text: translatedText, fromCache: false, provider };
  }

  async function translateChapter({ bookId, chapterIdx, chapter, targetLang, onProgress }) {
    if (targetLang === 'en') {
      return {
        title: chapter.title,
        epigraph: chapter.epigraph || '',
        paragraphs: [...chapter.paragraphs],
        fromCache: true,
        provider: 'Original'
      };
    }

    const chapterSourceSig = `${chapter.title}\n${chapter.epigraph || ''}\n${chapter.paragraphs.join('\n')}`;
    const chKey = buildCacheKey({
      bookId,
      chapterIdx,
      scopeKey: 'chapter',
      targetLang,
      sourceText: chapterSourceSig
    });

    if (cache[chKey]) {
      return { ...cache[chKey].data, fromCache: true, provider: cache[chKey].provider };
    }

    const total = chapter.paragraphs.length + (chapter.epigraph ? 2 : 1);
    let done = 0;
    const report = () => { if (onProgress) onProgress(done, total); };

    const titleRes = await translateString(chapter.title, targetLang);
    done += 1;
    report();

    let epigraphText = '';
    if (chapter.epigraph) {
      const epiRes = await translateString(chapter.epigraph, targetLang);
      epigraphText = epiRes.translatedText;
      done += 1;
      report();
    }

    const translatedParagraphs = [];
    for (let i = 0; i < chapter.paragraphs.length; i++) {
      const res = await translateParagraph({
        bookId,
        chapterIdx,
        pIdx: i,
        sourceText: chapter.paragraphs[i],
        targetLang
      });
      translatedParagraphs.push(res.text);
      done += 1;
      report();
    }

    const payload = {
      title: titleRes.translatedText,
      epigraph: epigraphText,
      paragraphs: translatedParagraphs
    };

    cache[chKey] = {
      data: payload,
      provider: titleRes.provider,
      cachedAt: Date.now()
    };
    saveCache();

    return { ...payload, fromCache: false, provider: titleRes.provider };
  }

  window.VellumTranslation = {
    LANGUAGES,
    translateParagraph,
    translateSelection,
    translateChapter,
    hasBackend: () => Boolean(BACKEND_ENDPOINT)
  };
})();

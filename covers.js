/* ==========================================================================
   VELLUM — Automatic Book Cover Discovery & Caching (covers.js)
   Sources:
     1. Open Library Search & Covers API (Primary)
     2. Google Books API (Secondary Fallback)
     3. Wikimedia Commons API (Historical / Public Domain Fallback)
   Lazy-loads via IntersectionObserver, validates title/author relevance,
   caches metadata in localStorage, and falls back to 3D clothbound covers.
   ========================================================================== */

(() => {
  'use strict';

  const CACHE_KEY = 'vellum_covers_v1';
  const MEMORY_CACHE = loadCache();
  const INFLIGHT = new Map();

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
      localStorage.setItem(CACHE_KEY, JSON.stringify(MEMORY_CACHE));
    } catch {
      // Ignore storage quota errors
    }
  }

  function normalize(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/\([^)]*\)/g, ' ')
      .replace(/[:;].*$/, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function titleMatches(queryTitle, candidateTitle) {
    const a = normalize(queryTitle);
    const b = normalize(candidateTitle);
    if (!a || !b) return false;
    if (a === b) return true;
    const aWords = a.split(' ').filter((w) => w.length > 2);
    const bWords = new Set(b.split(' '));
    if (aWords.length === 0) return b.includes(a);
    const hits = aWords.filter((w) => bWords.has(w)).length;
    return hits / aWords.length >= 0.7;
  }

  function authorMatches(queryAuthor, candidateAuthors) {
    const q = normalize(queryAuthor);
    if (!q || q === 'classic author' || q === 'imported author') return true;
    const qTokens = q.split(' ').filter((w) => w.length > 2);
    const lastToken = qTokens[qTokens.length - 1] || q;
    const list = Array.isArray(candidateAuthors) ? candidateAuthors : [candidateAuthors];
    return list.some((cand) => {
      const c = normalize(cand);
      return c && (c.includes(lastToken) || qTokens.every((t) => c.includes(t)));
    });
  }

  async function lookupOpenLibrary(book) {
    const cleanTitle = String(book.title || '')
      .replace(/\([^)]*\)/g, '')
      .split(/[:;—]/)[0]
      .trim();
    const cleanAuthor = String(book.author || '')
      .replace(/\([^)]*\)/g, '')
      .replace(/\b(?:Sir|Dr\.?|Mrs\.?|Mr\.?)\s+/gi, '')
      .trim();
    const params = new URLSearchParams({
      title: cleanTitle,
      fields: 'title,author_name,cover_i,isbn,edition_key,ratings_average,ratings_count',
      limit: '6'
    });
    if (cleanAuthor && !/^(classic|imported) author$/i.test(cleanAuthor)) {
      params.set('author', cleanAuthor);
    }

    const res = await fetch(`https://openlibrary.org/search.json?${params.toString()}`);
    if (!res.ok) throw new Error(`Open Library HTTP ${res.status}`);
    const data = await res.json();
    const docs = data?.docs || [];

    for (const doc of docs) {
      if (!titleMatches(cleanTitle, doc.title)) continue;
      if (!authorMatches(cleanAuthor, doc.author_name || [])) continue;
      if (!doc.cover_i && !(doc.isbn && doc.isbn.length) && !doc.ratings_average) continue;

      const isbn = doc.isbn?.[0] || null;
      const imageUrl = doc.cover_i
        ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg?default=false`
        : (isbn ? `https://covers.openlibrary.org/b/isbn/${encodeURIComponent(isbn)}-L.jpg?default=false` : null);

      return {
        bookId: book.id,
        imageUrl,
        provider: imageUrl ? 'Open Library' : 'Vellum Clothbound',
        editionOrIsbn: isbn || doc.edition_key?.[0] || String(doc.cover_i || ''),
        attribution: imageUrl ? 'Cover metadata via Open Library Covers API' : 'Reader rating via Open Library',
        ratingAvg: doc.ratings_average ? Number(doc.ratings_average.toFixed(1)) : null,
        ratingCount: doc.ratings_count ? Number(doc.ratings_count) : 0,
        status: imageUrl ? 'found' : 'fallback',
        cachedAt: Date.now()
      };
    }
    return null;
  }

  let googleRateLimited = false;

  async function lookupGoogleBooks(book) {
    if (googleRateLimited) return null;
    const cleanTitle = String(book.title || '').replace(/\([^)]*\)/g, '').split(':')[0].trim();
    const cleanAuthor = String(book.author || '').trim();
    const q = cleanAuthor && !/^(classic|imported) author$/i.test(cleanAuthor)
      ? `intitle:${cleanTitle} inauthor:${cleanAuthor}`
      : `intitle:${cleanTitle}`;

    const res = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=4`);
    if (res.status === 429) {
      googleRateLimited = true;
      return null;
    }
    if (!res.ok) return null;
    const data = await res.json();
    const items = data?.items || [];

    for (const item of items) {
      const info = item.volumeInfo || {};
      const thumb = info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail;
      if (!thumb) continue;
      if (!titleMatches(cleanTitle, info.title)) continue;
      if (!authorMatches(cleanAuthor, info.authors || [])) continue;

      const isbnObj = (info.industryIdentifiers || []).find((x) => x.type?.includes('ISBN'));
      return {
        bookId: book.id,
        imageUrl: thumb.replace(/^http:/, 'https:').replace('&edge=curl', ''),
        provider: 'Google Books',
        editionOrIsbn: isbnObj?.identifier || item.id,
        attribution: 'Cover thumbnail via Google Books API',
        status: 'found',
        cachedAt: Date.now()
      };
    }
    return null;
  }

  async function lookupWikimediaCommons(book) {
    const cleanTitle = String(book.title || '').replace(/\([^)]*\)/g, '').split(':')[0].trim();
    const q = `"${cleanTitle}" book cover`;
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(q)}&gsrlimit=3&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=480&format=json&origin=*`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});

    for (const page of pages) {
      const info = page.imageinfo?.[0];
      if (!info?.thumburl) continue;
      if (!titleMatches(cleanTitle, page.title.replace(/^File:/, ''))) continue;
      const license = info.extmetadata?.LicenseShortName?.value || 'Wikimedia Commons';
      return {
        bookId: book.id,
        imageUrl: info.thumburl,
        provider: 'Wikimedia Commons',
        editionOrIsbn: page.title.replace(/^File:/, ''),
        attribution: `Image via Wikimedia Commons (${license})`,
        status: 'found',
        cachedAt: Date.now()
      };
    }
    return null;
  }

  async function resolveCover(book) {
    if (!book?.id) return null;

    const cached = MEMORY_CACHE[book.id];
    if (cached && (cached.status === 'found' || cached.ratingAvg) && cached.cachedAt) {
      if (book.coverImage && !cached.imageUrl) {
        cached.imageUrl = book.coverImage;
        cached.status = 'found';
      }
      return cached;
    }

    // Local / pre-attached cover image (e.g. extracted PDF page 1 cover) — still fetch Open Library reader ratings
    if (book.coverImage) {
      let ratingAvg = null;
      let ratingCount = 0;
      try {
        const ol = await lookupOpenLibrary(book);
        if (ol?.ratingAvg) {
          ratingAvg = ol.ratingAvg;
          ratingCount = ol.ratingCount || 0;
        }
      } catch {
        // Ignore offline rating lookup errors
      }
      const localMeta = {
        bookId: book.id,
        imageUrl: book.coverImage,
        provider: 'Book Edition Cover',
        editionOrIsbn: book.id,
        attribution: 'Original book cover page',
        ratingAvg,
        ratingCount,
        status: 'found',
        cachedAt: Date.now()
      };
      MEMORY_CACHE[book.id] = localMeta;
      saveCache();
      window.dispatchEvent(new CustomEvent('vellum:book-meta', { detail: { bookId: book.id, meta: localMeta } }));
      return localMeta;
    }
    // Re-try fallback entries only after 24 hours
    if (cached && cached.status === 'fallback' && Date.now() - (cached.cachedAt || 0) < 86400000) {
      return cached;
    }

    if (INFLIGHT.has(book.id)) return INFLIGHT.get(book.id);

    const promise = (async () => {
      let result = null;
      try {
        result = await lookupOpenLibrary(book);
      } catch {
        result = null;
      }
      if (!result) {
        try {
          result = await lookupGoogleBooks(book);
        } catch {
          result = null;
        }
      }
      if (!result && book.year && Number(book.year) < 1940) {
        try {
          result = await lookupWikimediaCommons(book);
        } catch {
          result = null;
        }
      }
      // 4. Archive.org own cover image for Open Stacks classical novels
      if (!result && book.iaId) {
        result = {
          bookId: book.id,
          imageUrl: `https://archive.org/services/img/${encodeURIComponent(book.iaId)}`,
          provider: 'Internet Archive',
          editionOrIsbn: book.iaId,
          attribution: 'Cover image via Internet Archive',
          status: 'found',
          cachedAt: Date.now()
        };
      }

      if (!result) {
        result = {
          bookId: book.id,
          imageUrl: null,
          provider: 'Vellum Clothbound',
          editionOrIsbn: '',
          attribution: 'Vellum typographic edition cover',
          status: 'fallback',
          cachedAt: Date.now()
        };
      }

      MEMORY_CACHE[book.id] = result;
      saveCache();
      INFLIGHT.delete(book.id);
      window.dispatchEvent(new CustomEvent('vellum:book-meta', { detail: { bookId: book.id, meta: result } }));
      return result;
    })();

    INFLIGHT.set(book.id, promise);
    return promise;
  }

  function applyCoverToElement(coverEl, meta) {
    if (!coverEl || !meta || meta.status !== 'found' || !meta.imageUrl) return;
    if (coverEl.querySelector('.cover-artwork-img')) return;

    const img = document.createElement('img');
    img.className = 'cover-artwork-img';
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.src = meta.imageUrl;

    img.addEventListener('load', () => {
      // Reject 1x1 placeholder images returned by some cover endpoints
      if (img.naturalWidth < 20 || img.naturalHeight < 20) {
        img.remove();
        MEMORY_CACHE[meta.bookId] = { ...meta, status: 'fallback', imageUrl: null };
        saveCache();
        return;
      }
      coverEl.classList.add('has-cover-art');
      coverEl.dataset.coverProvider = meta.provider;
    });

    img.addEventListener('error', () => {
      img.remove();
      coverEl.classList.remove('has-cover-art');
      MEMORY_CACHE[meta.bookId] = { ...meta, status: 'fallback', imageUrl: null };
      saveCache();
    });

    coverEl.appendChild(img);
  }

  let observer = null;
  function observeCovers(rootEl, findBookFn) {
    if (!rootEl) return;
    const targets = rootEl.querySelectorAll('.book-cover-3d[data-cover-book-id]');
    if (!targets.length) return;

    const handleTarget = async (el) => {
      const book = findBookFn(el.dataset.coverBookId);
      if (!book) return;
      const meta = await resolveCover(book);
      applyCoverToElement(el, meta);
    };

    if (!('IntersectionObserver' in window)) {
      targets.forEach(handleTarget);
      return;
    }

    if (!observer) {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              observer.unobserve(entry.target);
              handleTarget(entry.target);
            }
          });
        },
        { rootMargin: '160px 0px' }
      );
    }

    targets.forEach((el) => {
      const cached = MEMORY_CACHE[el.dataset.coverBookId];
      if (cached && cached.status === 'found' && cached.imageUrl) {
        applyCoverToElement(el, cached);
      } else {
        observer.observe(el);
      }
    });
  }

  function getCoverMeta(bookId) {
    return MEMORY_CACHE[bookId] || null;
  }

  window.VellumCovers = {
    resolveCover,
    observeCovers,
    getCoverMeta
  };
})();

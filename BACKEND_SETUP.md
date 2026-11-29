# Optional Backend Translation Setup (Express + Google Cloud Translation)

Vellum is currently a static frontend application (`index.html`, `styles.css`, `app.js`, and modular scripts). Because API keys must never be exposed in frontend JavaScript, Vellum uses a keyless development provider (`MyMemory` via `translation.js`) by default when no backend is configured.

To connect Google Cloud Translation securely via an Express backend:

1. Create an Express endpoint `POST /api/translate` on your server:
   ```js
   // Example Express route (requires @google-cloud/translate)
   app.post('/api/translate', async (req, res) => {
     const { text, sourceLang = 'en', targetLang } = req.body;
     // Call Google Cloud Translation using process.env.GOOGLE_APPLICATION_CREDENTIALS
     // Return { translatedText, provider: 'Google Cloud Translation' }
   });
   ```
2. Set `window.VELLUM_TRANSLATE_ENDPOINT = 'https://your-server.example.com/api/translate';` before `translation.js` loads in `index.html`.
3. `translation.js` will automatically route translation requests through your backend and cache results in `localStorage` by book, chapter, target language, content hash, and provider version.

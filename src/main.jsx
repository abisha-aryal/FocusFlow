import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { checkForNewBuild } from './lib/app-version.js'
import './styles.css'

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    .then((registration) => {
      let checkingForUpdate = false
      const check = async () => {
        if (checkingForUpdate || !navigator.onLine || document.visibilityState !== 'visible') return
        checkingForUpdate = true
        try {
          registration.update().catch((error) => {
            if (navigator.onLine) console.warn('Could not check the FocusFlow service worker for updates.', error)
          })
          await checkForNewBuild({
            document,
            fetchLatestHtml: () => fetch(new URL(import.meta.env.BASE_URL, document.baseURI), {
              cache: 'no-store',
              headers: { Accept: 'text/html' },
            }),
            parseHtml: (html) => new DOMParser().parseFromString(html, 'text/html'),
            reload: () => window.location.reload(),
          })
        } catch (error) {
          if (navigator.onLine) console.warn('Could not check for a newer FocusFlow app build.', error)
        } finally {
          checkingForUpdate = false
        }
      }

      void check()
      window.addEventListener('focus', () => { void check() })
      window.addEventListener('online', () => { void check() })
      document.addEventListener('visibilitychange', () => { void check() })
    })
    .catch((error) => {
      if (navigator.onLine) console.warn('Could not register the FocusFlow service worker.', error)
    })
}

createRoot(document.getElementById('root')).render(<App />)

import React from 'react';
import { createRoot } from 'react-dom/client';
// Self-hosted fonts: bundled and precached so Bangla text renders offline.
// One family, two weights (400 body / 700 headings) keeps the font payload small;
// CSS weight 600 resolves to the 700 face (CSS font matching rounds up above 500).
import '@fontsource/hind-siliguri/bengali-400.css';
import '@fontsource/hind-siliguri/bengali-700.css';
import '@fontsource/hind-siliguri/latin-400.css';
import '@fontsource/hind-siliguri/latin-700.css';
import App from './App';
import './styles.css';
import { registerServiceWorker } from './lib/pwa';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode><App /></React.StrictMode>
);
registerServiceWorker();

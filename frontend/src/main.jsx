/**
 * Ponto de entrada do frontend.
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import App from './App.jsx';
import { iniciarPwa } from './store/pwa.js';
import './estilos/global.css';
import './estilos/app.css';

// App instalavel e aberto sem internet (ver store/pwa.js).
iniciarPwa();

createRoot(document.getElementById('raiz')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

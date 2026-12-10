/**
 * Ponto de entrada do frontend.
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import App from './App.jsx';
import { useAparencia } from './store/aparencia.js';
import { iniciarPwa } from './store/pwa.js';
import './estilos/global.css';
import './estilos/app.css';

// App instalavel e aberto sem internet (ver store/pwa.js).
iniciarPwa();

// Cores da pessoa (o tema-inicial.js ja pintou; aqui o app assume).
useAparencia.getState().iniciar();

createRoot(document.getElementById('raiz')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

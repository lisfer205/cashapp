/**
 * Aplica a aparência salva antes da tela ser desenhada.
 *
 * Roda de forma sincrona no <head> de proposito: se esperasse o
 * React carregar, quem usa tema escuro veria um flash branco.
 *
 * E uma copia enxuta de src/lib/aparencia.js (este arquivo nao
 * passa pelo Vite e nao pode importar nada). Se mudar os nomes de
 * modo ou de destaque la, mude aqui tambem.
 *
 * Sem localStorage, nada e marcado e o CSS assume o tema do
 * sistema operacional (ver global.css, secao 3).
 */
(function () {
  var raiz = document.documentElement;
  var BASE = { claro: 'claro', escuro: 'escuro', preto: 'escuro', sepia: 'claro' };
  var FUNDO = { claro: '#f2f5f7', escuro: '#0e1216', preto: '#000000', sepia: '#f4ecdf' };

  try {
    var modo = null;
    var destaque = 'verde';

    var salvo = localStorage.getItem('cashapp:aparencia');
    if (salvo) {
      var aparencia = JSON.parse(salvo) || {};
      modo = aparencia.modo;
      if (typeof aparencia.destaque === 'string') destaque = aparencia.destaque;
    } else {
      // Versao anterior: so "claro" ou "escuro".
      modo = localStorage.getItem('cashapp:tema');
    }

    raiz.setAttribute('data-destaque', destaque);

    // "automatico" (ou nada salvo): resolve pelo sistema agora.
    var tema = BASE[modo] ? modo : null;
    if (!tema && window.matchMedia) {
      tema = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
    }
    if (!tema) return;

    raiz.setAttribute('data-tema', tema);
    raiz.setAttribute('data-base', BASE[tema]);

    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) metas[i].setAttribute('content', FUNDO[tema]);
  } catch (e) {
    // localStorage bloqueado (janela anonima, cookies desligados).
    // Nao e problema: o app segue com o tema do sistema.
  }
})();

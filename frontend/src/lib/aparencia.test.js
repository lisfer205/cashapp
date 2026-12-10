// @vitest-environment jsdom

/**
 * Aparência: o que chega de fora (perfil, localStorage antigo)
 * sempre vira uma escolha válida, e a escolha vira os atributos
 * que o CSS lê.
 */

import { afterEach, beforeEach, describe, expect, test } from 'vitest';

import {
  APARENCIA_PADRAO,
  aplicarAparencia,
  baseDoTema,
  lerAparenciaLocal,
  normalizarAparencia,
  salvarAparenciaLocal,
} from './aparencia.js';

/** jsdom não tem matchMedia: simula o tema do sistema. */
function sistemaEm(escuro) {
  window.matchMedia = (consulta) => ({
    matches: consulta.includes('dark') ? escuro : !escuro,
    addEventListener() {},
    removeEventListener() {},
  });
}

beforeEach(() => {
  localStorage.clear();
  sistemaEm(false);
  for (const nome of ['data-tema', 'data-base', 'data-destaque']) {
    document.documentElement.removeAttribute(nome);
  }
});

afterEach(() => {
  delete window.matchMedia;
});

describe('normalizarAparencia', () => {
  test('aceita o que está na lista', () => {
    expect(normalizarAparencia({ modo: 'sepia', destaque: 'roxo' })).toEqual({
      modo: 'sepia',
      destaque: 'roxo',
    });
  });

  test('valor desconhecido ou ausente cai no padrão, campo a campo', () => {
    expect(normalizarAparencia(null)).toEqual(APARENCIA_PADRAO);
    expect(normalizarAparencia({ modo: 'neon', destaque: 'azul' })).toEqual({
      modo: 'automatico',
      destaque: 'azul',
    });
    // "toString" existe em todo objeto: não pode passar por válido.
    expect(normalizarAparencia({ modo: 'toString' }).modo).toBe('automatico');
  });
});

describe('cópia local', () => {
  test('sem nada salvo, é o padrão', () => {
    expect(lerAparenciaLocal()).toEqual(APARENCIA_PADRAO);
  });

  test('quem escolheu escuro na versão anterior continua no escuro', () => {
    localStorage.setItem('cashapp:tema', 'escuro');
    expect(lerAparenciaLocal()).toEqual({ modo: 'escuro', destaque: 'verde' });
  });

  test('salvar substitui a chave antiga', () => {
    localStorage.setItem('cashapp:tema', 'escuro');
    salvarAparenciaLocal({ modo: 'preto', destaque: 'rosa' });

    expect(localStorage.getItem('cashapp:tema')).toBeNull();
    expect(lerAparenciaLocal()).toEqual({ modo: 'preto', destaque: 'rosa' });
  });

  test('JSON estragado não quebra a abertura do app', () => {
    localStorage.setItem('cashapp:aparencia', '{estragado');
    expect(lerAparenciaLocal()).toEqual(APARENCIA_PADRAO);
  });
});

describe('aplicarAparencia', () => {
  test('preto é da família escura; sépia, da clara', () => {
    expect(baseDoTema('preto')).toBe('escuro');
    expect(baseDoTema('sepia')).toBe('claro');
  });

  test('marca tema, família e destaque no <html>', () => {
    aplicarAparencia({ modo: 'preto', destaque: 'laranja' });
    const raiz = document.documentElement;

    expect(raiz.getAttribute('data-tema')).toBe('preto');
    expect(raiz.getAttribute('data-base')).toBe('escuro');
    expect(raiz.getAttribute('data-destaque')).toBe('laranja');
  });

  test('automático resolve pelo sistema', () => {
    sistemaEm(true);
    aplicarAparencia({ modo: 'automatico', destaque: 'verde' });
    expect(document.documentElement.getAttribute('data-tema')).toBe('escuro');

    sistemaEm(false);
    aplicarAparencia({ modo: 'automatico', destaque: 'verde' });
    expect(document.documentElement.getAttribute('data-tema')).toBe('claro');
  });

  test('a barra do navegador acompanha o fundo do tema', () => {
    const meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    document.head.appendChild(meta);

    aplicarAparencia({ modo: 'sepia', destaque: 'verde' });
    expect(meta.getAttribute('content')).toBe('#f4ecdf');

    meta.remove();
  });
});

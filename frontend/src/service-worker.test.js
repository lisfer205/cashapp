/**
 * O service worker (pwa/service-worker.js), rodado num navegador
 * de mentira: "caches", "fetch" e os eventos sao simulados aqui.
 *
 * Confere o que importa para o app abrir sem internet -- e para ele
 * nunca atrapalhar o que nao e dele (a API do GitHub).
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

const ESCOPO = 'https://familia.github.io/cashapp/';
const ARQUIVOS = ['index.html', 'assets/index-abc.js', 'icone.svg'];

/** Sobe o service worker com a lista de arquivos de um "build". */
function subir({ versao = 'v2', cachesExistentes = [] } = {}) {
  const codigo = readFileSync(fileURLToPath(new URL('../pwa/service-worker.js', import.meta.url)), 'utf8')
    .replace("'__VERSAO__'", JSON.stringify(versao))
    .replace('__ARQUIVOS__', JSON.stringify(ARQUIVOS));

  /** nome do cache -> Map(url -> Response) */
  const guardados = new Map(cachesExistentes.map((nome) => [nome, new Map()]));
  const caches = {
    open: async (nome) => {
      if (!guardados.has(nome)) guardados.set(nome, new Map());
      const cache = guardados.get(nome);
      return {
        addAll: async (pedidos) => {
          for (const pedido of pedidos) cache.set(pedido.url, new Response(`conteúdo de ${pedido.url}`));
        },
      };
    },
    match: async (pedido) => {
      const url = typeof pedido === 'string' ? pedido : pedido.url ?? String(pedido);
      for (const cache of guardados.values()) if (cache.has(url)) return cache.get(url).clone();
      return undefined;
    },
    keys: async () => [...guardados.keys()],
    delete: async (nome) => guardados.delete(nome),
  };

  const ouvintes = {};
  const self = {
    registration: { scope: ESCOPO },
    clients: { claim: vi.fn(async () => {}) },
    skipWaiting: vi.fn(),
    addEventListener: (tipo, funcao) => {
      ouvintes[tipo] = funcao;
    },
  };
  const rede = vi.fn(async (pedido) => new Response(`da rede: ${pedido.url}`));

  new Function('self', 'caches', 'fetch', codigo)(self, caches, rede);

  /** Dispara um evento e espera o que ele mandou esperar. */
  async function disparar(tipo, dados = {}) {
    let espera = Promise.resolve();
    let resposta;
    ouvintes[tipo]({
      ...dados,
      waitUntil: (promessa) => {
        espera = promessa;
      },
      respondWith: (promessa) => {
        resposta = promessa;
      },
    });
    await espera;
    return resposta ? await resposta : undefined;
  }

  return { disparar, guardados, self, rede };
}

describe('service worker', () => {
  it('ao instalar, guarda todos os arquivos do app, direto da rede', async () => {
    const { disparar, guardados } = await subir();
    await disparar('install');

    expect([...guardados.get('cashapp-v2').keys()]).toEqual(ARQUIVOS.map((a) => `${ESCOPO}${a}`));
  });

  it('sem internet, qualquer tela do app abre o index.html guardado', async () => {
    const { disparar, rede } = await subir();
    await disparar('install');

    // O Request de navegacao nao se cria com mode "navigate" fora
    // do navegador; o que importa ao service worker e o campo.
    const pedido = { method: 'GET', url: `${ESCOPO}metas`, mode: 'navigate' };
    const resposta = await disparar('fetch', { request: pedido });

    expect(await resposta.text()).toBe(`conteúdo de ${ESCOPO}index.html`);
    expect(rede).not.toHaveBeenCalled();
  });

  it('arquivos do app vêm do aparelho', async () => {
    const { disparar, rede } = await subir();
    await disparar('install');

    const resposta = await disparar('fetch', { request: new Request(`${ESCOPO}assets/index-abc.js`) });
    expect(await resposta.text()).toBe(`conteúdo de ${ESCOPO}assets/index-abc.js`);
    expect(rede).not.toHaveBeenCalled();
  });

  it('não toca na API do GitHub (os dados seguem direto para a rede)', async () => {
    const { disparar } = await subir();
    await disparar('install');

    const resposta = await disparar('fetch', {
      request: new Request('https://api.github.com/repos/familia/cashapp-dados/git/ref/heads/main'),
    });
    expect(resposta).toBeUndefined();
  });

  it('não toca em gravações nem em outros sites do mesmo domínio', async () => {
    const { disparar } = await subir();

    expect(await disparar('fetch', { request: new Request(`${ESCOPO}x`, { method: 'POST' }) })).toBeUndefined();
    expect(await disparar('fetch', { request: new Request('https://familia.github.io/outro-site/') })).toBeUndefined();
  });

  it('ao ativar, apaga as versões anteriores do app, e só elas', async () => {
    const { disparar, guardados, self } = await subir({ cachesExistentes: ['cashapp-v1', 'outra-coisa'] });
    await disparar('install');
    await disparar('activate');

    expect([...guardados.keys()].sort()).toEqual(['cashapp-v2', 'outra-coisa']);
    expect(self.clients.claim).toHaveBeenCalled();
  });

  it('versão nova espera; só troca quando o app pede', async () => {
    const { disparar, self } = await subir();
    await disparar('install');
    expect(self.skipWaiting).not.toHaveBeenCalled();

    await disparar('message', { data: 'atualizar' });
    expect(self.skipWaiting).toHaveBeenCalled();
  });
});

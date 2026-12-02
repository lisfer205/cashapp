/**
 * ===============================================================
 * Service worker do Cashapp
 *
 * MODELO. O build (vite.config.js) preenche VERSAO e ARQUIVOS e
 * grava o resultado em dist/sw.js. Nao existe em desenvolvimento.
 *
 * O que ele faz: guarda o app (HTML, JavaScript, CSS, icones) no
 * aparelho na primeira visita, e dali em diante serve tudo do
 * aparelho -- com ou sem internet. Os DADOS nao passam por aqui:
 * vem da API do GitHub (outro endereco, que ele nem toca) e da
 * copia no IndexedDB (ver src/nuvem/copia.js).
 *
 * Versao nova do app: o navegador baixa este arquivo de novo de
 * tempos em tempos. Mudou (cada build tem a sua lista), ele baixa
 * a versao nova inteira e ESPERA. O app mostra "Nova versão" e so
 * troca quando a pessoa toca -- nunca no meio de um lancamento.
 * ===============================================================
 */

const VERSAO = '__VERSAO__';
const ARQUIVOS = __ARQUIVOS__;

const PREFIXO = 'cashapp-';
const CACHE = `${PREFIXO}${VERSAO}`;

/** A pasta do app (ex.: https://usuario.github.io/cashapp/). */
const BASE = self.registration.scope;

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(CACHE).then((cache) =>
      // "reload": direto da rede, sem passar pelo cache HTTP -- senao
      // poderia guardar um arquivo da versao anterior.
      cache.addAll(ARQUIVOS.map((arquivo) => new Request(new URL(arquivo, BASE), { cache: 'reload' }))),
    ),
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    (async () => {
      // Apaga as versoes anteriores do app.
      for (const nome of await caches.keys()) {
        if (nome.startsWith(PREFIXO) && nome !== CACHE) await caches.delete(nome);
      }
      await self.clients.claim();
    })(),
  );
});

/** O app pediu para trocar de versao (a pessoa tocou em "Atualizar"). */
self.addEventListener('message', (evento) => {
  if (evento.data === 'atualizar') self.skipWaiting();
});

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;
  if (pedido.method !== 'GET') return;

  // So o que e do app. A API do GitHub segue direto para a rede.
  if (!pedido.url.startsWith(BASE)) return;

  // Abrir uma tela (/, /metas, link de convite...): e sempre o
  // mesmo index.html; quem escolhe a tela e o app.
  if (pedido.mode === 'navigate') {
    evento.respondWith(
      caches.match(new URL('index.html', BASE)).then((guardado) => guardado ?? fetch(pedido)),
    );
    return;
  }

  evento.respondWith(caches.match(pedido).then((guardado) => guardado ?? fetch(pedido)));
});

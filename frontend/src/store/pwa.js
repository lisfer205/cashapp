/**
 * ===============================================================
 * O app instalado: versao nova e botao de instalar
 *
 * Duas coisas que o navegador sabe e a tela precisa saber:
 *
 *   atualizacaoDisponivel  uma versao nova do app ja foi baixada e
 *                          espera a pessoa tocar em "Atualizar"
 *                          (ver pwa/service-worker.js)
 *   podeInstalar           o navegador oferece instalar o app
 *                          (Chrome/Android; o iPhone nao avisa, la
 *                          e pelo menu Compartilhar)
 *
 * Nada disso existe em desenvolvimento: o service worker so e
 * gerado no build.
 * ===============================================================
 */

import { create } from 'zustand';

let registro = null;
let pedidoDeInstalacao = null;
/** Recarregar so quando FOI a pessoa que pediu a troca de versao. */
let trocandoDeVersao = false;

export const usePwa = create((definir) => ({
  atualizacaoDisponivel: false,
  podeInstalar: false,

  /** Troca para a versao nova (recarrega a pagina). */
  atualizar() {
    if (!registro?.waiting) return;
    trocandoDeVersao = true;
    registro.waiting.postMessage('atualizar');
  },

  /** Abre a janela de instalar do navegador. */
  async instalar() {
    if (!pedidoDeInstalacao) return;
    pedidoDeInstalacao.prompt();
    await pedidoDeInstalacao.userChoice.catch(() => null);
    pedidoDeInstalacao = null;
    definir({ podeInstalar: false });
  },
}));

/** Chamado uma vez, quando o app abre. */
export function iniciarPwa() {
  if (typeof window === 'undefined') return;

  // O Chrome avisa que o app pode ser instalado. Guardamos o aviso
  // para o botao "Instalar o app" (em Mais), em vez da faixa
  // automatica do navegador, que aparece em hora errada.
  window.addEventListener('beforeinstallprompt', (evento) => {
    evento.preventDefault();
    pedidoDeInstalacao = evento;
    usePwa.setState({ podeInstalar: true });
  });
  window.addEventListener('appinstalled', () => {
    pedidoDeInstalacao = null;
    usePwa.setState({ podeInstalar: false });
  });

  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  const base = import.meta.env.BASE_URL;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (trocandoDeVersao) window.location.reload();
  });

  window.addEventListener('load', async () => {
    try {
      registro = await navigator.serviceWorker.register(`${base}sw.js`, { scope: base });
    } catch {
      // Sem service worker o app funciona igual, so nao abre offline.
      return;
    }

    const avisarSeHouver = () => {
      // "controller" existe = ja havia uma versao rodando. Na
      // primeira visita nao ha o que avisar.
      if (registro.waiting && navigator.serviceWorker.controller) {
        usePwa.setState({ atualizacaoDisponivel: true });
      }
    };

    avisarSeHouver();
    registro.addEventListener('updatefound', () => {
      const nova = registro.installing;
      nova?.addEventListener('statechange', () => {
        if (nova.state === 'installed') avisarSeHouver();
      });
    });

    // App instalado fica dias aberto em segundo plano: ao voltar
    // para ele, confere se saiu versao nova.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') registro.update().catch(() => {});
    });
  });
}

/**
 * ===============================================================
 * Porta de entrada dos dados
 *
 * As telas e os stores pedem dados por caminho, como sempre
 * pediram: pedir('/api/lancamentos', { metodo: 'POST', ... }).
 *
 * Antes, isso virava uma requisicao para o servidor de casa.
 * Agora o "servidor" roda dentro do proprio navegador
 * (src/servidor/) e guarda os dados no GitHub. Esta funcao so
 * entrega o pedido a ele.
 *
 * Manter a mesma porta foi deliberado: nenhuma tela precisou
 * saber que o servidor mudou de lugar.
 * ===============================================================
 */

import { ErroDaApi } from './erro.js';

export { ErroDaApi };

/** O servidor local em uso. Definido quando o app abre. */
let servidor = null;

/**
 * Liga (ou desliga, com null) o servidor que atende os pedidos.
 *
 * @param {{pedir: (caminho: string, opcoes?: object) => Promise<unknown>} | null} novo
 */
export function definirServidor(novo) {
  servidor = novo;
}

/** O servidor atual, para quem precisa de mais do que pedir(). */
export function servidorAtual() {
  return servidor;
}

/**
 * Faz um pedido ao servidor local.
 *
 * @param {string} caminho  ex.: "/api/lancamentos"
 * @param {{metodo?: string, corpo?: unknown}} [opcoes]
 */
export async function pedir(caminho, opcoes = {}) {
  if (!servidor) {
    // 401 de proposito: e o mesmo sinal de "ninguem entrou" que o
    // servidor antigo dava, e as telas ja sabem o que fazer com ele.
    throw new ErroDaApi('Este aparelho ainda não está ligado a nenhum grupo.', {
      codigo: 'nao_configurado',
      status: 401,
    });
  }

  return servidor.pedir(caminho, opcoes);
}

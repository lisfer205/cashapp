/**
 * ===============================================================
 * Erro das regras de negocio
 *
 * Mesmo nome e mesma assinatura do erro do servidor antigo
 * (status, mensagem, codigo), para as regras de validacao terem
 * vindo de la sem mudar uma linha.
 *
 * E um ErroDaApi: as telas ja sabiam mostrar esse tipo de erro,
 * e continuam sabendo -- para elas, nada mudou.
 *
 * O status HTTP continua existindo mesmo sem HTTP nenhum, porque
 * ainda diz o tipo do problema de um jeito que todo mundo conhece:
 * 400 dado invalido, 403 sem permissao, 404 nao existe.
 * ===============================================================
 */

import { ErroDaApi } from '../../lib/erro.js';

export class ErroHttp extends ErroDaApi {
  /**
   * @param {number} status
   * @param {string} mensagem  em portugues, pronta para a tela
   * @param {string} [codigo]
   */
  constructor(status, mensagem, codigo) {
    super(mensagem, { codigo: codigo ?? 'erro_generico', status });
    this.name = 'ErroHttp';
  }
}

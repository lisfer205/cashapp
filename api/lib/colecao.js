/**
 * ===============================================================
 * Rotas de colecao
 *
 * Lancamentos, categorias, metas, patrimonio e emprestimos tem a
 * mesma forma: criar, editar, arquivar. Em vez de cinco arquivos
 * quase iguais (e cinco chances de esquecer uma verificacao de
 * permissao num deles), existe esta fabrica.
 *
 * O que ela garante para TODAS as colecoes, sem excecao:
 *
 *   - so entra quem tem sessao valida
 *   - so mexe nos dados do proprio grupo
 *   - o corpo da requisicao passa por um validador antes de
 *     encostar no arquivo
 *   - nada e apagado: DELETE arquiva
 *   - id, datas e autoria sao definidos pelo servidor, nunca
 *     aceitos do navegador
 * ===============================================================
 */

import { randomUUID } from 'node:crypto';

import { atualizarEstado, lerEstado, perfisDoGrupo } from './bd.js';
import { ErroHttp, lerCorpoJson, responderJson } from './http.js';
import { pode } from './permissoes.js';
import { exigirPermissao, exigirSessao } from './sessao.js';

/**
 * Monta o contexto usado pelos validadores.
 *
 * @param {import('node:http').IncomingMessage} req
 * @param {{permissao?: string}} [opcoes]
 */
export async function contextoDoGrupo(req, { permissao } = {}) {
  const sessao = permissao ? await exigirPermissao(req, permissao) : await exigirSessao(req);
  const estado = await lerEstado(sessao.grupo.id);

  // Perfis inativos continuam valendo como referencia: um
  // lancamento antigo aponta para quem ja saiu do grupo, e isso
  // precisa continuar funcionando.
  const perfis = perfisDoGrupo(sessao.banco, sessao.grupo.id, { incluirInativos: true });

  return {
    sessao,
    estado,
    perfis,
    perfisIds: perfis.map((p) => p.id),
    metasIds: (estado.metas ?? []).map((m) => m.id),
  };
}

/** Acha um item da colecao ou devolve 404. */
function acharOuFalhar(colecao, id, nomeAmigavel) {
  const item = (colecao ?? []).find((i) => i.id === id);
  if (!item) {
    throw new ErroHttp(404, `${nomeAmigavel} não foi encontrado.`, 'nao_encontrado');
  }
  return item;
}

/**
 * Registra criar / editar / arquivar para uma colecao.
 *
 * @param {object} roteador
 * @param {{
 *   caminho: string,
 *   chave: string,
 *   nomeAmigavel: string,
 *   validar: (bruto: object, contexto: object) => object,
 *   permissao?: string,
 *   permissaoParaOutros?: string,
 *   permissaoParaEditarAlheio?: string,
 *   camposIniciais?: (contexto: object) => object
 * }} opcoes
 */
export function registrarColecao(roteador, opcoes) {
  const {
    caminho,
    chave,
    nomeAmigavel,
    validar,
    permissao,
    permissaoParaOutros,
    permissaoParaEditarAlheio,
    camposIniciais,
  } = opcoes;

  /**
   * Envolver outra pessoa e uma permissao a parte.
   *
   * Vale tanto para o dono do registro quanto para a divisao: sem
   * isso, qualquer um do grupo jogaria gastos no limite alheio, e
   * o limite individual perderia o sentido.
   *
   * Quem tem a permissao escolhe quem quiser -- inclusive sem se
   * incluir, que e lancar em nome de outra pessoa. Quem nao tem
   * so registra para si mesmo, sozinho.
   */
  function conferirCriacaoParaOutro(item, sessao) {
    if (!permissaoParaOutros) return;
    if (pode(sessao.perfil, permissaoParaOutros)) return;

    const envolvidos = new Set([
      item.perfil_id,
      ...(item.divisao ?? []).map((parte) => parte.perfil_id),
    ]);

    envolvidos.delete(sessao.perfil.id);
    if (envolvidos.size === 0) return;

    throw new ErroHttp(
      403,
      'Você só pode registrar lançamentos para você mesmo.',
      'sem_permissao',
    );
  }

  /** Mexer no registro de outra pessoa e outra permissao. */
  function conferirEdicaoAlheia(existente, sessao) {
    if (!permissaoParaEditarAlheio) return;
    if (existente.perfil_id === sessao.perfil.id) return;
    if (pode(sessao.perfil, permissaoParaEditarAlheio)) return;

    throw new ErroHttp(
      403,
      'Você não tem permissão para mexer no registro de outra pessoa.',
      'sem_permissao',
    );
  }

  // ---- Criar ----
  roteador.post(caminho, async (req, res) => {
    const contexto = await contextoDoGrupo(req, { permissao });
    const dados = validar(await lerCorpoJson(req), contexto);

    conferirCriacaoParaOutro(dados, contexto.sessao);

    const agora = new Date().toISOString();
    const item = {
      id: randomUUID(),
      grupo_id: contexto.sessao.grupo.id,
      ...(camposIniciais ? camposIniciais(contexto) : {}),
      ...dados,
      arquivado: false,
      criado_em: agora,
      atualizado_em: agora,
      criado_por_perfil_id: contexto.sessao.perfil.id,
    };

    await atualizarEstado(contexto.sessao.grupo.id, (estado) => {
      if (!estado[chave]) estado[chave] = [];
      estado[chave].push(item);
    });

    responderJson(res, 201, { item });
  });

  // ---- Editar ----
  roteador.patch(`${caminho}/:id`, async (req, res, { parametros }) => {
    const contexto = await contextoDoGrupo(req, { permissao });
    const existente = acharOuFalhar(contexto.estado[chave], parametros.id, nomeAmigavel);

    conferirEdicaoAlheia(existente, contexto.sessao);

    const dados = validar(await lerCorpoJson(req), contexto);
    // Nao da para "mover" um registro para outra pessoa sem ter a
    // permissao de registrar em nome dela.
    conferirCriacaoParaOutro(dados, contexto.sessao);

    let atualizado;

    await atualizarEstado(contexto.sessao.grupo.id, (estado) => {
      const item = acharOuFalhar(estado[chave], existente.id, nomeAmigavel);

      // Os campos de controle nao vem do navegador: id, autoria e
      // data de criacao sao do servidor.
      Object.assign(item, dados, { atualizado_em: new Date().toISOString() });
      atualizado = item;
    });

    responderJson(res, 200, { item: atualizado });
  });

  // ---- Arquivar ----
  roteador.delete(`${caminho}/:id`, async (req, res, { parametros }) => {
    const contexto = await contextoDoGrupo(req, { permissao });
    const existente = acharOuFalhar(contexto.estado[chave], parametros.id, nomeAmigavel);

    conferirEdicaoAlheia(existente, contexto.sessao);

    let arquivado;

    await atualizarEstado(contexto.sessao.grupo.id, (estado) => {
      const item = acharOuFalhar(estado[chave], existente.id, nomeAmigavel);

      /**
       * Arquivar em vez de apagar.
       *
       * Apagar um lancamento de marco mudaria o resumo de marco,
       * que voce ja leu e ja usou para tomar decisao. O historico
       * precisa continuar batendo com o que foi mostrado na epoca.
       */
      item.arquivado = true;
      item.arquivado_em = new Date().toISOString();
      arquivado = item;
    });

    responderJson(res, 200, { item: arquivado });
  });
}

export { acharOuFalhar };

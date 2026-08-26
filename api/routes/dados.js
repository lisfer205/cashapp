/**
 * ===============================================================
 * Rotas de dados
 *
 * Uma rota de leitura (GET /api/dados) e um punhado de rotas de
 * escrita.
 *
 * Por que uma leitura so, trazendo tudo: as finanças de uma
 * familia cabem tranquilamente em memoria — sao alguns milhares
 * de registros por ano, nao milhoes. Trazer tudo de uma vez
 * simplifica o app inteiro: os calculos rodam localmente, as
 * telas trocam de periodo sem esperar rede, e o modo offline da
 * Fase 5 vem quase de graca.
 *
 * Se um dia isso ficar pesado, o lugar de paginar e aqui — sem
 * mexer em nenhuma tela.
 * ===============================================================
 */

import { randomUUID } from 'node:crypto';

import {
  atualizarBanco,
  atualizarEstado,
  criarPerfil,
  lerEstado,
  perfilPorId,
  perfisDoGrupo,
} from '../lib/bd.js';
import { acharOuFalhar, contextoDoGrupo, registrarColecao } from '../lib/colecao.js';
import {
  validarAporte,
  validarAvaliacao,
  validarCategoria,
  validarConfigVersion,
  validarEmprestimo,
  validarFormaPagamento,
  validarGrupo,
  validarLancamento,
  validarMeta,
  validarPagamento,
  validarPatrimonio,
  validarPerfil,
} from '../lib/entidades.js';
import { ErroHttp, lerCorpoJson, responderJson } from '../lib/http.js';
import { exigirAdmin, exigirSessao } from '../lib/sessao.js';
import { corpoObjeto, lista } from '../lib/validacao.js';

/** Campos do perfil que saem para o frontend. */
function resumoDePerfil(perfil) {
  return {
    id: perfil.id,
    nome: perfil.nome,
    avatar_cor: perfil.avatar_cor,
    papel: perfil.papel,
    ativo: perfil.ativo,
  };
}

export function registrarRotasDeDados(roteador) {
  // =============================================================
  // Leitura
  // =============================================================

  roteador.get('/api/dados', async (req, res) => {
    const { perfil, grupo, banco } = await exigirSessao(req);
    const estado = await lerEstado(grupo.id);

    responderJson(res, 200, {
      grupo: {
        id: grupo.id,
        nome: grupo.nome,
        moeda: grupo.moeda,
        configuracoes_versionadas: grupo.configuracoes_versionadas ?? [],
      },
      perfil: resumoDePerfil(perfil),
      perfis: perfisDoGrupo(banco, grupo.id, { incluirInativos: true }).map(resumoDePerfil),
      categorias: estado.categorias ?? [],
      formas_pagamento: estado.formas_pagamento ?? [],
      lancamentos: estado.lancamentos ?? [],
      metas: estado.metas ?? [],
      patrimonio: estado.patrimonio ?? [],
      emprestimos: estado.emprestimos ?? [],
    });
  });

  // =============================================================
  // Colecoes
  // =============================================================

  /**
   * Lancamentos: a unica colecao que membro comum pode alterar —
   * e apenas os proprios, conforme o papel descrito no briefing.
   */
  registrarColecao(roteador, {
    caminho: '/api/lancamentos',
    chave: 'lancamentos',
    nomeAmigavel: 'O lançamento',
    validar: validarLancamento,
    apenasProprioPerfil: true,
  });

  registrarColecao(roteador, {
    caminho: '/api/categorias',
    chave: 'categorias',
    nomeAmigavel: 'A categoria',
    validar: validarCategoria,
    somenteAdmin: true,
  });

  registrarColecao(roteador, {
    caminho: '/api/formas-pagamento',
    chave: 'formas_pagamento',
    nomeAmigavel: 'A forma de pagamento',
    validar: validarFormaPagamento,
    somenteAdmin: true,
  });

  registrarColecao(roteador, {
    caminho: '/api/metas',
    chave: 'metas',
    nomeAmigavel: 'A meta',
    validar: validarMeta,
    somenteAdmin: true,
    camposIniciais: () => ({ historico_aportes: [] }),
  });

  registrarColecao(roteador, {
    caminho: '/api/patrimonio',
    chave: 'patrimonio',
    nomeAmigavel: 'O bem',
    validar: validarPatrimonio,
    somenteAdmin: true,
    camposIniciais: () => ({ historico_valores: [], aportes: [] }),
  });

  registrarColecao(roteador, {
    caminho: '/api/emprestimos',
    chave: 'emprestimos',
    nomeAmigavel: 'O empréstimo',
    validar: validarEmprestimo,
    somenteAdmin: true,
    camposIniciais: () => ({ pagamentos: [], status: 'pendente' }),
  });

  // =============================================================
  // Lancamentos em lote (parcelamento e recorrencia)
  // =============================================================

  /**
   * Recebe varios lancamentos de uma vez.
   *
   * Uma compra em 12x vira 12 lancamentos. Quem calcula as datas
   * e divide os centavos e o frontend (frontend/src/lib/cartao.js),
   * porque e la que mora toda a regra de negocio testada. O
   * servidor valida cada item exatamente como validaria um
   * lancamento avulso — nada entra sem passar pela mesma peneira.
   *
   * Grava tudo ou nada: uma parcela invalida no meio nao pode
   * deixar meia compra registrada.
   */
  roteador.post('/api/lancamentos/lote', async (req, res) => {
    const contexto = await contextoDoGrupo(req);
    const corpo = corpoObjeto(await lerCorpoJson(req));
    const brutos = lista(corpo.lancamentos, 'os lançamentos', { max: 120, obrigatorio: true });

    if (brutos.length === 0) {
      throw new ErroHttp(400, 'Nenhum lançamento foi enviado.', 'lote_vazio');
    }

    const agora = new Date().toISOString();
    const ehAdmin = contexto.sessao.perfil.papel === 'admin';

    const itens = brutos.map((bruto) => {
      const dados = validarLancamento(bruto, contexto);

      if (!ehAdmin && dados.perfil_id !== contexto.sessao.perfil.id) {
        throw new ErroHttp(
          403,
          'Você só pode registrar lançamentos no seu próprio perfil.',
          'sem_permissao',
        );
      }

      return {
        id: randomUUID(),
        grupo_id: contexto.sessao.grupo.id,
        ...dados,
        arquivado: false,
        criado_em: agora,
        atualizado_em: agora,
        criado_por_perfil_id: contexto.sessao.perfil.id,
      };
    });

    await atualizarEstado(contexto.sessao.grupo.id, (estado) => {
      if (!estado.lancamentos) estado.lancamentos = [];
      estado.lancamentos.push(...itens);
    });

    responderJson(res, 201, { itens });
  });

  // =============================================================
  // Aportes, avaliacoes e pagamentos
  //
  // Sao acrescimos ao historico, nunca substituicoes: e o
  // historico que permite responder "quando foi que isso mudou?".
  // =============================================================

  roteador.post('/api/metas/:id/aportes', async (req, res, { parametros }) => {
    const contexto = await contextoDoGrupo(req);
    const aporte = validarAporte(await lerCorpoJson(req), contexto);

    let meta;

    await atualizarEstado(contexto.sessao.grupo.id, (estado) => {
      meta = acharOuFalhar(estado.metas, parametros.id, 'A meta');

      if (!meta.historico_aportes) meta.historico_aportes = [];
      meta.historico_aportes.push({ ...aporte, registrado_em: new Date().toISOString() });

      meta.valor_acumulado = (meta.valor_acumulado ?? 0) + aporte.valor;
      // Bateu o alvo: marca sozinha, sem esperar alguem lembrar.
      if (meta.valor_acumulado >= meta.valor_alvo) meta.concluida = true;

      meta.atualizado_em = new Date().toISOString();
    });

    responderJson(res, 201, { item: meta });
  });

  roteador.post('/api/patrimonio/:id/avaliacoes', async (req, res, { parametros }) => {
    const contexto = await contextoDoGrupo(req, { admin: true });
    const avaliacao = validarAvaliacao(await lerCorpoJson(req));

    let bem;

    await atualizarEstado(contexto.sessao.grupo.id, (estado) => {
      bem = acharOuFalhar(estado.patrimonio, parametros.id, 'O bem');

      if (!bem.historico_valores) bem.historico_valores = [];
      bem.historico_valores.push(avaliacao);
      bem.historico_valores.sort((a, b) => (a.data < b.data ? -1 : 1));

      // A avaliacao mais recente vira o valor de referencia; a
      // projecao automatica passa a contar a partir dela.
      bem.valor_atual = bem.historico_valores.at(-1).valor;
      bem.atualizado_em = new Date().toISOString();
    });

    responderJson(res, 201, { item: bem });
  });

  roteador.post('/api/emprestimos/:id/pagamentos', async (req, res, { parametros }) => {
    const contexto = await contextoDoGrupo(req, { admin: true });
    const pagamento = validarPagamento(await lerCorpoJson(req));

    let emprestimo;

    await atualizarEstado(contexto.sessao.grupo.id, (estado) => {
      emprestimo = acharOuFalhar(estado.emprestimos, parametros.id, 'O empréstimo');

      if (!emprestimo.pagamentos) emprestimo.pagamentos = [];
      emprestimo.pagamentos.push(pagamento);
      emprestimo.pagamentos.sort((a, b) => (a.data < b.data ? -1 : 1));

      const pago = emprestimo.pagamentos.reduce((soma, p) => soma + p.valor, 0);
      emprestimo.status =
        pago >= emprestimo.valor_original ? 'quitado' : pago > 0 ? 'parcial' : 'pendente';

      emprestimo.atualizado_em = new Date().toISOString();
    });

    responderJson(res, 201, { item: emprestimo });
  });

  // =============================================================
  // Configuracao versionada
  // =============================================================

  /**
   * Cria uma versao nova da configuracao.
   *
   * Nunca substitui a anterior — este e o coracao da arquitetura.
   * A lista so cresce, e cada calculo escolhe a versao que valia
   * na data que ele esta calculando.
   */
  roteador.post('/api/configuracoes', async (req, res) => {
    const contexto = await contextoDoGrupo(req, { admin: true });
    const versao = validarConfigVersion(await lerCorpoJson(req), contexto);

    const nova = {
      id: randomUUID(),
      ...versao,
      criada_em: new Date().toISOString(),
      criada_por_perfil_id: contexto.sessao.perfil.id,
    };

    await atualizarBanco((banco) => {
      const grupo = banco.grupos.find((g) => g.id === contexto.sessao.grupo.id);
      if (!grupo) throw new ErroHttp(404, 'Grupo não encontrado.', 'nao_encontrado');

      if (!grupo.configuracoes_versionadas) grupo.configuracoes_versionadas = [];
      grupo.configuracoes_versionadas.push(nova);
    });

    responderJson(res, 201, { item: nova });
  });

  // =============================================================
  // Grupo e perfis
  // =============================================================

  roteador.patch('/api/grupo', async (req, res) => {
    const { grupo: grupoDaSessao } = await exigirAdmin(req);
    const dados = validarGrupo(await lerCorpoJson(req));

    let atualizado;

    await atualizarBanco((banco) => {
      const grupo = banco.grupos.find((g) => g.id === grupoDaSessao.id);
      if (!grupo) throw new ErroHttp(404, 'Grupo não encontrado.', 'nao_encontrado');

      Object.assign(grupo, dados);
      atualizado = { id: grupo.id, nome: grupo.nome, moeda: grupo.moeda };
    });

    responderJson(res, 200, { item: atualizado });
  });

  roteador.post('/api/perfis', async (req, res) => {
    const { grupo } = await exigirAdmin(req);
    const dados = validarPerfil(await lerCorpoJson(req));

    let novo;

    await atualizarBanco((banco) => {
      const existentes = perfisDoGrupo(banco, grupo.id, { incluirInativos: true });

      // Um limite qualquer, so para nao existir caminho para
      // encher o arquivo criando perfis sem parar.
      if (existentes.length >= 20) {
        throw new ErroHttp(400, 'Este grupo já tem perfis demais.', 'limite_de_perfis');
      }

      novo = criarPerfil(banco, {
        grupoId: grupo.id,
        nome: dados.nome,
        avatarCor: dados.avatar_cor,
        papel: dados.papel,
      });
    });

    responderJson(res, 201, { item: resumoDePerfil(novo) });
  });

  roteador.patch('/api/perfis/:id', async (req, res, { parametros }) => {
    const sessao = await exigirAdmin(req);
    const dados = validarPerfil(await lerCorpoJson(req));

    let atualizado;

    await atualizarBanco((banco) => {
      const perfil = perfilPorId(banco, parametros.id);

      if (!perfil || perfil.grupo_id !== sessao.grupo.id) {
        throw new ErroHttp(404, 'Perfil não encontrado.', 'nao_encontrado');
      }

      Object.assign(perfil, {
        nome: dados.nome,
        avatar_cor: dados.avatar_cor,
        papel: dados.papel,
      });

      atualizado = perfil;
    });

    responderJson(res, 200, { item: resumoDePerfil(atualizado) });
  });

  /**
   * Desativa um perfil.
   *
   * Nao apaga: o historico dele continua nos resumos antigos. O
   * que acontece e que ele perde o acesso na hora, porque a
   * versao da sessao muda e todos os cookies dele deixam de valer.
   */
  roteador.delete('/api/perfis/:id', async (req, res, { parametros }) => {
    const sessao = await exigirAdmin(req);

    if (parametros.id === sessao.perfil.id) {
      throw new ErroHttp(
        400,
        'Você não pode desativar o seu próprio perfil.',
        'nao_pode_se_desativar',
      );
    }

    let desativado;

    await atualizarBanco((banco) => {
      const perfil = perfilPorId(banco, parametros.id);

      if (!perfil || perfil.grupo_id !== sessao.grupo.id) {
        throw new ErroHttp(404, 'Perfil não encontrado.', 'nao_encontrado');
      }

      const admins = perfisDoGrupo(banco, sessao.grupo.id).filter((p) => p.papel === 'admin');
      if (perfil.papel === 'admin' && admins.length <= 1) {
        throw new ErroHttp(
          400,
          'O grupo precisa ter pelo menos um administrador.',
          'ultimo_admin',
        );
      }

      perfil.ativo = false;
      perfil.desativado_em = new Date().toISOString();
      // Derruba as sessoes abertas deste perfil na hora.
      perfil.versao_sessao += 1;

      desativado = perfil;
    });

    responderJson(res, 200, { item: resumoDePerfil(desativado) });
  });
}

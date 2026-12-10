/**
 * ===============================================================
 * As rotas do servidor local
 *
 * Os mesmos caminhos, as mesmas regras e as mesmas respostas do
 * servidor antigo (a pasta api/, removida na Fase D; esta no
 * historico do Git) -- so que cada rota recebe
 * o modelo em memoria em vez de ler arquivos.
 *
 * Cada rota de escrita e uma funcao que ALTERA o modelo recebido.
 * Ela pode rodar mais de uma vez para o mesmo pedido: uma na hora,
 * para a tela mostrar o resultado, e de novo quando o envio ao
 * GitHub descobre que outra pessoa gravou antes (ver motor.js).
 * Por isso:
 *
 *   - nada de crypto.randomUUID() ou new Date() direto aqui: ids e
 *     datas vem de "gerar", que devolve os MESMOS valores a cada
 *     repeticao do mesmo pedido;
 *   - nada de efeito fora do modelo.
 *
 * ---------------------------------------------------------------
 * SOBRE AS PERMISSOES
 *
 * Elas continuam todas aqui, conferidas como antes. Mas e preciso
 * ser honesto sobre o que mudou: sem servidor, todo aparelho do
 * grupo tem a chave dos dados inteiros. As permissoes agora
 * organizam o uso -- impedem o engano, o clique errado, a pessoa
 * mexer no que nao e dela pelo app. Nao impedem alguem com
 * conhecimento tecnico, e com o aparelho, de ler tudo.
 * ===============================================================
 */

import {
  CORES_DE_AVATAR,
  COLECOES_FINANCEIRAS,
  criarPerfil,
  grupoDo,
  perfilPorId,
} from './modelo.js';
import {
  validarAparencia,
  validarFoto,
  validarAporte,
  validarAvaliacao,
  validarCategoria,
  validarConfigVersion,
  validarEmprestimo,
  validarFormaPagamento,
  validarGrupo,
  validarLancamento,
  validarMeta,
  validarConferencia,
  validarPagamento,
  validarPagamentoDeFatura,
  validarPatrimonio,
  validarPerfil,
} from './regras/entidades.js';
import { ErroHttp } from './regras/erros.js';
import { catalogoDeFormas } from './regras/formas.js';
import {
  PERMISSOES,
  catalogoParaTela,
  permissoesEfetivas,
  pode,
  sanearPermissoes,
} from './regras/permissoes.js';
import { codigoMoeda, corpoObjeto, lista } from './regras/validacao.js';

// ---------------------------------------------------------------
// Sessao
// ---------------------------------------------------------------

/**
 * Quem esta pedindo, e se pode.
 *
 * A "sessao" agora e so o perfil escolhido neste aparelho. Ela
 * continua sendo conferida a cada pedido: um perfil desativado
 * por outra pessoa deixa de funcionar assim que a desativacao
 * chega a este aparelho.
 *
 * @param {object} modelo
 * @param {string} perfilId
 * @param {{permissao?: string, admin?: boolean}} [exigir]
 */
export function exigirSessao(modelo, perfilId, { permissao, admin } = {}) {
  const grupo = grupoDo(modelo);
  const perfil = perfilPorId(modelo, perfilId);

  if (!grupo || !perfil || !perfil.ativo) {
    throw new ErroHttp(401, 'Voce precisa entrar para continuar.', 'nao_autenticado');
  }

  if (admin && perfil.papel !== 'admin') {
    throw new ErroHttp(403, 'Só quem é administrador do grupo pode fazer isso.', 'sem_permissao');
  }

  if (permissao && !pode(perfil, permissao)) {
    const info = PERMISSOES[permissao];
    throw new ErroHttp(
      403,
      info
        ? `Você não tem permissão para: ${info.rotulo.toLowerCase()}.`
        : 'Você não tem permissão para fazer isso.',
      'sem_permissao',
    );
  }

  return { perfil, grupo };
}

/** O contexto que os validadores esperam. */
function contextoDoGrupo(modelo, perfilId, exigir) {
  const sessao = exigirSessao(modelo, perfilId, exigir);
  return {
    sessao,
    estado: modelo,
    // Perfis inativos continuam valendo como referencia: um
    // lancamento antigo aponta para quem ja saiu do grupo.
    perfis: modelo.perfis,
    perfisIds: modelo.perfis.map((p) => p.id),
    metasIds: modelo.metas.map((m) => m.id),
  };
}

function acharOuFalhar(colecao, id, nomeAmigavel) {
  const item = (colecao ?? []).find((i) => i.id === id);
  if (!item) {
    throw new ErroHttp(404, `${nomeAmigavel} não foi encontrado.`, 'nao_encontrado');
  }
  return item;
}

/** Campos do perfil que saem para a tela. */
function resumoDePerfil(perfil, { incluirPermissoes = false } = {}) {
  return {
    id: perfil.id,
    nome: perfil.nome,
    avatar_cor: perfil.avatar_cor,
    papel: perfil.papel,
    ativo: perfil.ativo,
    convite_pendente: Boolean(perfil.convite),
    // Null enquanto a pessoa nunca escolheu: cada aparelho fica com
    // o que já tinha, em vez de ser forçado ao padrão.
    aparencia: perfil.aparencia ?? null,
    foto: perfil.foto ?? null,
    ...(incluirPermissoes ? { permissoes: permissoesEfetivas(perfil) } : {}),
  };
}

// ---------------------------------------------------------------
// Convites
//
// O convite e um link com as credenciais do grupo, montado na tela
// (ver servidor/acesso.js) -- as rotas nem veem o token. Aqui fica
// so a marca "convite pendente", para a lista de pessoas mostrar
// quem ainda nao entrou. Ela some quando a pessoa entra.
// ---------------------------------------------------------------

function marcarConvite(perfil, quemConvidou, agora) {
  perfil.convite = { criado_em: agora, criado_por_perfil_id: quemConvidou.id };
}

// ---------------------------------------------------------------
// A tabela de rotas
// ---------------------------------------------------------------

/**
 * @typedef {{
 *   modelo: object,
 *   perfilId: string,
 *   corpo: unknown,
 *   parametros: Record<string, string>,
 *   gerar: {id: () => string, agora: () => string, extra: (nome: string, criar: () => unknown) => unknown},
 * }} Pedido
 *
 * @typedef {{
 *   metodo: string,
 *   caminho: string,
 *   escrita: boolean,
 *   sincrona?: boolean,
 *   descricao?: string,
 *   executar: (pedido: Pedido) => Promise<{status: number, dados: unknown}> | {status: number, dados: unknown},
 * }} Rota
 */

/** @type {Rota[]} */
const ROTAS = [];

function ler(caminho, executar) {
  ROTAS.push({ metodo: 'GET', caminho, escrita: false, executar });
}

/**
 * @param {string} metodo
 * @param {string} caminho
 * @param {string} descricao  o que aparece no historico do GitHub
 * @param {Rota['executar']} executar
 * @param {{sincrona?: boolean}} [opcoes]
 *   "sincrona" = nao da para fazer na hora e mandar depois; espera
 *   o GitHub confirmar (ex.: importar backup).
 */
function escrever(metodo, caminho, descricao, executar, { sincrona = false } = {}) {
  ROTAS.push({ metodo, caminho, escrita: true, sincrona, descricao, executar });
}

// =============================================================
// Quem sou eu
// =============================================================

ler('/api/eu', ({ modelo, perfilId }) => {
  const { perfil, grupo } = exigirSessao(modelo, perfilId);
  return {
    status: 200,
    dados: {
      perfil: resumoDePerfil(perfil),
      grupo: { id: grupo.id, nome: grupo.nome, moeda: grupo.moeda },
      perfis: modelo.perfis.filter((p) => p.ativo).map((p) => resumoDePerfil(p)),
      passkeys: [],
    },
  };
});

ler('/api/configuracao/estado', () => ({
  status: 200,
  dados: { configurado: true, coresDisponiveis: CORES_DE_AVATAR },
}));

// =============================================================
// Leitura de tudo
// =============================================================

ler('/api/dados', ({ modelo, perfilId }) => {
  const { perfil, grupo } = exigirSessao(modelo, perfilId);
  const minhas = permissoesEfetivas(perfil);

  /**
   * "Meu" inclui a despesa que outra pessoa registrou e dividiu
   * comigo: ela pesa no meu limite, e esconde-la deixaria a barra
   * consumida por um gasto que eu nao acho em lugar nenhum.
   */
  const meu = (lancamento) =>
    lancamento.perfil_id === perfil.id ||
    (lancamento.divisao ?? []).some((parte) => parte.perfil_id === perfil.id);

  return {
    status: 200,
    dados: {
      grupo: {
        id: grupo.id,
        nome: grupo.nome,
        moeda: grupo.moeda,
        configuracoes_versionadas: grupo.configuracoes_versionadas ?? [],
        conferencias: grupo.conferencias ?? [],
      },
      perfil: resumoDePerfil(perfil, { incluirPermissoes: true }),
      perfis: modelo.perfis.map((p) =>
        resumoDePerfil(p, { incluirPermissoes: perfil.papel === 'admin' || p.id === perfil.id }),
      ),
      permissoes: minhas,
      catalogoDePermissoes: catalogoParaTela(),
      catalogoDeFormas: catalogoDeFormas(),
      categorias: modelo.categorias,
      formas_pagamento: modelo.formas_pagamento,
      lancamentos: minhas.ver_lancamentos_alheios ? modelo.lancamentos : modelo.lancamentos.filter(meu),
      metas: modelo.metas,
      patrimonio: minhas.ver_patrimonio ? modelo.patrimonio : [],
      emprestimos: minhas.ver_emprestimos ? modelo.emprestimos : [],
    },
  };
});

// =============================================================
// Colecoes: criar, editar, arquivar
// =============================================================

/**
 * Registra as tres rotas de uma colecao. Mesma fabrica do servidor
 * antigo: um lugar so para cada verificacao, em vez de cinco
 * copias quase iguais.
 */
function colecao({
  caminho,
  chave,
  nomeAmigavel,
  validar,
  permissao,
  permissaoParaOutros,
  permissaoParaEditarAlheio,
  camposIniciais,
}) {
  /** Envolver outra pessoa e uma permissao a parte. */
  function conferirCriacaoParaOutro(item, perfil) {
    if (!permissaoParaOutros || pode(perfil, permissaoParaOutros)) return;

    const envolvidos = new Set([item.perfil_id, ...(item.divisao ?? []).map((parte) => parte.perfil_id)]);
    envolvidos.delete(perfil.id);
    if (envolvidos.size === 0) return;

    throw new ErroHttp(403, 'Você só pode registrar lançamentos para você mesmo.', 'sem_permissao');
  }

  function conferirEdicaoAlheia(existente, perfil) {
    if (!permissaoParaEditarAlheio) return;
    if (existente.perfil_id === perfil.id) return;
    if (pode(perfil, permissaoParaEditarAlheio)) return;

    throw new ErroHttp(
      403,
      'Você não tem permissão para mexer no registro de outra pessoa.',
      'sem_permissao',
    );
  }

  const nome = nomeAmigavel.replace(/^(O|A) /, '').toLowerCase();

  escrever('POST', caminho, `Novo registro em ${nome}`, ({ modelo, perfilId, corpo, gerar }) => {
    const contexto = contextoDoGrupo(modelo, perfilId, { permissao });
    const dados = validar(corpo, contexto);
    conferirCriacaoParaOutro(dados, contexto.sessao.perfil);

    const agora = gerar.agora();
    const item = {
      id: gerar.id(),
      grupo_id: contexto.sessao.grupo.id,
      ...(camposIniciais ? camposIniciais() : {}),
      ...dados,
      arquivado: false,
      criado_em: agora,
      atualizado_em: agora,
      criado_por_perfil_id: contexto.sessao.perfil.id,
    };

    modelo[chave].push(item);
    return { status: 201, dados: { item } };
  });

  escrever('PATCH', `${caminho}/:id`, `Edição em ${nome}`, ({ modelo, perfilId, corpo, parametros, gerar }) => {
    const contexto = contextoDoGrupo(modelo, perfilId, { permissao });
    const item = acharOuFalhar(modelo[chave], parametros.id, nomeAmigavel);

    conferirEdicaoAlheia(item, contexto.sessao.perfil);
    const dados = validar(corpo, contexto);
    // Nao da para "mover" um registro para outra pessoa sem ter a
    // permissao de registrar em nome dela.
    conferirCriacaoParaOutro(dados, contexto.sessao.perfil);

    // id, autoria e data de criacao nao vem do formulario.
    Object.assign(item, dados, { atualizado_em: gerar.agora() });
    return { status: 200, dados: { item } };
  });

  escrever('DELETE', `${caminho}/:id`, `Exclusão em ${nome}`, ({ modelo, perfilId, parametros, gerar }) => {
    const contexto = contextoDoGrupo(modelo, perfilId, { permissao });
    const item = acharOuFalhar(modelo[chave], parametros.id, nomeAmigavel);

    conferirEdicaoAlheia(item, contexto.sessao.perfil);

    // Arquivar em vez de apagar: o resumo de marco precisa
    // continuar batendo com o que foi mostrado em marco.
    item.arquivado = true;
    item.arquivado_em = gerar.agora();
    return { status: 200, dados: { item } };
  });
}

colecao({
  caminho: '/api/lancamentos',
  chave: 'lancamentos',
  nomeAmigavel: 'O lançamento',
  validar: validarLancamento,
  permissao: 'lancar_proprio',
  permissaoParaOutros: 'lancar_por_outros',
  permissaoParaEditarAlheio: 'editar_lancamento_alheio',
});

colecao({
  caminho: '/api/categorias',
  chave: 'categorias',
  nomeAmigavel: 'A categoria',
  validar: validarCategoria,
  permissao: 'gerenciar_categorias',
});

colecao({
  caminho: '/api/formas-pagamento',
  chave: 'formas_pagamento',
  nomeAmigavel: 'A forma de pagamento',
  validar: validarFormaPagamento,
  permissao: 'gerenciar_formas',
});

colecao({
  caminho: '/api/metas',
  chave: 'metas',
  nomeAmigavel: 'A meta',
  validar: validarMeta,
  permissao: 'gerenciar_metas',
  camposIniciais: () => ({ historico_aportes: [] }),
});

colecao({
  caminho: '/api/patrimonio',
  chave: 'patrimonio',
  nomeAmigavel: 'O bem',
  validar: validarPatrimonio,
  permissao: 'gerenciar_patrimonio',
  camposIniciais: () => ({ historico_valores: [], aportes: [] }),
});

colecao({
  caminho: '/api/emprestimos',
  chave: 'emprestimos',
  nomeAmigavel: 'O empréstimo',
  validar: validarEmprestimo,
  permissao: 'gerenciar_emprestimos',
  camposIniciais: () => ({ pagamentos: [], status: 'pendente' }),
});

// =============================================================
// Lancamentos em lote (parcelamento e recorrencia)
// =============================================================

/**
 * Uma compra em 12x vira 12 lancamentos. Grava tudo ou nada: uma
 * parcela invalida no meio nao pode deixar meia compra registrada.
 */
escrever('POST', '/api/lancamentos/lote', 'Lançamentos parcelados', ({ modelo, perfilId, corpo, gerar }) => {
  const contexto = contextoDoGrupo(modelo, perfilId, { permissao: 'lancar_proprio' });
  const brutos = lista(corpoObjeto(corpo).lancamentos, 'os lançamentos', { max: 120, obrigatorio: true });

  if (brutos.length === 0) {
    throw new ErroHttp(400, 'Nenhum lançamento foi enviado.', 'lote_vazio');
  }

  const { perfil, grupo } = contexto.sessao;
  const podeLancarPorOutros = pode(perfil, 'lancar_por_outros');
  const agora = gerar.agora();

  // Valida TODOS antes de gravar qualquer um.
  const itens = brutos.map((bruto) => {
    const dados = validarLancamento(bruto, contexto);

    if (!podeLancarPorOutros) {
      const envolvidos = new Set([dados.perfil_id, ...(dados.divisao ?? []).map((parte) => parte.perfil_id)]);
      envolvidos.delete(perfil.id);
      if (envolvidos.size > 0) {
        throw new ErroHttp(403, 'Você só pode registrar lançamentos para você mesmo.', 'sem_permissao');
      }
    }

    return {
      id: gerar.id(),
      grupo_id: grupo.id,
      ...dados,
      arquivado: false,
      criado_em: agora,
      atualizado_em: agora,
      criado_por_perfil_id: perfil.id,
    };
  });

  modelo.lancamentos.push(...itens);
  return { status: 201, dados: { itens } };
});

// =============================================================
// Aportes, avaliacoes e pagamentos: acrescimos ao historico
// =============================================================

escrever('POST', '/api/metas/:id/aportes', 'Aporte em meta', ({ modelo, perfilId, corpo, parametros, gerar }) => {
  const contexto = contextoDoGrupo(modelo, perfilId, { permissao: 'gerenciar_metas' });
  const aporte = validarAporte(corpo, contexto);
  const meta = acharOuFalhar(modelo.metas, parametros.id, 'A meta');
  const agora = gerar.agora();

  if (!meta.historico_aportes) meta.historico_aportes = [];
  meta.historico_aportes.push({ ...aporte, registrado_em: agora });

  meta.valor_acumulado = (meta.valor_acumulado ?? 0) + aporte.valor;
  // Bateu o alvo: marca sozinha, sem esperar alguem lembrar.
  if (meta.valor_acumulado >= meta.valor_alvo) meta.concluida = true;
  meta.atualizado_em = agora;

  return { status: 201, dados: { item: meta } };
});

escrever('POST', '/api/patrimonio/:id/avaliacoes', 'Avaliação de bem', ({ modelo, perfilId, corpo, parametros, gerar }) => {
  contextoDoGrupo(modelo, perfilId, { permissao: 'gerenciar_patrimonio' });
  // A hora do registro decide, no saldo dos bancos, quais
  // lancamentos do mesmo dia ja estavam dentro do valor digitado.
  const avaliacao = { ...validarAvaliacao(corpo), registrado_em: gerar.agora() };
  const bem = acharOuFalhar(modelo.patrimonio, parametros.id, 'O bem');

  if (!bem.historico_valores) bem.historico_valores = [];
  bem.historico_valores.push(avaliacao);
  bem.historico_valores.sort((a, b) => (a.data < b.data ? -1 : 1));

  // A avaliacao mais recente vira o valor de referencia.
  bem.valor_atual = bem.historico_valores.at(-1).valor;
  bem.atualizado_em = gerar.agora();

  return { status: 201, dados: { item: bem } };
});

// ---- Fatura de cartao: pagar, e desfazer um pagamento errado ----

escrever('POST', '/api/formas-pagamento/:id/pagamentos', 'Pagamento de fatura', ({ modelo, perfilId, corpo, parametros, gerar }) => {
  const contexto = contextoDoGrupo(modelo, perfilId, { permissao: 'lancar_proprio' });
  const cartao = acharOuFalhar(modelo.formas_pagamento, parametros.id, 'O cartão');

  if (cartao.tipo !== 'cartao_credito') {
    throw new ErroHttp(400, 'Só cartão de crédito tem fatura para pagar.', 'sem_fatura');
  }

  const pagamento = {
    id: gerar.id(),
    ...validarPagamentoDeFatura(corpo, contexto),
    perfil_id: contexto.sessao.perfil.id,
    // A hora decide, no saldo do banco, se o pagamento ja estava
    // dentro de um saldo digitado no mesmo dia.
    registrado_em: gerar.agora(),
  };

  if (!cartao.pagamentos_fatura) cartao.pagamentos_fatura = [];
  cartao.pagamentos_fatura.push(pagamento);
  cartao.atualizado_em = gerar.agora();

  return { status: 201, dados: { item: pagamento } };
});

escrever('DELETE', '/api/formas-pagamento/:id/pagamentos/:pagamentoId', 'Pagamento de fatura desfeito', ({ modelo, perfilId, parametros, gerar }) => {
  contextoDoGrupo(modelo, perfilId, { permissao: 'lancar_proprio' });
  const cartao = acharOuFalhar(modelo.formas_pagamento, parametros.id, 'O cartão');
  const pagamento = acharOuFalhar(cartao.pagamentos_fatura, parametros.pagamentoId, 'O pagamento');

  cartao.pagamentos_fatura = cartao.pagamentos_fatura.filter((p) => p !== pagamento);
  cartao.atualizado_em = gerar.agora();

  return { status: 200, dados: { item: pagamento } };
});

// ---- Conferencia do mes ----

escrever('POST', '/api/conferencias', 'Conferência dos saldos', ({ modelo, perfilId, corpo, gerar }) => {
  const contexto = contextoDoGrupo(modelo, perfilId, { permissao: 'gerenciar_patrimonio' });
  const agora = gerar.agora();

  const conferencia = {
    id: gerar.id(),
    ...validarConferencia(corpo, contexto),
    perfil_id: contexto.sessao.perfil.id,
    registrado_em: agora,
  };

  const grupo = grupoDo(modelo);
  if (!grupo.conferencias) grupo.conferencias = [];
  grupo.conferencias.push(conferencia);

  return { status: 201, dados: { item: conferencia } };
});

escrever('POST', '/api/emprestimos/:id/pagamentos', 'Pagamento de empréstimo', ({ modelo, perfilId, corpo, parametros, gerar }) => {
  contextoDoGrupo(modelo, perfilId, { permissao: 'gerenciar_emprestimos' });
  const pagamento = validarPagamento(corpo);
  const emprestimo = acharOuFalhar(modelo.emprestimos, parametros.id, 'O empréstimo');

  if (!emprestimo.pagamentos) emprestimo.pagamentos = [];
  emprestimo.pagamentos.push(pagamento);
  emprestimo.pagamentos.sort((a, b) => (a.data < b.data ? -1 : 1));

  const pago = emprestimo.pagamentos.reduce((soma, p) => soma + p.valor, 0);
  emprestimo.status = pago >= emprestimo.valor_original ? 'quitado' : pago > 0 ? 'parcial' : 'pendente';
  emprestimo.atualizado_em = gerar.agora();

  return { status: 201, dados: { item: emprestimo } };
});

// =============================================================
// Configuracao versionada
// =============================================================

/**
 * Cria uma versao nova da configuracao. Nunca substitui a anterior:
 * cada calculo escolhe a versao que valia na data que calcula.
 */
escrever('POST', '/api/configuracoes', 'Nova versão da configuração', ({ modelo, perfilId, corpo, gerar }) => {
  const contexto = contextoDoGrupo(modelo, perfilId, { permissao: 'configurar_orcamento' });
  const versao = validarConfigVersion(corpo, contexto);

  const nova = {
    id: gerar.id(),
    ...versao,
    criada_em: gerar.agora(),
    criada_por_perfil_id: contexto.sessao.perfil.id,
  };

  const grupo = grupoDo(modelo);
  if (!grupo.configuracoes_versionadas) grupo.configuracoes_versionadas = [];
  grupo.configuracoes_versionadas.push(nova);

  return { status: 201, dados: { item: nova } };
});

// =============================================================
// Backup
// =============================================================

ler('/api/backup', ({ modelo, perfilId, gerar }) => {
  const { grupo } = exigirSessao(modelo, perfilId, { permissao: 'exportar_backup' });

  return {
    status: 200,
    dados: {
      aplicativo: 'cashapp',
      versao: 1,
      exportado_em: gerar.agora(),
      grupo: {
        nome: grupo.nome,
        moeda: grupo.moeda,
        configuracoes_versionadas: grupo.configuracoes_versionadas ?? [],
        conferencias: grupo.conferencias ?? [],
      },
      perfis: modelo.perfis.map((p) => ({
        id: p.id,
        nome: p.nome,
        avatar_cor: p.avatar_cor,
        papel: p.papel,
        ativo: p.ativo,
        permissoes: p.permissoes ?? null,
      })),
      ...Object.fromEntries(COLECOES_FINANCEIRAS.map((chave) => [chave, modelo[chave]])),
    },
  };
});

/**
 * Restaura um backup: substitui TODOS os dados financeiros.
 *
 * Sincrona: nao faz sentido "importar na hora e mandar depois" uma
 * operacao que apaga tudo -- e o arquivo pode ter megabytes, grande
 * demais para a fila de envio guardada no aparelho.
 */
escrever(
  'POST',
  '/api/backup/importar',
  'Importação de backup',
  ({ modelo, perfilId, corpo: bruto, gerar }) => {
    exigirSessao(modelo, perfilId, { admin: true });
    const corpo = corpoObjeto(bruto);

    if (corpo.aplicativo !== 'cashapp') {
      throw new ErroHttp(400, 'Este arquivo não parece ser um backup do Cashapp.', 'backup_invalido');
    }

    if (corpo.versao !== 1) {
      throw new ErroHttp(
        400,
        `Este backup foi feito por uma versão diferente do app (versão ${corpo.versao}).`,
        'versao_incompativel',
      );
    }

    for (const chave of COLECOES_FINANCEIRAS) {
      lista(corpo[chave], `a lista de ${chave}`, { max: 200000 });
    }

    const perfisDoBackup = lista(corpo.perfis, 'a lista de perfis', { max: 50 });
    const existentes = new Set(modelo.perfis.map((p) => p.id));
    let recriados = 0;

    // Perfis que aparecem no backup e nao existem mais voltam, sem
    // acesso -- senao todo lancamento apontaria para "Perfil removido".
    for (const doBackup of perfisDoBackup) {
      if (!doBackup?.id || existentes.has(doBackup.id)) continue;

      modelo.perfis.push({
        id: String(doBackup.id),
        grupo_id: grupoDo(modelo).id,
        nome: String(doBackup.nome ?? 'Perfil restaurado').slice(0, 40),
        avatar_cor: /^#[0-9a-fA-F]{6}$/.test(doBackup.avatar_cor ?? '') ? doBackup.avatar_cor : '#7b8794',
        // Nunca entra outro administrador pela porta do backup.
        papel: 'membro',
        permissoes: sanearPermissoes(doBackup.permissoes),
        convite: null,
        ativo: doBackup.ativo !== false,
        criado_em: gerar.agora(),
      });
      recriados += 1;
    }

    const grupo = grupoDo(modelo);
    if (corpo.grupo?.nome) grupo.nome = String(corpo.grupo.nome).slice(0, 60);
    if (corpo.grupo?.moeda) grupo.moeda = codigoMoeda(corpo.grupo.moeda);
    if (Array.isArray(corpo.grupo?.configuracoes_versionadas)) {
      grupo.configuracoes_versionadas = corpo.grupo.configuracoes_versionadas;
    }
    if (Array.isArray(corpo.grupo?.conferencias)) {
      grupo.conferencias = corpo.grupo.conferencias;
    }
    grupo.restaurado_em = gerar.agora();

    for (const chave of COLECOES_FINANCEIRAS) {
      // Registro sem id nao tem como ser guardado; melhor recusar o
      // arquivo inteiro do que importar pela metade em silencio.
      const itens = corpo[chave] ?? [];
      if (itens.some((item) => typeof item?.id !== 'string' || item.id.length === 0)) {
        throw new ErroHttp(400, `O backup tem um registro sem identificação em ${chave}.`, 'backup_invalido');
      }
      modelo[chave] = itens;
    }

    return {
      status: 200,
      dados: {
        ok: true,
        perfisRecriados: recriados,
        totais: Object.fromEntries(COLECOES_FINANCEIRAS.map((chave) => [chave, (corpo[chave] ?? []).length])),
      },
    };
  },
  { sincrona: true },
);

// =============================================================
// Grupo e perfis
// =============================================================

escrever('PATCH', '/api/grupo', 'Dados do grupo', ({ modelo, perfilId, corpo }) => {
  exigirSessao(modelo, perfilId, { permissao: 'configurar_orcamento' });
  const dados = validarGrupo(corpo);
  const grupo = grupoDo(modelo);

  Object.assign(grupo, dados);
  return { status: 200, dados: { item: { id: grupo.id, nome: grupo.nome, moeda: grupo.moeda } } };
});

escrever('POST', '/api/perfis', 'Novo perfil', ({ modelo, perfilId, corpo: bruto, gerar }) => {
  const { perfil: quemPediu } = exigirSessao(modelo, perfilId, { permissao: 'gerenciar_perfis' });
  const corpo = corpoObjeto(bruto);
  const dados = validarPerfil(corpo);
  const permissoes = sanearPermissoes(corpo.permissoes);

  if (modelo.perfis.length >= 20) {
    throw new ErroHttp(400, 'Este grupo já tem perfis demais.', 'limite_de_perfis');
  }

  const novo = criarPerfil(
    modelo,
    // Perfil novo nunca nasce administrador.
    { nome: dados.nome, avatarCor: dados.avatar_cor, papel: 'membro', permissoes },
    gerar,
  );
  marcarConvite(novo, quemPediu, gerar.agora());

  return { status: 201, dados: { item: resumoDePerfil(novo, { incluirPermissoes: true }) } };
});

/**
 * Marca que um convite foi gerado para alguem. Vale tambem para o
 * proprio perfil: e o caminho para usar o app em outro aparelho.
 */
escrever('POST', '/api/perfis/:id/convite', 'Novo convite', ({ modelo, perfilId, parametros, gerar }) => {
  const { perfil: quemPediu } = exigirSessao(modelo, perfilId);
  const perfil = acharOuFalhar(modelo.perfis, parametros.id, 'O perfil');

  // Convidar a si mesmo (outro aparelho seu) nao pede permissao;
  // convidar outra pessoa, sim.
  if (perfil.id !== quemPediu.id) {
    exigirSessao(modelo, perfilId, { permissao: 'gerenciar_perfis' });
  }
  if (!perfil.ativo) {
    throw new ErroHttp(400, 'Este perfil está desativado.', 'perfil_inativo');
  }

  marcarConvite(perfil, quemPediu, gerar.agora());
  return { status: 201, dados: { item: resumoDePerfil(perfil) } };
});

/** Um aparelho acabou de entrar no grupo por este perfil. */
escrever('POST', '/api/eu/entrou', 'Novo aparelho conectado', ({ modelo, perfilId, gerar }) => {
  const { perfil } = exigirSessao(modelo, perfilId);
  perfil.convite = null;
  perfil.ultimo_acesso_em = gerar.agora();
  return { status: 200, dados: { item: resumoDePerfil(perfil) } };
});

/**
 * A pessoa escolhe a aparência do app para si.
 *
 * Sem permissão nenhuma de propósito: mexe só no próprio perfil,
 * e só em gosto pessoal. Vale também para quem só pode ler.
 */
escrever('PATCH', '/api/eu/aparencia', 'Aparência do app', ({ modelo, perfilId, corpo }) => {
  const { perfil } = exigirSessao(modelo, perfilId);
  perfil.aparencia = validarAparencia(corpo);
  return { status: 200, dados: { item: resumoDePerfil(perfil) } };
});

/** A pessoa troca (ou tira) a própria foto. Sem permissão: é dela. */
escrever('PATCH', '/api/eu/foto', 'Foto de perfil', ({ modelo, perfilId, corpo }) => {
  const { perfil } = exigirSessao(modelo, perfilId);
  perfil.foto = validarFoto(corpo);
  return { status: 200, dados: { item: resumoDePerfil(perfil) } };
});

escrever('PATCH', '/api/perfis/:id', 'Edição de perfil', ({ modelo, perfilId, corpo, parametros }) => {
  exigirSessao(modelo, perfilId, { permissao: 'gerenciar_perfis' });
  const dados = validarPerfil(corpo);
  const perfil = acharOuFalhar(modelo.perfis, parametros.id, 'O perfil');

  // Nome e cor. O papel nao passa por aqui de proposito.
  Object.assign(perfil, { nome: dados.nome, avatar_cor: dados.avatar_cor });
  return { status: 200, dados: { item: resumoDePerfil(perfil) } };
});

/**
 * Conceder permissoes -- exclusivo do administrador. Se fosse uma
 * permissao concedivel, quem a tivesse se daria todas as outras.
 */
escrever('PATCH', '/api/perfis/:id/permissoes', 'Permissões de perfil', ({ modelo, perfilId, corpo, parametros }) => {
  exigirSessao(modelo, perfilId, { admin: true });
  const permissoes = sanearPermissoes(corpoObjeto(corpo).permissoes);
  const perfil = acharOuFalhar(modelo.perfis, parametros.id, 'O perfil');

  if (perfil.papel === 'admin') {
    throw new ErroHttp(
      400,
      'O administrador já pode tudo — não há o que marcar ou desmarcar.',
      'admin_nao_tem_permissoes',
    );
  }

  perfil.permissoes = permissoes;
  return { status: 200, dados: { item: resumoDePerfil(perfil, { incluirPermissoes: true }) } };
});

/**
 * Transfere a administracao: quem transfere deixa de ser admin na
 * hora, e so o novo pode devolver.
 *
 * Antes exigia a passkey de novo. Sem servidor para conferir a
 * assinatura, essa trava nao protegeria nada -- a confirmacao
 * agora e a da propria tela.
 */
escrever('POST', '/api/perfis/:id/transferir-admin', 'Transferência da administração', ({ modelo, perfilId, parametros }) => {
  const { perfil: anterior } = exigirSessao(modelo, perfilId, { admin: true });
  const alvo = perfilPorId(modelo, parametros.id);

  if (!alvo || !alvo.ativo) {
    throw new ErroHttp(404, 'Perfil não encontrado.', 'nao_encontrado');
  }
  if (alvo.id === anterior.id) {
    throw new ErroHttp(400, 'Você já é o administrador.', 'ja_e_admin');
  }

  // Um administrador por grupo: o bastao passa, nao duplica.
  // Mesma ordem do servidor antigo: vira membro primeiro, e entao
  // recebe as permissoes que um membro novo receberia.
  anterior.papel = 'membro';
  anterior.permissoes = permissoesEfetivas(anterior);
  alvo.papel = 'admin';
  alvo.permissoes = null;

  return {
    status: 200,
    dados: { item: resumoDePerfil(alvo), aviso: 'Você deixou de ser administrador deste grupo.' },
  };
});

/** Desativa um perfil. Nao apaga: o historico dele continua nos resumos. */
escrever('DELETE', '/api/perfis/:id', 'Desativação de perfil', ({ modelo, perfilId, parametros, gerar }) => {
  exigirSessao(modelo, perfilId, { permissao: 'gerenciar_perfis' });

  if (parametros.id === perfilId) {
    throw new ErroHttp(400, 'Você não pode desativar o seu próprio perfil.', 'nao_pode_se_desativar');
  }

  const perfil = acharOuFalhar(modelo.perfis, parametros.id, 'O perfil');

  if (perfil.papel === 'admin') {
    throw new ErroHttp(
      400,
      'O administrador não pode ser desativado. Transfira a administração primeiro.',
      'e_o_admin',
    );
  }

  perfil.ativo = false;
  perfil.desativado_em = gerar.agora();
  return { status: 200, dados: { item: resumoDePerfil(perfil) } };
});

// ---------------------------------------------------------------
// Encontrar a rota de um pedido
// ---------------------------------------------------------------

/**
 * @param {string} metodo
 * @param {string} caminho
 * @returns {{rota: Rota, parametros: Record<string, string>} | null}
 */
export function encontrarRota(metodo, caminho) {
  const partes = caminho.split('?')[0].split('/').filter(Boolean);

  for (const rota of ROTAS) {
    if (rota.metodo !== metodo) continue;

    const molde = rota.caminho.split('/').filter(Boolean);
    if (molde.length !== partes.length) continue;

    const parametros = {};
    const bate = molde.every((pedaco, i) => {
      if (pedaco.startsWith(':')) {
        parametros[pedaco.slice(1)] = decodeURIComponent(partes[i]);
        return true;
      }
      return pedaco === partes[i];
    });

    if (bate) return { rota, parametros };
  }

  return null;
}

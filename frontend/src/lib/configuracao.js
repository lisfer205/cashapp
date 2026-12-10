/**
 * ===============================================================
 * Configuracao versionada
 *
 * ESTA E A PARTE MAIS IMPORTANTE DO APP.
 *
 * O problema que ela resolve: em agosto voce morava sozinho e
 * tinha 100% do limite de gastos. Em 10 de setembro sua esposa
 * entrou no app e voces dividiram 50%/50%.
 *
 * Num app comum, que guarda "a configuracao atual" e sobrescreve,
 * o resumo de agosto passaria a mostrar 50% para voce — porque
 * ele recalcularia o passado com a regra de hoje. O historico
 * mudaria sozinho, retroativamente. Um extrato que muda depois de
 * emitido nao serve para nada.
 *
 * A solucao: configuracao NUNCA e sobrescrita. Cada mudanca cria
 * uma versao nova, com data de vigencia. Todo calculo pergunta
 * "qual configuracao valia NAQUELA data?" — nunca "qual e a
 * configuracao atual?".
 *
 * A funcao que faz isso e configVigenteEm(). Se algum calculo
 * deste app deixar de usa-la, o historico volta a mentir.
 * ===============================================================
 */

import { ratearPorPesos } from './dinheiro.js';

/**
 * Regras de orcamento prontas.
 *
 * Os numeros sao porcentagens da renda, distribuidas pela
 * "natureza" de cada categoria (essencial, desejo, investimento).
 */
export const REGRAS_DE_ORCAMENTO = {
  '50-30-20': {
    rotulo: '50/30/20',
    descricao: '50% essenciais, 30% desejos, 20% guardado',
    alvos: { essencial: 50, desejo: 30, investimento: 20 },
  },
  '50-15-35': {
    rotulo: '50/15/35',
    descricao: '50% essenciais, 15% desejos, 35% guardado',
    alvos: { essencial: 50, desejo: 15, investimento: 35 },
  },
  personalizada: {
    rotulo: 'Personalizada',
    descricao: 'Você define os percentuais',
    alvos: null,
  },
};

export const MODOS_DE_DIVISAO = ['percentual_fixo', 'proporcional_renda'];

// ---------------------------------------------------------------
// A funcao central
// ---------------------------------------------------------------

/**
 * Devolve a configuracao que estava valendo numa data.
 *
 * "Valendo" quer dizer: a versao mais recente cujo inicio de
 * vigencia e anterior ou igual a data pedida. Versoes futuras
 * sao ignoradas — e por isso que criar uma regra nova hoje nao
 * mexe no resumo do mes passado.
 *
 * @param {object[]} configuracoes  lista de ConfigVersion
 * @param {string} data             "AAAA-MM-DD"
 * @returns {object|null}  null se nenhuma versao valia ainda
 */
export function configVigenteEm(configuracoes, data) {
  if (!Array.isArray(configuracoes) || configuracoes.length === 0) return null;

  let vigente = null;

  for (const candidata of configuracoes) {
    // Ainda nao entrou em vigor nesta data: nao conta.
    if (candidata.vigente_a_partir_de > data) continue;

    if (vigente === null) {
      vigente = candidata;
      continue;
    }

    if (candidata.vigente_a_partir_de > vigente.vigente_a_partir_de) {
      vigente = candidata;
    } else if (candidata.vigente_a_partir_de === vigente.vigente_a_partir_de) {
      // Duas versoes com a mesma data de vigencia (a pessoa mexeu
      // duas vezes no mesmo dia): vale a que foi criada por
      // ultimo.
      if ((candidata.criada_em ?? '') > (vigente.criada_em ?? '')) {
        vigente = candidata;
      }
    }
  }

  return vigente;
}

/** Da a lista em ordem cronologica, sem alterar a original. */
export function ordenarConfiguracoes(configuracoes) {
  return [...configuracoes].sort((a, b) => {
    if (a.vigente_a_partir_de !== b.vigente_a_partir_de) {
      return a.vigente_a_partir_de < b.vigente_a_partir_de ? -1 : 1;
    }
    return (a.criada_em ?? '') < (b.criada_em ?? '') ? -1 : 1;
  });
}

/**
 * Todas as versoes que tiveram efeito dentro de um periodo.
 *
 * Inclui a que ja estava valendo quando o periodo comecou. Serve
 * para avisar na tela: "as regras mudaram no meio deste mes".
 */
export function configuracoesNoPeriodo(configuracoes, inicio, fim) {
  const emVigorNoInicio = configVigenteEm(configuracoes, inicio);

  const iniciadasNoMeio = configuracoes.filter(
    (c) => c.vigente_a_partir_de > inicio && c.vigente_a_partir_de <= fim,
  );

  const todas = emVigorNoInicio ? [emVigorNoInicio, ...iniciadasNoMeio] : iniciadasNoMeio;
  return ordenarConfiguracoes(todas);
}

// ---------------------------------------------------------------
// Consultas sobre uma versao
// ---------------------------------------------------------------

/** Qual fatia do limite de gastos pertence a este perfil (0 a 100). */
export function percentualDoPerfil(config, perfilId) {
  if (!config) return 0;
  const alocacao = (config.alocacao_por_perfil ?? []).find((a) => a.perfil_id === perfilId);
  return alocacao?.percentual ?? 0;
}

/** Soma dos percentuais alocados aos perfis. */
export function totalAlocadoAosPerfis(config) {
  return (config?.alocacao_por_perfil ?? []).reduce((soma, a) => soma + (a.percentual ?? 0), 0);
}

/** Soma dos percentuais da renda reservados para metas. */
export function totalAlocadoAsMetas(config) {
  return (config?.alocacao_metas ?? []).reduce((soma, a) => soma + (a.percentual_da_renda ?? 0), 0);
}

/** Quantos por cento da renda vao para esta meta (0 se nenhum). */
export function percentualDaMeta(config, metaId) {
  if (!config || !metaId) return 0;
  const alocacao = (config.alocacao_metas ?? []).find((a) => a.meta_id === metaId);
  return alocacao?.percentual_da_renda ?? 0;
}

/**
 * O maximo que esta meta pode receber sem passar de 100% da renda.
 *
 * Desconta o gasto livre e as OUTRAS metas: o que a propria meta ja
 * tem esta disponivel para ela mesma.
 */
export function percentualDisponivelParaMeta(config, metaId) {
  const base = config ?? configuracaoInicial();
  const outras = (base.alocacao_metas ?? [])
    .filter((a) => a.meta_id !== metaId)
    .reduce((soma, a) => soma + (a.percentual_da_renda ?? 0), 0);
  return Math.max(0, arredondarPercentual(100 - (base.percentual_gasto_livre ?? 0) - outras));
}

/**
 * Corpo de uma versao nova que so troca o percentual de UMA meta.
 *
 * E o que o cadastro da meta grava: a pessoa escolhe "10% da renda"
 * ali mesmo, sem abrir o orcamento. Todo o resto vem da versao que
 * vale hoje. Como toda versao, vale de hoje em diante: o passado nao
 * muda.
 *
 * Sem orcamento nenhum ainda, parte do inicial e divide o limite em
 * partes iguais entre as pessoas — senao cada uma ficaria com 0%.
 *
 * @param {object[]} configuracoes  historico
 * @param {string} metaId
 * @param {number} percentual       0 tira a meta da divisao
 * @param {{hoje: string, renda?: number|null, perfisIds?: string[]}} contexto
 */
export function versaoComPercentualDaMeta(configuracoes, metaId, percentual, contexto) {
  const { hoje, renda = null, perfisIds = [] } = contexto;
  const vigente = configVigenteEm(configuracoes ?? [], hoje);
  const base = vigente ?? configuracaoInicial();

  const outras = (base.alocacao_metas ?? [])
    .filter((a) => a.meta_id !== metaId)
    .map((a) => ({ meta_id: a.meta_id, percentual_da_renda: a.percentual_da_renda }));

  const alocacaoPorPerfil = vigente
    ? (base.alocacao_por_perfil ?? []).map((a) => ({ ...a }))
    : dividirIgualmente(perfisIds);

  return {
    vigente_a_partir_de: hoje,
    renda_mensal_estimada:
      typeof renda === 'number' ? renda : (base.renda_mensal_estimada ?? 0),
    percentual_gasto_livre: base.percentual_gasto_livre,
    regra_orcamento: base.regra_orcamento,
    modo_divisao: base.modo_divisao,
    alocacao_por_perfil: alocacaoPorPerfil,
    alocacao_metas:
      percentual > 0 ? [...outras, { meta_id: metaId, percentual_da_renda: percentual }] : outras,
  };
}

/** Quanto da renda ainda nao tem destino definido (0 a 100). */
export function percentualNaoAlocado(config) {
  if (!config) return 100;
  return arredondarPercentual(
    100 - (config.percentual_gasto_livre ?? 0) - totalAlocadoAsMetas(config),
  );
}

/** Os alvos por natureza de gasto, quando a regra define isso. */
export function alvosDaRegra(config) {
  const regra = REGRAS_DE_ORCAMENTO[config?.regra_orcamento ?? 'personalizada'];
  return regra?.alvos ?? null;
}

// ---------------------------------------------------------------
// Validacao
// ---------------------------------------------------------------

/**
 * Confere se uma configuracao faz sentido.
 *
 * Devolve a lista de problemas em vez de lancar erro: a tela
 * precisa mostrar todos de uma vez, nao um por vez.
 *
 * @returns {{valida: boolean, problemas: {codigo: string, mensagem: string}[]}}
 */
export function validarConfiguracao(config) {
  const problemas = [];

  const adicionar = (codigo, mensagem) => problemas.push({ codigo, mensagem });

  if (!config) {
    adicionar('sem_configuracao', 'Nenhuma configuração foi informada.');
    return { valida: false, problemas };
  }

  // ---- Renda ----
  const renda = config.renda_mensal_estimada;
  if (typeof renda !== 'number' || !Number.isFinite(renda) || renda < 0) {
    adicionar('renda_invalida', 'A renda mensal precisa ser um valor igual ou maior que zero.');
  }

  // ---- Gasto livre ----
  const gastoLivre = config.percentual_gasto_livre;
  if (typeof gastoLivre !== 'number' || gastoLivre < 0 || gastoLivre > 100) {
    adicionar(
      'gasto_livre_invalido',
      'O percentual de gasto livre precisa estar entre 0% e 100%.',
    );
  }

  // ---- Regra de orcamento ----
  if (!REGRAS_DE_ORCAMENTO[config.regra_orcamento]) {
    adicionar('regra_invalida', 'A regra de orçamento escolhida não existe.');
  }

  // ---- Modo de divisao ----
  if (!MODOS_DE_DIVISAO.includes(config.modo_divisao)) {
    adicionar('modo_invalido', 'O modo de divisão entre perfis não existe.');
  }

  // ---- Regra fundamental: gasto livre + metas <= 100% ----
  const metas = totalAlocadoAsMetas(config);
  const comprometido = arredondarPercentual((gastoLivre ?? 0) + metas);

  if (comprometido > 100) {
    adicionar(
      'renda_estourada',
      `Você comprometeu ${formatarPercentual(comprometido)}% da renda ` +
        `(${formatarPercentual(gastoLivre ?? 0)}% para gastos e ${formatarPercentual(metas)}% para metas). ` +
        'A soma não pode passar de 100%.',
    );
  }

  /**
   * ---- Alocacao entre perfis: exatamente 100% ----
   *
   * Nao existe bolso comum: toda despesa pertence a alguem. Entao
   * um percentual que sobra e dinheiro sem dono, que ninguem pode
   * gastar e que faz o Total do mes nunca fechar com a soma dos
   * limites pessoais. Faltar e tao errado quanto passar.
   *
   * Grupo sem nenhuma fatia definida ainda nao e erro — e um
   * orcamento recem-criado, antes de alguem dividir.
   */
  const porPerfil = totalAlocadoAosPerfis(config);
  const temAlgumaFatia = (config.alocacao_por_perfil ?? []).length > 0;

  if (porPerfil > 100) {
    adicionar(
      'perfis_estourados',
      `A soma das fatias dos perfis chegou a ${formatarPercentual(porPerfil)}%. ` +
        'Ela precisa dar exatamente 100% do limite de gastos.',
    );
  } else if (temAlgumaFatia && porPerfil < 100) {
    adicionar(
      'perfis_incompletos',
      `A soma das fatias dos perfis dá ${formatarPercentual(porPerfil)}%. ` +
        `Faltam ${formatarPercentual(arredondarPercentual(100 - porPerfil))}% — ` +
        'sem dono, essa parte do limite não pode ser gasta por ninguém.',
    );
  }

  // Percentual negativo em qualquer lugar.
  for (const alocacao of config.alocacao_por_perfil ?? []) {
    if (alocacao.percentual < 0) {
      adicionar('percentual_negativo', 'Nenhum perfil pode ter percentual negativo.');
      break;
    }
  }
  for (const alocacao of config.alocacao_metas ?? []) {
    if (alocacao.percentual_da_renda < 0) {
      adicionar('percentual_negativo', 'Nenhuma meta pode ter percentual negativo.');
      break;
    }
  }

  // ---- Modo proporcional exige renda de cada um ----
  if (config.modo_divisao === 'proporcional_renda') {
    const semRenda = (config.alocacao_por_perfil ?? []).filter(
      (a) => typeof a.renda_propria !== 'number' || a.renda_propria < 0,
    );
    if (semRenda.length > 0) {
      adicionar(
        'renda_propria_faltando',
        'No modo proporcional, cada perfil precisa ter a própria renda cadastrada.',
      );
    }
  }

  return { valida: problemas.length === 0, problemas };
}

// ---------------------------------------------------------------
// Criacao de versoes
// ---------------------------------------------------------------

/**
 * Cria uma versao nova a partir da que esta valendo hoje.
 *
 * Nao altera nem remove nada do historico: so acrescenta.
 *
 * @param {object[]} configuracoes    historico atual
 * @param {object} alteracoes         campos a mudar
 * @param {{vigenteAPartirDe: string, perfilId?: string, id: string, criadaEm: string}} contexto
 * @returns {object} a nova ConfigVersion (ainda nao adicionada a lista)
 */
export function criarVersao(configuracoes, alteracoes, contexto) {
  const base = configVigenteEm(configuracoes, contexto.vigenteAPartirDe) ?? configuracaoInicial();

  return {
    id: contexto.id,
    vigente_a_partir_de: contexto.vigenteAPartirDe,
    criada_em: contexto.criadaEm,
    criada_por_perfil_id: contexto.perfilId ?? null,

    renda_mensal_estimada: base.renda_mensal_estimada,
    percentual_gasto_livre: base.percentual_gasto_livre,
    regra_orcamento: base.regra_orcamento,
    modo_divisao: base.modo_divisao,
    alocacao_por_perfil: base.alocacao_por_perfil.map((a) => ({ ...a })),
    alocacao_metas: base.alocacao_metas.map((a) => ({ ...a })),

    ...alteracoes,
  };
}

/** Ponto de partida quando ainda nao existe configuracao nenhuma. */
export function configuracaoInicial() {
  return {
    renda_mensal_estimada: 0,
    percentual_gasto_livre: 50,
    regra_orcamento: '50-30-20',
    modo_divisao: 'percentual_fixo',
    alocacao_por_perfil: [],
    alocacao_metas: [],
  };
}

/**
 * Divide o limite igualmente entre os perfis.
 *
 * Usa rateio inteiro para a soma dar exatamente 100: com tres
 * pessoas o resultado e 34/33/33, e nao 33,33 tres vezes (que
 * somaria 99,99 e deixaria uma sobra fantasma).
 *
 * @param {string[]} perfisIds
 * @returns {{perfil_id: string, percentual: number}[]}
 */
export function dividirIgualmente(perfisIds) {
  if (perfisIds.length === 0) return [];

  const fatias = ratearPorPesos(100, perfisIds.map(() => 1));
  return perfisIds.map((perfil_id, indice) => ({ perfil_id, percentual: fatias[indice] }));
}

/**
 * Distribui o limite proporcionalmente a renda de cada perfil.
 *
 * @param {{perfil_id: string, renda_propria: number}[]} rendas
 */
export function dividirProporcionalmente(rendas) {
  if (rendas.length === 0) return [];

  const fatias = ratearPorPesos(
    100,
    rendas.map((r) => Math.max(r.renda_propria ?? 0, 0)),
  );

  return rendas.map((r, indice) => ({
    perfil_id: r.perfil_id,
    percentual: fatias[indice],
    renda_propria: r.renda_propria,
  }));
}

/**
 * Compara duas versoes e descreve o que muda.
 *
 * Alimenta a tela de confirmacao: antes de salvar, a pessoa ve
 * exatamente o que vai mudar e a partir de quando.
 *
 * @returns {{campo: string, rotulo: string, de: unknown, para: unknown}[]}
 */
export function compararVersoes(anterior, nova, nomesDosPerfis = {}) {
  const mudancas = [];
  const base = anterior ?? configuracaoInicial();

  if (base.renda_mensal_estimada !== nova.renda_mensal_estimada) {
    mudancas.push({
      campo: 'renda_mensal_estimada',
      rotulo: 'Renda mensal',
      de: base.renda_mensal_estimada,
      para: nova.renda_mensal_estimada,
    });
  }

  if (base.percentual_gasto_livre !== nova.percentual_gasto_livre) {
    mudancas.push({
      campo: 'percentual_gasto_livre',
      rotulo: 'Percentual livre para gastar',
      de: base.percentual_gasto_livre,
      para: nova.percentual_gasto_livre,
    });
  }

  if (base.regra_orcamento !== nova.regra_orcamento) {
    mudancas.push({
      campo: 'regra_orcamento',
      rotulo: 'Regra de orçamento',
      de: REGRAS_DE_ORCAMENTO[base.regra_orcamento]?.rotulo ?? base.regra_orcamento,
      para: REGRAS_DE_ORCAMENTO[nova.regra_orcamento]?.rotulo ?? nova.regra_orcamento,
    });
  }

  if (base.modo_divisao !== nova.modo_divisao) {
    mudancas.push({
      campo: 'modo_divisao',
      rotulo: 'Modo de divisão',
      de: base.modo_divisao === 'percentual_fixo' ? 'Percentual fixo' : 'Proporcional à renda',
      para: nova.modo_divisao === 'percentual_fixo' ? 'Percentual fixo' : 'Proporcional à renda',
    });
  }

  // Perfis: junta os ids dos dois lados para pegar tambem quem
  // entrou agora e quem deixou de ter fatia.
  const idsDePerfis = new Set([
    ...(base.alocacao_por_perfil ?? []).map((a) => a.perfil_id),
    ...(nova.alocacao_por_perfil ?? []).map((a) => a.perfil_id),
  ]);

  for (const perfilId of idsDePerfis) {
    const de = percentualDoPerfil(base, perfilId);
    const para = percentualDoPerfil(nova, perfilId);
    if (de !== para) {
      mudancas.push({
        campo: `perfil:${perfilId}`,
        rotulo: `Fatia de ${nomesDosPerfis[perfilId] ?? 'um perfil'}`,
        de,
        para,
      });
    }
  }

  // Metas, mesma logica.
  const idsDeMetas = new Set([
    ...(base.alocacao_metas ?? []).map((a) => a.meta_id),
    ...(nova.alocacao_metas ?? []).map((a) => a.meta_id),
  ]);

  for (const metaId of idsDeMetas) {
    const de = (base.alocacao_metas ?? []).find((a) => a.meta_id === metaId)?.percentual_da_renda ?? 0;
    const para = (nova.alocacao_metas ?? []).find((a) => a.meta_id === metaId)?.percentual_da_renda ?? 0;
    if (de !== para) {
      mudancas.push({
        campo: `meta:${metaId}`,
        rotulo: 'Percentual de uma meta',
        de,
        para,
      });
    }
  }

  return mudancas;
}

// ---------------------------------------------------------------
// Auxiliares
// ---------------------------------------------------------------

/**
 * Arredonda porcentagem em duas casas.
 *
 * Sem isso, somar 33,33 tres vezes daria 99,99000000000001 e a
 * validacao acusaria erro onde nao ha.
 */
function arredondarPercentual(valor) {
  return Math.round(valor * 100) / 100;
}

function formatarPercentual(valor) {
  return String(arredondarPercentual(valor)).replace('.', ',');
}

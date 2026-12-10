/**
 * ===============================================================
 * Metas
 *
 * Meta e dinheiro com destino marcado. A diferenca em relacao a
 * "sobrou no fim do mes" e que o valor sai da renda ANTES de
 * virar limite de gasto (ver separarReceita em limites.js) — ele
 * nunca chega a aparecer como disponivel.
 *
 * Tres tipos, com comportamentos diferentes:
 *
 *   sonho              viagem, carro, entrada do apartamento
 *   reserva_emergencia criada no primeiro acesso; o alvo depende
 *                      de quao estavel e a sua renda
 *   despesa_anual      IPVA, IPTU, matricula. Voce diz o valor e
 *                      a data, e o app guarda um pedaco por mes
 *                      para o boleto nao virar emergencia
 * ===============================================================
 */

import { adicionarMeses, diferencaEmMeses, hoje as hojeDeVerdade } from './datas.js';
import { percentualDe, percentualEntre, somarPor } from './dinheiro.js';

export const TIPOS_DE_META = {
  sonho: { rotulo: 'Sonho', icone: 'estrela' },
  reserva_emergencia: { rotulo: 'Reserva de emergência', icone: 'boia' },
  despesa_anual: { rotulo: 'Despesa anual', icone: 'calendario' },
};

/**
 * Quantos meses de despesas essenciais guardar, por tipo de renda.
 *
 * A logica: quanto mais imprevisivel a renda, maior o colchao.
 * Servidor concursado quase nao corre risco de ficar sem receber;
 * autonomo pode passar meses magros seguidos.
 */
export const MESES_DE_RESERVA = {
  clt: { meses: 6, rotulo: 'CLT / assalariado' },
  servidor_publico: { meses: 3, rotulo: 'Servidor público concursado' },
  autonomo: { meses: 12, rotulo: 'Autônomo / renda variável' },
};

// ---------------------------------------------------------------
// Progresso
// ---------------------------------------------------------------

/**
 * Onde a meta esta.
 *
 * @param {object} meta
 */
export function progressoDaMeta(meta) {
  const alvo = meta.valor_alvo ?? 0;
  const acumulado = meta.valor_acumulado ?? 0;

  return {
    alvo,
    acumulado,
    restante: Math.max(alvo - acumulado, 0),
    percentual: percentualEntre(acumulado, alvo),
    percentualNaBarra: Math.min(percentualEntre(acumulado, alvo), 100),
    concluida: alvo > 0 && acumulado >= alvo,
  };
}

/** Soma dos aportes registrados (confere com valor_acumulado). */
export function totalAportado(meta) {
  return somarPor(meta.historico_aportes ?? [], (a) => a.valor);
}

/**
 * Quanto entra por mes nesta meta, segundo a configuracao vigente.
 *
 * @param {object} meta
 * @param {object|null} config
 */
export function aporteMensalPrevisto(meta, config) {
  if (!config) return 0;

  const alocacao = (config.alocacao_metas ?? []).find((a) => a.meta_id === meta.id);
  if (!alocacao) return 0;

  return percentualDe(config.renda_mensal_estimada ?? 0, alocacao.percentual_da_renda);
}

// ---------------------------------------------------------------
// Prazo
// ---------------------------------------------------------------

/**
 * Analisa se a meta vai bater o prazo desejado, e o que fazer se
 * nao for.
 *
 * @param {object} meta
 * @param {object|null} config
 * @param {string} [hoje]
 * @returns {{
 *   aporteMensal: number,
 *   mesesNecessarios: number|null,
 *   dataEstimada: string|null,
 *   temPrazo: boolean,
 *   alcancavel: boolean|null,
 *   mesesAtePrazo: number|null,
 *   aporteNecessario: number|null,
 *   percentualNecessario: number|null
 * }}
 */
export function analisarPrazo(meta, config, hoje = hojeDeVerdade()) {
  const { restante, concluida } = progressoDaMeta(meta);
  const aporteMensal = aporteMensalPrevisto(meta, config);
  const temPrazo = Boolean(meta.prazo_desejado);
  const renda = config?.renda_mensal_estimada ?? 0;

  if (concluida) {
    return {
      aporteMensal,
      mesesNecessarios: 0,
      dataEstimada: hoje,
      temPrazo,
      alcancavel: true,
      mesesAtePrazo: temPrazo ? diferencaEmMeses(hoje, meta.prazo_desejado) : null,
      aporteNecessario: 0,
      percentualNecessario: 0,
    };
  }

  // Sem aporte mensal a meta nunca chega — e melhor dizer isso do
  // que mostrar uma data daqui a 400 anos.
  const mesesNecessarios = aporteMensal > 0 ? Math.ceil(restante / aporteMensal) : null;
  const dataEstimada = mesesNecessarios === null ? null : adicionarMeses(hoje, mesesNecessarios);

  if (!temPrazo) {
    return {
      aporteMensal,
      mesesNecessarios,
      dataEstimada,
      temPrazo: false,
      alcancavel: null,
      mesesAtePrazo: null,
      aporteNecessario: null,
      percentualNecessario: null,
    };
  }

  const mesesAtePrazo = diferencaEmMeses(hoje, meta.prazo_desejado);

  // Prazo ja venceu, ou vence neste mes.
  if (mesesAtePrazo <= 0) {
    return {
      aporteMensal,
      mesesNecessarios,
      dataEstimada,
      temPrazo: true,
      alcancavel: false,
      mesesAtePrazo,
      aporteNecessario: restante,
      percentualNecessario: renda > 0 ? arredondar(percentualEntre(restante, renda)) : null,
    };
  }

  const aporteNecessario = Math.ceil(restante / mesesAtePrazo);

  return {
    aporteMensal,
    mesesNecessarios,
    dataEstimada,
    temPrazo: true,
    alcancavel: mesesNecessarios !== null && mesesNecessarios <= mesesAtePrazo,
    mesesAtePrazo,
    aporteNecessario,
    // Quanto da renda precisaria ir para a meta. E esta a sugestao
    // que aparece na tela quando o prazo nao fecha.
    percentualNecessario: renda > 0 ? arredondar(percentualEntre(aporteNecessario, renda)) : null,
  };
}

// ---------------------------------------------------------------
// Reserva de emergencia
// ---------------------------------------------------------------

/**
 * Sugere o alvo da reserva de emergencia.
 *
 * @param {'clt'|'servidor_publico'|'autonomo'} tipoDeRenda
 * @param {number} despesasEssenciaisMensais  centavos
 */
export function sugerirReservaDeEmergencia(tipoDeRenda, despesasEssenciaisMensais) {
  const regra = MESES_DE_RESERVA[tipoDeRenda] ?? MESES_DE_RESERVA.clt;

  return {
    tipoDeRenda,
    meses: regra.meses,
    rotuloDaRenda: regra.rotulo,
    valorAlvo: Math.max(despesasEssenciaisMensais, 0) * regra.meses,
    explicacao:
      `Para quem é ${regra.rotulo.toLowerCase()}, o recomendado é guardar ` +
      `${regra.meses} meses de despesas essenciais.`,
  };
}

// ---------------------------------------------------------------
// Despesa anual
// ---------------------------------------------------------------

/**
 * Plano de quanto guardar por mes para uma despesa anual.
 *
 * O arredondamento e sempre para cima: guardar R$ 0,01 a mais por
 * mes e irrelevante, faltar R$ 0,10 na hora do boleto nao e.
 *
 * @param {{valorAnual: number, dataDoVencimento: string, jaGuardado?: number, hoje?: string}} entrada
 */
export function planoDeDespesaAnual({
  valorAnual,
  dataDoVencimento,
  jaGuardado = 0,
  hoje = hojeDeVerdade(),
}) {
  const restante = Math.max(valorAnual - jaGuardado, 0);
  const mesesAte = diferencaEmMeses(hoje, dataDoVencimento);

  // Menos de um mes (ou prazo vencido): o valor todo cai agora.
  const meses = Math.max(mesesAte, 1);

  return {
    valorAnual,
    restante,
    mesesAte,
    mesesConsiderados: meses,
    valorMensal: Math.ceil(restante / meses),
    /**
     * Quando falta mais de um ano, o briefing manda dividir por
     * 12 — e a parcela "de referencia" que a pessoa espera ver.
     */
    valorMensalEmDozeVezes: Math.ceil(valorAnual / 12),
    atrasado: mesesAte <= 0,
  };
}

// ---------------------------------------------------------------
// Visao geral
// ---------------------------------------------------------------

/**
 * Resumo de todas as metas, para o painel.
 *
 * @param {object[]} metas
 * @param {object|null} config
 * @param {string} [hoje]
 */
export function resumoDasMetas(metas, config, hoje = hojeDeVerdade()) {
  const ativas = metas.filter((m) => !m.concluida && !m.arquivada);

  const detalhadas = metas
    .filter((m) => !m.arquivada)
    .map((meta) => ({
      meta,
      progresso: progressoDaMeta(meta),
      prazo: analisarPrazo(meta, config, hoje),
    }));

  const totalAlvo = somarPor(ativas, (m) => m.valor_alvo);
  const totalAcumulado = somarPor(
    metas.filter((m) => !m.arquivada),
    (m) => m.valor_acumulado,
  );

  return {
    detalhadas,
    quantidadeAtiva: ativas.length,
    quantidadeConcluida: metas.filter((m) => m.concluida && !m.arquivada).length,
    totalAlvo,
    totalAcumulado,
    aporteMensalTotal: detalhadas.reduce((soma, d) => soma + d.prazo.aporteMensal, 0),
    // Metas que nao vao bater o prazo combinado.
    emRisco: detalhadas.filter((d) => d.prazo.temPrazo && d.prazo.alcancavel === false),
  };
}

/**
 * Avisos sobre metas (regra 6 do briefing).
 */
export function alertasDeMetas(metas, config, hoje = hojeDeVerdade()) {
  const { emRisco } = resumoDasMetas(metas, config, hoje);

  return emRisco.map(({ meta, prazo }) => {
    const sugestao =
      prazo.percentualNecessario !== null
        ? ` Seria preciso destinar ${formatarPercentual(prazo.percentualNecessario)}% da renda.`
        : '';

    return {
      codigo: `meta_em_risco:${meta.id}`,
      gravidade: 'media',
      meta_id: meta.id,
      mensagem: `A meta "${meta.nome}" não deve alcançar o prazo combinado.${sugestao}`,
    };
  });
}

// ---------------------------------------------------------------
// Auxiliares
// ---------------------------------------------------------------

function arredondar(valor) {
  return Math.round(valor * 100) / 100;
}

function formatarPercentual(valor) {
  return String(arredondar(valor)).replace('.', ',');
}

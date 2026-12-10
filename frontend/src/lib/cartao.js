/**
 * ===============================================================
 * Cartao de credito
 *
 * O que torna cartao dificil: a data da compra nao e a data em
 * que o dinheiro sai. Entre as duas existe o ciclo da fatura.
 *
 *   dia_fechamento = 5, dia_vencimento = 15
 *
 *   compra em 03/08  ->  fatura que fecha 05/08, vence 15/08
 *   compra em 06/08  ->  fatura que fecha 05/09, vence 15/09
 *
 * Tres dias de diferenca na compra, um mes de diferenca no
 * pagamento. Errar isso poe a despesa no mes errado e destroi
 * todos os resumos.
 *
 * REGRAS ADOTADAS
 *
 *   1. A compra feita ATE o dia do fechamento (inclusive) entra
 *      na fatura que fecha naquele dia.
 *
 *   2. Se o dia de vencimento e maior que o de fechamento, a
 *      fatura vence no mesmo mes em que fechou. Senao, no mes
 *      seguinte.
 *
 *   3. Dia que nao existe no mes e puxado para o ultimo dia dele.
 *      Cartao que fecha dia 31 fecha dia 28 em fevereiro.
 *
 *   4. Uma fatura e identificada pela competencia do FECHAMENTO
 *      ("2026-09"), nunca pela data da compra.
 * ===============================================================
 */

import {
  adicionarDias,
  adicionarMeses,
  competenciaDe,
  diferencaEmDias,
  montar,
  partesDe,
} from './datas.js';
import { percentualEntre, ratear, somarPor } from './dinheiro.js';

export const BANDEIRAS = ['visa', 'mastercard', 'elo', 'amex', 'hipercard', 'outro'];

export const TIPOS_DE_PAGAMENTO = [
  'cartao_credito',
  'cartao_debito',
  'pix',
  'dinheiro',
  'vale_refeicao',
  'vale_alimentacao',
];

// ---------------------------------------------------------------
// Ciclo da fatura
// ---------------------------------------------------------------

/**
 * Data de fechamento da fatura que contem uma compra.
 *
 * @param {{dia_fechamento: number}} cartao
 * @param {string} dataDaCompra
 * @returns {string} data do fechamento
 */
export function fechamentoQueCobre(cartao, dataDaCompra) {
  const { ano, mes } = partesDe(dataDaCompra);
  const fechamentoDesteMes = montar(ano, mes, cartao.dia_fechamento);

  // Comprou ate o fechamento: entra nesta fatura mesmo.
  if (dataDaCompra <= fechamentoDesteMes) return fechamentoDesteMes;

  // Comprou depois: vai para a proxima. Calculamos a partir do
  // dia 1 para nao esbarrar no ajuste de dia do mes atual.
  const mesSeguinte = adicionarMeses(montar(ano, mes, 1), 1);
  const seguinte = partesDe(mesSeguinte);
  return montar(seguinte.ano, seguinte.mes, cartao.dia_fechamento);
}

/**
 * Quando a fatura que fechou nesta data vai vencer.
 *
 * @param {{dia_fechamento: number, dia_vencimento: number}} cartao
 * @param {string} dataDoFechamento
 */
export function vencimentoDaFatura(cartao, dataDoFechamento) {
  const { ano, mes } = partesDe(dataDoFechamento);

  // A comparacao usa os dias CONFIGURADOS, nao os ajustados. Um
  // cartao que fecha dia 31 e vence dia 10 continua vencendo no
  // mes seguinte, mesmo em fevereiro (quando o fechamento vira 28).
  if (cartao.dia_vencimento > cartao.dia_fechamento) {
    return montar(ano, mes, cartao.dia_vencimento);
  }

  const mesSeguinte = adicionarMeses(montar(ano, mes, 1), 1);
  const seguinte = partesDe(mesSeguinte);
  return montar(seguinte.ano, seguinte.mes, cartao.dia_vencimento);
}

/** A qual fatura ("AAAA-MM") pertence uma compra. */
export function competenciaDaFatura(cartao, dataDaCompra) {
  return competenciaDe(fechamentoQueCobre(cartao, dataDaCompra));
}

/**
 * O ciclo completo de uma fatura.
 *
 * @param {object} cartao
 * @param {string} competencia  "AAAA-MM" do fechamento
 * @returns {{competencia: string, inicio: string, fechamento: string, vencimento: string}}
 */
export function cicloDaFatura(cartao, competencia) {
  const [ano, mes] = competencia.split('-').map(Number);

  const fechamento = montar(ano, mes, cartao.dia_fechamento);

  // O ciclo comeca no dia seguinte ao fechamento anterior.
  const mesAnterior = adicionarMeses(montar(ano, mes, 1), -1);
  const anterior = partesDe(mesAnterior);
  const fechamentoAnterior = montar(anterior.ano, anterior.mes, cartao.dia_fechamento);

  return {
    competencia,
    inicio: adicionarDias(fechamentoAnterior, 1),
    fechamento,
    vencimento: vencimentoDaFatura(cartao, fechamento),
  };
}

/**
 * Situacao de uma fatura em relacao a hoje.
 *
 *   aberta    ainda esta acumulando compras
 *   a_vencer  ja fechou, o pagamento ainda nao venceu
 *   vencida   passou do vencimento
 */
export function situacaoDaFatura(ciclo, hoje) {
  if (hoje <= ciclo.fechamento) return 'aberta';
  if (hoje <= ciclo.vencimento) return 'a_vencer';
  return 'vencida';
}

// ---------------------------------------------------------------
// Faturas
// ---------------------------------------------------------------

/**
 * Monta todas as faturas de um cartao a partir dos lancamentos.
 *
 * Inclui as faturas futuras que ja tem parcelas marcadas — e o
 * que permite ver "quanto eu ja devo nos proximos meses".
 *
 * @param {object} cartao
 * @param {object[]} lancamentos  todos os lancamentos do grupo
 * @param {string} hoje
 * @returns {object[]} faturas em ordem cronologica
 */
export function faturasDoCartao(cartao, lancamentos, hoje) {
  const doCartao = lancamentos.filter(
    (l) => l.forma_pagamento_id === cartao.id && l.tipo === 'despesa' && !l.arquivado,
  );

  /** @type {Map<string, object[]>} */
  const porCompetencia = new Map();

  for (const lancamento of doCartao) {
    const competencia = competenciaDaFatura(cartao, lancamento.data);
    if (!porCompetencia.has(competencia)) porCompetencia.set(competencia, []);
    porCompetencia.get(competencia).push(lancamento);
  }

  // Garante que a fatura em aberto apareca mesmo sem nenhuma
  // compra ainda — senao a tela some no comeco do ciclo.
  const competenciaAtual = competenciaDaFatura(cartao, hoje);
  if (!porCompetencia.has(competenciaAtual)) porCompetencia.set(competenciaAtual, []);

  const faturas = [...porCompetencia.entries()].map(([competencia, itens]) => {
    const ciclo = cicloDaFatura(cartao, competencia);
    const total = somarPor(itens, (l) => l.valor);

    // O que ja foi pago desta fatura (pode ser em mais de uma vez).
    const pagamentos = (cartao.pagamentos_fatura ?? []).filter(
      (p) => p.competencia === competencia,
    );
    const pago = somarPor(pagamentos, (p) => p.valor);

    return {
      cartao_id: cartao.id,
      ...ciclo,
      itens: [...itens].sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0)),
      total,
      quantidade: itens.length,
      situacao: situacaoDaFatura(ciclo, hoje),
      diasAteVencer: diferencaEmDias(hoje, ciclo.vencimento),
      pagamentos,
      pago,
      restante: Math.max(0, total - pago),
      paga: total > 0 && pago >= total,
    };
  });

  // Fatura que so tem pagamento (compras apagadas depois) continua
  // aparecendo: senao o pagamento sumiria da tela sem explicacao.
  for (const pagamento of cartao.pagamentos_fatura ?? []) {
    if (faturas.some((f) => f.competencia === pagamento.competencia)) continue;
    const ciclo = cicloDaFatura(cartao, pagamento.competencia);
    const pagamentos = cartao.pagamentos_fatura.filter(
      (p) => p.competencia === pagamento.competencia,
    );
    faturas.push({
      cartao_id: cartao.id,
      ...ciclo,
      itens: [],
      total: 0,
      quantidade: 0,
      situacao: situacaoDaFatura(ciclo, hoje),
      diasAteVencer: diferencaEmDias(hoje, ciclo.vencimento),
      pagamentos,
      pago: somarPor(pagamentos, (p) => p.valor),
      restante: 0,
      paga: false,
    });
  }

  return faturas.sort((a, b) => (a.competencia < b.competencia ? -1 : 1));
}

/** A fatura que esta acumulando compras agora. */
export function faturaAtual(cartao, lancamentos, hoje) {
  const competencia = competenciaDaFatura(cartao, hoje);
  return faturasDoCartao(cartao, lancamentos, hoje).find((f) => f.competencia === competencia) ?? null;
}

/** A fatura seguinte, onde ja caem as parcelas futuras. */
export function proximaFatura(cartao, lancamentos, hoje) {
  const atual = competenciaDaFatura(cartao, hoje);
  return (
    faturasDoCartao(cartao, lancamentos, hoje).find((f) => f.competencia > atual) ?? null
  );
}

// ---------------------------------------------------------------
// Limite
// ---------------------------------------------------------------

/**
 * Cartoes que dividem o mesmo limite.
 *
 * Cartao adicional e cartao virtual nao tem limite proprio: eles
 * consomem o limite do titular. Somar so o cartao principal daria
 * um limite disponivel maior do que a realidade.
 */
export function cartoesDaFamilia(cartoes, cartaoId) {
  const cartao = cartoes.find((c) => c.id === cartaoId);
  if (!cartao) return [];

  const titularId = cartao.cartao_adicional_de ?? cartao.id;

  return cartoes.filter((c) => c.id === titularId || c.cartao_adicional_de === titularId);
}

/**
 * Quanto ainda da para gastar no cartao.
 *
 * SIMPLIFICACAO ASSUMIDA: faturas cujo vencimento ja passou sao
 * consideradas pagas. O app ainda nao registra o pagamento de
 * fatura, entao a alternativa seria manter dividas antigas presas
 * ao limite para sempre, o que ficaria pior. Quando o registro de
 * pagamento existir, esta funcao passa a olhar a marcacao real.
 *
 * @param {object[]} cartoes     todos os cartoes do grupo
 * @param {string} cartaoId
 * @param {object[]} lancamentos
 * @param {string} hoje
 */
export function limiteDisponivel(cartoes, cartaoId, lancamentos, hoje) {
  const familia = cartoesDaFamilia(cartoes, cartaoId);
  const titular = familia.find((c) => !c.cartao_adicional_de) ?? familia[0];

  if (!titular) {
    return { limiteTotal: 0, emAberto: 0, disponivel: 0, percentualUsado: 0 };
  }

  let emAberto = 0;

  for (const cartao of familia) {
    for (const fatura of faturasDoCartao(cartao, lancamentos, hoje)) {
      if (fatura.situacao === 'aberta' || fatura.situacao === 'a_vencer') {
        emAberto += fatura.total;
      }
    }
  }

  const limiteTotal = titular.limite_total ?? 0;

  return {
    limiteTotal,
    emAberto,
    disponivel: limiteTotal - emAberto,
    percentualUsado: percentualEntre(emAberto, limiteTotal),
    cartoesConsiderados: familia.map((c) => c.id),
  };
}

/**
 * Resumo de um cartao para a tela de listagem.
 */
export function resumoDoCartao(cartoes, cartaoId, lancamentos, hoje) {
  const cartao = cartoes.find((c) => c.id === cartaoId);
  if (!cartao) return null;

  return {
    cartao,
    faturaAtual: faturaAtual(cartao, lancamentos, hoje),
    proximaFatura: proximaFatura(cartao, lancamentos, hoje),
    limite: limiteDisponivel(cartoes, cartaoId, lancamentos, hoje),
  };
}

// ---------------------------------------------------------------
// Parcelamento
// ---------------------------------------------------------------

/**
 * Transforma uma compra parcelada em N lancamentos.
 *
 * Dois cuidados que evitam erro de centavo e de calendario:
 *
 *   1. o valor e dividido com ratear(), entao a soma das parcelas
 *      e exatamente o valor da compra
 *
 *   2. a data de cada parcela e calculada a partir da compra
 *      ("compra + 3 meses"), e nao somando um mes de cada vez.
 *      Somar de parcela em parcela faria 31/01 virar 28/02 e
 *      depois 28/03, prendendo todas as seguintes no dia 28.
 *
 * @param {{
 *   valorTotal: number, quantidade: number, dataDaCompra: string,
 *   idGrupo: string, modelo: object
 * }} entrada
 * @returns {object[]} lancamentos prontos para salvar
 */
export function gerarParcelas({ valorTotal, quantidade, dataDaCompra, idGrupo, modelo }) {
  if (!Number.isInteger(quantidade) || quantidade < 1) {
    throw new RangeError('A quantidade de parcelas precisa ser um inteiro maior que zero.');
  }

  const valores = ratear(valorTotal, quantidade);

  return valores.map((valor, indice) => ({
    ...modelo,
    id: `${idGrupo}-${indice + 1}`,
    valor,
    data: adicionarMeses(dataDaCompra, indice),
    parcelas: {
      total: quantidade,
      numero: indice + 1,
      id_grupo_parcelamento: idGrupo,
    },
  }));
}

/** Rotulo curto de uma parcela: "3/12". */
export function rotuloDaParcela(lancamento) {
  if (!lancamento.parcelas) return null;
  return `${lancamento.parcelas.numero}/${lancamento.parcelas.total}`;
}

// ---------------------------------------------------------------
// Alertas
// ---------------------------------------------------------------

/**
 * Faturas vencendo nos proximos dias (regra 6 do briefing).
 *
 * @param {object[]} cartoes
 * @param {object[]} lancamentos
 * @param {string} hoje
 * @param {number} [dias]
 */
export function faturasVencendo(cartoes, lancamentos, hoje, dias = 3) {
  const avisos = [];

  for (const cartao of cartoes) {
    if (cartao.tipo !== 'cartao_credito' || !cartao.ativo) continue;

    for (const fatura of faturasDoCartao(cartao, lancamentos, hoje)) {
      if (fatura.total <= 0) continue;
      // Ja paga: nao ha o que lembrar.
      if (fatura.paga) continue;
      if (fatura.situacao !== 'a_vencer') continue;
      if (fatura.diasAteVencer > dias) continue;

      avisos.push({
        codigo: `fatura_vencendo:${cartao.id}:${fatura.competencia}`,
        gravidade: fatura.diasAteVencer <= 1 ? 'alta' : 'media',
        cartao_id: cartao.id,
        cartao_nome: cartao.nome,
        competencia: fatura.competencia,
        vencimento: fatura.vencimento,
        diasAteVencer: fatura.diasAteVencer,
        total: fatura.restante,
      });
    }
  }

  return avisos.sort((a, b) => a.diasAteVencer - b.diasAteVencer);
}

/**
 * ===============================================================
 * Conferência do mês
 *
 * Todo dia 1 a família abre o app de cada banco e compara com o
 * que o Cashapp diz. A regra é "no fim, tudo bate no centavo":
 *
 *   - se bate, o mês fica marcado como conferido;
 *   - se não bate, a diferença vira um LANÇAMENTO DE AJUSTE (juros
 *     do CDI que caíram, uma tarifa que ninguém lançou). Não é um
 *     número trocado em silêncio: o ajuste aparece nos resumos,
 *     com categoria, e o rendimento entra no que vocês ganharam.
 *
 * Ajuste de despesa não come o limite de gastos de ninguém (não
 * foi compra): ver lib/limites.js.
 * ===============================================================
 */

import { formatarCompetencia, inicioDoMes, partesDe } from './datas.js';

/** "AAAA-MM" do mês anterior ao de hoje — o mês que acabou de fechar. */
export function mesAnterior(hoje) {
  const { ano, mes } = partesDe(hoje);
  return mes === 1 ? `${ano - 1}-12` : `${ano}-${String(mes - 1).padStart(2, '0')}`;
}

/**
 * O mês que está esperando conferência, ou null.
 *
 * Do dia 1 em diante, o mês anterior fica pendente até alguém
 * conferir. Banco cadastrado já dentro deste mês não tem o que
 * conferir do mês passado: se todos são assim, nada fica pendente
 * (quem começou a usar o app hoje não leva uma cobrança no susto).
 *
 * @param {{hoje: string, conferencias: object[], contas: object[]}} entrada
 */
export function conferenciaPendente({ hoje, conferencias, contas }) {
  const inicio = inicioDoMes(hoje);
  const existiamAntes = (contas ?? []).filter(
    (conta) => !conta.data_aquisicao || conta.data_aquisicao < inicio,
  );
  if (existiamAntes.length === 0) return null;

  const competencia = mesAnterior(hoje);
  if ((conferencias ?? []).some((c) => c.competencia === competencia)) return null;

  return competencia;
}

/** A conferência mais recente, ou null. */
export function ultimaConferencia(conferencias) {
  return (
    [...(conferencias ?? [])].sort((a, b) =>
      (a.registrado_em ?? '') < (b.registrado_em ?? '') ? 1 : -1,
    )[0] ?? null
  );
}

/** "Novembro de 2026" */
export function rotuloDoMes(competencia) {
  return formatarCompetencia(competencia);
}

/**
 * A categoria que já vem marcada no ajuste.
 *
 * Dinheiro a mais quase sempre é rendimento; a menos, tarifa ou
 * juros cobrados. Sem nada parecido, fica em branco: chutar errado
 * esconderia o motivo de verdade.
 *
 * @param {object[]} categorias  do tipo certo (receita ou despesa)
 * @param {'receita'|'despesa'} tipo
 */
export function categoriaDoAjuste(categorias, tipo) {
  const padrao = tipo === 'receita' ? /rendimento|juros|investimento/i : /tarifa|juros|banc/i;
  return (categorias ?? []).find((c) => padrao.test(c.nome))?.id ?? '';
}

/**
 * O lançamento que fecha a diferença de um banco.
 *
 * @param {{
 *   contaId: string, diferenca: number, categoriaId: string,
 *   data: string, perfilId: string, competencia: string|null
 * }} entrada  diferenca = saldo do banco − saldo do app (centavos)
 */
export function montarAjuste({ contaId, diferenca, categoriaId, data, perfilId, competencia }) {
  return {
    tipo: diferenca > 0 ? 'receita' : 'despesa',
    valor: Math.abs(diferenca),
    data,
    descricao: competencia
      ? `Ajuste da conferência de ${rotuloDoMes(competencia).toLowerCase()}`
      : 'Ajuste de saldo',
    perfil_id: perfilId,
    categoria_id: categoriaId,
    forma_pagamento_id: null,
    conta_id: contaId,
    ajuste: true,
    divisao: null,
    parcelas: null,
  };
}

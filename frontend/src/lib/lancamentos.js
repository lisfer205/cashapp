/**
 * ===============================================================
 * Lancamentos
 *
 * Filtros e somas sobre a lista de lancamentos. Tudo aqui e
 * funcao pura: recebe a lista, devolve outra lista ou um numero.
 *
 * FORMATO DE UM LANCAMENTO
 *
 *   {
 *     id, grupo_id, perfil_id,
 *     tipo: "despesa" | "receita",
 *     valor,             // SEMPRE positivo, em centavos
 *     data,              // "AAAA-MM-DD"
 *     descricao,
 *     categoria_id,
 *     forma_pagamento_id,
 *     compartilhado,     // true = despesa compartilhada; false = pessoal
 *     parcelas: { total, numero, id_grupo_parcelamento } | null,
 *     recorrente: { frequencia, ate } | null,
 *     observacao,
 *     criado_em, criado_por_perfil_id,
 *     arquivado          // nada e apagado de verdade
 *   }
 *
 * Por que "valor" e sempre positivo e o sinal fica no "tipo":
 * porque valor negativo dentro de uma despesa (um estorno) e uma
 * ambiguidade que sempre acaba somando errado em algum lugar.
 * Com o sinal fora do numero, somar despesas e somar receitas
 * sao duas contas separadas e obvias.
 * ===============================================================
 */

import { estaEntre } from './datas.js';
import { somarPor } from './dinheiro.js';

/** Tira da lista o que foi arquivado. */
export function ativos(lancamentos) {
  return lancamentos.filter((l) => !l.arquivado);
}

/**
 * Filtra lancamentos.
 *
 * Todos os criterios sao opcionais e se combinam com "e".
 *
 * @param {object[]} lancamentos
 * @param {{
 *   inicio?: string, fim?: string,
 *   tipo?: 'despesa'|'receita',
 *   perfilId?: string,
 *   categoriaId?: string,
 *   formaPagamentoId?: string,
 *   compartilhado?: boolean,
 *   busca?: string,
 *   incluirArquivados?: boolean
 * }} criterios
 */
export function filtrar(lancamentos, criterios = {}) {
  const {
    inicio,
    fim,
    tipo,
    perfilId,
    categoriaId,
    formaPagamentoId,
    compartilhado,
    busca,
    incluirArquivados = false,
  } = criterios;

  const termo = busca?.trim().toLowerCase();

  return lancamentos.filter((lancamento) => {
    if (!incluirArquivados && lancamento.arquivado) return false;
    if (inicio && fim && !estaEntre(lancamento.data, inicio, fim)) return false;
    if (inicio && !fim && lancamento.data < inicio) return false;
    if (fim && !inicio && lancamento.data > fim) return false;
    if (tipo && lancamento.tipo !== tipo) return false;
    if (perfilId && lancamento.perfil_id !== perfilId) return false;
    if (categoriaId && lancamento.categoria_id !== categoriaId) return false;
    if (formaPagamentoId && lancamento.forma_pagamento_id !== formaPagamentoId) return false;
    if (compartilhado !== undefined && Boolean(lancamento.compartilhado) !== compartilhado) {
      return false;
    }

    if (termo) {
      const descricao = (lancamento.descricao ?? '').toLowerCase();
      const observacao = (lancamento.observacao ?? '').toLowerCase();
      if (!descricao.includes(termo) && !observacao.includes(termo)) return false;
    }

    return true;
  });
}

/** Soma o valor de uma lista de lancamentos. */
export function total(lancamentos) {
  return somarPor(lancamentos, (l) => l.valor);
}

/** Soma só as despesas. */
export function totalDeDespesas(lancamentos) {
  return total(lancamentos.filter((l) => l.tipo === 'despesa' && !l.arquivado));
}

/** Soma só as receitas. */
export function totalDeReceitas(lancamentos) {
  return total(lancamentos.filter((l) => l.tipo === 'receita' && !l.arquivado));
}

/**
 * Agrupa por um campo e soma cada grupo.
 *
 * @param {object[]} lancamentos
 * @param {(lancamento: object) => string} obterChave
 * @returns {Map<string, {chave: string, total: number, quantidade: number, itens: object[]}>}
 */
export function agruparESomar(lancamentos, obterChave) {
  const grupos = new Map();

  for (const lancamento of lancamentos) {
    const chave = obterChave(lancamento) ?? 'sem-chave';
    let grupo = grupos.get(chave);

    if (!grupo) {
      grupo = { chave, total: 0, quantidade: 0, itens: [] };
      grupos.set(chave, grupo);
    }

    grupo.total += lancamento.valor;
    grupo.quantidade += 1;
    grupo.itens.push(lancamento);
  }

  return grupos;
}

/** Ordena por data, do mais recente para o mais antigo. */
export function maisRecentesPrimeiro(lancamentos) {
  return [...lancamentos].sort((a, b) => {
    if (a.data !== b.data) return a.data < b.data ? 1 : -1;
    // Mesmo dia: desempata pelo momento em que foi registrado, para
    // a lista nao ficar dancando a cada renderizacao.
    return (a.criado_em ?? '') < (b.criado_em ?? '') ? 1 : -1;
  });
}

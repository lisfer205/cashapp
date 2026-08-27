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
 *     divisao,           // null = so do perfil_id; ou [{perfil_id, valor}]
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
 *
 * DESPESA DIVIDIDA
 *
 * Um jantar de R$ 200 rachado entre duas pessoas nao vira dois
 * lancamentos de R$ 100: continua sendo UM lancamento de R$ 200,
 * com uma "divisao" dizendo quanto pesa no limite de cada um.
 *
 *   divisao: [
 *     { perfil_id: "a", valor: 10000 },
 *     { perfil_id: "b", valor: 10000 },
 *   ]
 *
 * Isso importa porque a conta aconteceu uma vez so. Se virassem
 * dois lancamentos, editar o valor exigiria achar e corrigir os
 * dois, e apagar um deixaria meia despesa viva. Alem disso a
 * fatura do cartao precisa dos R$ 200 inteiros, nao da metade.
 *
 * A soma da divisao SEMPRE bate com o valor. Quem divide e o
 * ratear() de dinheiro.js, que distribui a sobra em centavos.
 *
 * divisao null significa "e tudo do perfil_id" — o caso comum.
 * ===============================================================
 */

import { estaEntre } from './datas.js';
import { somarPor } from './dinheiro.js';

/** Tira da lista o que foi arquivado. */
export function ativos(lancamentos) {
  return lancamentos.filter((l) => !l.arquivado);
}

/** true quando o lancamento pesa no limite de mais de uma pessoa. */
export function ehDividido(lancamento) {
  return Array.isArray(lancamento?.divisao) && lancamento.divisao.length > 1;
}

/** Os perfis que participam do lancamento, dividido ou nao. */
export function perfisDoLancamento(lancamento) {
  if (!Array.isArray(lancamento?.divisao) || lancamento.divisao.length === 0) {
    return lancamento?.perfil_id ? [lancamento.perfil_id] : [];
  }
  return lancamento.divisao.map((parte) => parte.perfil_id);
}

/**
 * Quanto deste lancamento pesa no limite de um perfil.
 *
 * Sem divisao, o dono leva tudo e os outros levam zero.
 *
 * @returns {number} centavos
 */
export function parteDoPerfil(lancamento, perfilId) {
  if (!Array.isArray(lancamento?.divisao) || lancamento.divisao.length === 0) {
    return lancamento?.perfil_id === perfilId ? lancamento.valor : 0;
  }

  return lancamento.divisao
    .filter((parte) => parte.perfil_id === perfilId)
    .reduce((soma, parte) => soma + parte.valor, 0);
}

/** Soma quanto as despesas de uma lista pesam no limite de um perfil. */
export function totalDeDespesasDoPerfil(lancamentos, perfilId) {
  return lancamentos
    .filter((l) => l.tipo === 'despesa' && !l.arquivado)
    .reduce((soma, l) => soma + parteDoPerfil(l, perfilId), 0);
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
 *   dividido?: boolean,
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
    dividido,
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
    /**
     * Filtrar por pessoa olha quem PARTICIPA, nao so quem lancou.
     * Um jantar que voce pagou e dividiu comigo aparece na minha
     * lista tambem — senao eu veria meu limite consumido por uma
     * despesa que nao consigo encontrar em lugar nenhum.
     */
    if (perfilId && !perfisDoLancamento(lancamento).includes(perfilId)) return false;
    if (categoriaId && lancamento.categoria_id !== categoriaId) return false;
    if (formaPagamentoId && lancamento.forma_pagamento_id !== formaPagamentoId) return false;
    if (dividido !== undefined && ehDividido(lancamento) !== dividido) return false;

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

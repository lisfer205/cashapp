/**
 * ===============================================================
 * Resumos
 *
 * Junta tudo que os outros modulos calculam num retrato de um
 * periodo: quanto entrou, quanto saiu, quanto foi guardado, onde
 * o dinheiro foi parar e como isso se compara com o periodo
 * anterior.
 *
 * Duas regras que este modulo respeita e sao faceis de quebrar:
 *
 *   1. a configuracao usada e a que valia NAQUELE periodo, nunca
 *      a de hoje (por isso tudo passa por calcularLimites)
 *
 *   2. emprestimo nao e despesa nem receita. Ele nao aparece em
 *      "quanto gastei" — so no patrimonio.
 * ===============================================================
 */

import {
  adicionarDias,
  competenciaDe,
  diferencaEmDias,
  estaEntre,
  montar,
  periodo as montarPeriodo,
  periodoAnterior,
} from './datas.js';
import { percentualEntre, somarPor } from './dinheiro.js';
import { alvosDaRegra } from './configuracao.js';
import { calcularLimites } from './limites.js';
import {
  agruparESomar,
  ehDividido,
  filtrar,
  parteDoPerfil,
  perfisDoLancamento,
} from './lancamentos.js';

// ---------------------------------------------------------------
// Resumo de um periodo
// ---------------------------------------------------------------

/**
 * O retrato completo de um periodo.
 *
 * @param {{
 *   lancamentos: object[],
 *   categorias?: object[],
 *   perfis?: object[],
 *   metas?: object[],
 *   configuracoes?: object[],
 *   periodo: {tipo: string, inicio: string, fim: string, rotulo?: string},
 *   hoje?: string
 * }} entrada
 */
export function resumoDoPeriodo({
  lancamentos,
  categorias = [],
  perfis = [],
  metas = [],
  configuracoes = [],
  periodo,
  hoje,
}) {
  const doPeriodo = filtrar(lancamentos, { inicio: periodo.inicio, fim: periodo.fim });

  const despesas = doPeriodo.filter((l) => l.tipo === 'despesa');
  const receitas = doPeriodo.filter((l) => l.tipo === 'receita');

  const totalGanho = somarPor(receitas, (l) => l.valor);
  const totalGasto = somarPor(despesas, (l) => l.valor);
  const totalGuardado = aportesNoPeriodo(metas, periodo);

  const limites = calcularLimites({ configuracoes, perfis, lancamentos, periodo, hoje });

  return {
    periodo,

    // ---- Os quatro numeros do topo ----
    totalGanho,
    totalGasto,
    totalGuardado,
    // O que sobrou depois de gastar E de guardar.
    sobra: totalGanho - totalGasto - totalGuardado,

    quantidadeDeLancamentos: doPeriodo.length,

    // ---- Quebras ----
    porCategoria: quebrarPorCategoria(despesas, categorias, totalGasto),
    porPerfil: quebrarPorPerfil(despesas, perfis, totalGasto),
    porNatureza: quebrarPorNatureza(despesas, categorias, totalGasto),

    // ---- Orcamento ----
    limites,
    aderencia: analisarAderencia(despesas, categorias, limites, totalGasto),
  };
}

/** Soma os aportes feitos as metas dentro do periodo. */
function aportesNoPeriodo(metas, periodo) {
  let total = 0;

  for (const meta of metas) {
    if (meta.arquivada) continue;
    for (const aporte of meta.historico_aportes ?? []) {
      if (estaEntre(aporte.data, periodo.inicio, periodo.fim)) total += aporte.valor;
    }
  }

  return total;
}

// ---------------------------------------------------------------
// Quebras
// ---------------------------------------------------------------

function quebrarPorCategoria(despesas, categorias, totalGasto) {
  const porId = new Map(categorias.map((c) => [c.id, c]));
  const grupos = agruparESomar(despesas, (l) => l.categoria_id);

  return [...grupos.values()]
    .map((grupo) => {
      const categoria = porId.get(grupo.chave);
      return {
        categoria_id: grupo.chave,
        nome: categoria?.nome ?? 'Sem categoria',
        icone: categoria?.icone ?? 'ajuda',
        cor: categoria?.cor ?? '#7b8794',
        natureza: categoria?.natureza ?? 'desejo',
        total: grupo.total,
        quantidade: grupo.quantidade,
        percentual: percentualEntre(grupo.total, totalGasto),
      };
    })
    .sort((a, b) => b.total - a.total);
}

/**
 * Quanto cada pessoa gastou.
 *
 * Nao da para agrupar por perfil_id: uma despesa dividida pesa em
 * mais de uma pessoa ao mesmo tempo. Entao percorremos os perfis e
 * perguntamos, para cada despesa, qual a parte daquela pessoa.
 */
function quebrarPorPerfil(despesas, perfis, totalGasto) {
  const porId = new Map(perfis.map((p) => [p.id, p]));

  /**
   * Perfil que aparece nas despesas mas nao esta mais na lista
   * (arquivado, ou um backup de outra epoca) entra mesmo assim.
   * Ignora-lo faria a soma das linhas nao bater com o total, e a
   * pessoa passaria a tarde procurando o dinheiro que faltou.
   */
  const idsNasDespesas = new Set(despesas.flatMap((l) => perfisDoLancamento(l)));
  for (const id of idsNasDespesas) {
    if (!porId.has(id)) porId.set(id, { id, nome: 'Perfil removido' });
  }

  return [...porId.values()]
    .map((perfil) => {
      const doPerfil = despesas.filter((l) => perfisDoLancamento(l).includes(perfil.id));

      const total = doPerfil.reduce((soma, l) => soma + parteDoPerfil(l, perfil.id), 0);

      return {
        perfil_id: perfil.id,
        nome: perfil.nome ?? 'Perfil removido',
        cor: perfil.avatar_cor ?? '#7b8794',
        total,
        quantidade: doPerfil.length,
        percentual: percentualEntre(total, totalGasto),
        // A parte dele no que foi rachado com outras pessoas.
        dividido: doPerfil
          .filter((l) => ehDividido(l))
          .reduce((soma, l) => soma + parteDoPerfil(l, perfil.id), 0),
        // O que e so dele.
        proprio: doPerfil
          .filter((l) => !ehDividido(l))
          .reduce((soma, l) => soma + parteDoPerfil(l, perfil.id), 0),
      };
    })
    .filter((linha) => linha.quantidade > 0)
    .sort((a, b) => b.total - a.total);
}

/** Agrupa por essencial / desejo / investimento (base da regra 50-30-20). */
function quebrarPorNatureza(despesas, categorias, totalGasto) {
  const naturezaDe = new Map(categorias.map((c) => [c.id, c.natureza ?? 'desejo']));

  const totais = { essencial: 0, desejo: 0, investimento: 0 };

  for (const despesa of despesas) {
    const natureza = naturezaDe.get(despesa.categoria_id) ?? 'desejo';
    totais[natureza] = (totais[natureza] ?? 0) + despesa.valor;
  }

  return {
    essencial: {
      total: totais.essencial,
      percentual: percentualEntre(totais.essencial, totalGasto),
    },
    desejo: {
      total: totais.desejo,
      percentual: percentualEntre(totais.desejo, totalGasto),
    },
    investimento: {
      total: totais.investimento,
      percentual: percentualEntre(totais.investimento, totalGasto),
    },
  };
}

// ---------------------------------------------------------------
// Aderencia ao orcamento
// ---------------------------------------------------------------

/**
 * Ficou dentro do combinado? E se nao ficou, por causa de que?
 *
 * A comparacao da regra (50/30/20 e afins) e feita sobre a RENDA,
 * nao sobre o total gasto. Comparar com o total gasto esconderia
 * o problema: quem gastou tudo em desejos teria "100% de desejos"
 * tanto num mes tranquilo quanto num mes desastroso.
 */
function analisarAderencia(despesas, categorias, limites, totalGasto) {
  const config = limites.config;
  const alvos = alvosDaRegra(config);
  const renda = limites.orcamento.renda;

  const naturezaDe = new Map(categorias.map((c) => [c.id, c.natureza ?? 'desejo']));

  const gastoPorNatureza = { essencial: 0, desejo: 0, investimento: 0 };
  for (const despesa of despesas) {
    const natureza = naturezaDe.get(despesa.categoria_id) ?? 'desejo';
    gastoPorNatureza[natureza] = (gastoPorNatureza[natureza] ?? 0) + despesa.valor;
  }

  const dentroDoLimite = !limites.grupo.estourou;

  if (!alvos || renda <= 0) {
    return {
      temRegra: false,
      regra: config?.regra_orcamento ?? null,
      dentroDoLimite,
      estourouPor: dentroDoLimite ? 0 : -limites.grupo.restante,
      naturezas: [],
      categoriasQueMaisPesaram: maioresCategorias(despesas, categorias, totalGasto),
    };
  }

  const naturezas = ['essencial', 'desejo'].map((natureza) => {
    const alvoPercentual = alvos[natureza];
    const alvoValor = Math.round((renda * alvoPercentual) / 100);
    const gasto = gastoPorNatureza[natureza];

    return {
      natureza,
      rotulo: natureza === 'essencial' ? 'Essenciais' : 'Desejos',
      alvoPercentual,
      alvoValor,
      gasto,
      percentualDaRenda: percentualEntre(gasto, renda),
      estourou: gasto > alvoValor,
      diferenca: gasto - alvoValor,
    };
  });

  return {
    temRegra: true,
    regra: config.regra_orcamento,
    alvos,
    renda,
    dentroDoLimite,
    estourouPor: dentroDoLimite ? 0 : -limites.grupo.restante,
    naturezas,
    naturezasEstouradas: naturezas.filter((n) => n.estourou),
    categoriasQueMaisPesaram: maioresCategorias(despesas, categorias, totalGasto),
  };
}

/** As tres categorias que mais consumiram o periodo. */
function maioresCategorias(despesas, categorias, totalGasto) {
  return quebrarPorCategoria(despesas, categorias, totalGasto).slice(0, 3);
}

// ---------------------------------------------------------------
// Comparativo com o periodo anterior
// ---------------------------------------------------------------

/**
 * Variacao de um numero entre dois periodos.
 *
 * @param {number} atual
 * @param {number} anterior
 */
export function variacao(atual, anterior) {
  const diferenca = atual - anterior;

  return {
    atual,
    anterior,
    diferenca,
    // Sem base de comparacao, a variacao percentual nao existe —
    // e "aumentou infinito%" nao ajuda ninguem.
    percentual: anterior === 0 ? null : (diferenca / Math.abs(anterior)) * 100,
    direcao: diferenca > 0 ? 'subiu' : diferenca < 0 ? 'desceu' : 'igual',
  };
}

/**
 * Resumo do periodo junto com o comparativo com o anterior.
 *
 * @param {Parameters<typeof resumoDoPeriodo>[0]} entrada
 */
export function resumoComComparativo(entrada) {
  const atual = resumoDoPeriodo(entrada);
  const anterior = resumoDoPeriodo({
    ...entrada,
    periodo: periodoAnterior(entrada.periodo),
  });

  return {
    ...atual,
    anterior,
    comparativo: {
      ganho: variacao(atual.totalGanho, anterior.totalGanho),
      gasto: variacao(atual.totalGasto, anterior.totalGasto),
      guardado: variacao(atual.totalGuardado, anterior.totalGuardado),
      sobra: variacao(atual.sobra, anterior.sobra),
      porCategoria: compararCategorias(atual.porCategoria, anterior.porCategoria),
    },
  };
}

function compararCategorias(atuais, anteriores) {
  const porId = new Map(anteriores.map((c) => [c.categoria_id, c.total]));

  return atuais
    .map((categoria) => ({
      categoria_id: categoria.categoria_id,
      nome: categoria.nome,
      ...variacao(categoria.total, porId.get(categoria.categoria_id) ?? 0),
    }))
    .sort((a, b) => Math.abs(b.diferenca) - Math.abs(a.diferenca));
}

// ---------------------------------------------------------------
// Series para graficos
// ---------------------------------------------------------------

/**
 * Um ponto por mes do ano, para o grafico de barras.
 */
export function serieMensal(lancamentos, ano) {
  const ativos = filtrar(lancamentos, {
    inicio: montar(ano, 1, 1),
    fim: montar(ano, 12, 31),
  });

  const meses = Array.from({ length: 12 }, (_, indice) => ({
    competencia: `${ano}-${String(indice + 1).padStart(2, '0')}`,
    mes: indice + 1,
    ganho: 0,
    gasto: 0,
  }));

  for (const lancamento of ativos) {
    const indice = Number(competenciaDe(lancamento.data).slice(5)) - 1;
    if (indice < 0 || indice > 11) continue;

    if (lancamento.tipo === 'receita') meses[indice].ganho += lancamento.valor;
    else meses[indice].gasto += lancamento.valor;
  }

  return meses.map((mes) => ({ ...mes, saldo: mes.ganho - mes.gasto }));
}

/**
 * Mapa de calor anual, no estilo do GitHub.
 *
 * Devolve TODOS os dias do ano, inclusive os sem gasto — senao o
 * calendario ficaria com buracos.
 *
 * Os niveis 1 a 4 saem dos quartis dos dias que tiveram gasto.
 * Usar quartis, e nao "porcentagem do maior", evita que um unico
 * dia caro (a compra do ano) achate todos os outros no nivel 1.
 */
export function heatmapAnual(lancamentos, ano) {
  const inicio = montar(ano, 1, 1);
  const fim = montar(ano, 12, 31);

  const despesas = filtrar(lancamentos, { inicio, fim, tipo: 'despesa' });

  const porDia = new Map();
  for (const despesa of despesas) {
    porDia.set(despesa.data, (porDia.get(despesa.data) ?? 0) + despesa.valor);
  }

  const valores = [...porDia.values()].sort((a, b) => a - b);
  const cortes = quartis(valores);

  const dias = [];
  const totalDeDias = diferencaEmDias(inicio, fim);

  for (let i = 0; i <= totalDeDias; i += 1) {
    const data = adicionarDias(inicio, i);
    const total = porDia.get(data) ?? 0;
    dias.push({ data, total, nivel: nivelDoDia(total, cortes) });
  }

  return {
    ano,
    dias,
    diasComGasto: valores.length,
    maiorGastoDoDia: valores.at(-1) ?? 0,
    totalDoAno: valores.reduce((soma, v) => soma + v, 0),
  };
}

function quartis(valoresOrdenados) {
  if (valoresOrdenados.length === 0) return null;

  const em = (fracao) => valoresOrdenados[Math.floor((valoresOrdenados.length - 1) * fracao)];
  return { q1: em(0.25), q2: em(0.5), q3: em(0.75) };
}

function nivelDoDia(total, cortes) {
  if (total <= 0 || !cortes) return 0;
  if (total <= cortes.q1) return 1;
  if (total <= cortes.q2) return 2;
  if (total <= cortes.q3) return 3;
  return 4;
}

/**
 * Serie de resumos mensais, para acompanhar a evolucao e para
 * alimentar a deteccao de estouro repetido.
 *
 * @param {Parameters<typeof resumoDoPeriodo>[0]} entrada
 * @param {string[]} competencias  ex.: ["2026-06", "2026-07", "2026-08"]
 */
export function historicoMensal(entrada, competencias) {
  return competencias.map((competencia) => {
    const [ano, mes] = competencia.split('-').map(Number);
    const doMes = montarPeriodo('mes', montar(ano, mes, 1));
    const resumo = resumoDoPeriodo({ ...entrada, periodo: doMes });

    return {
      competencia,
      totalGanho: resumo.totalGanho,
      totalGasto: resumo.totalGasto,
      totalGuardado: resumo.totalGuardado,
      sobra: resumo.sobra,
      estourou: resumo.limites.grupo.estourou,
      porPerfil: resumo.limites.porPerfil.map((p) => ({
        perfil_id: p.perfil_id,
        estourou: p.estourou,
      })),
    };
  });
}

/**
 * ===============================================================
 * Formatacao para a tela
 *
 * Tudo que transforma numero em texto para uma pessoa ler mora
 * aqui. Os calculos ficam nos outros modulos; este so se importa
 * com como a coisa aparece.
 *
 * Padrao brasileiro em tudo: R$ 1.234,56 e 25/08/2026.
 * ===============================================================
 */

import { formatarCompetencia, formatarData, nomeDoDiaDaSemana, partesDe } from './datas.js';
import { formatar as formatarValor, paraUnidades } from './dinheiro.js';

export { formatarCompetencia, formatarData, nomeDoDiaDaSemana };

/**
 * Dinheiro, no formato completo.
 *
 * @param {number} centavos
 * @param {string} [moeda]
 * @param {{comSimbolo?: boolean, sinalSempre?: boolean}} [opcoes]
 */
export function dinheiro(centavos, moeda = 'BRL', opcoes = {}) {
  return formatarValor(centavos ?? 0, { moeda, ...opcoes });
}

/**
 * Dinheiro encurtado, para caber em rotulo de grafico e cartao
 * pequeno: R$ 1,2 mil, R$ 45,3 mil, R$ 1,2 mi.
 *
 * Abaixo de mil reais mostra o valor cheio — arredondar R$ 89,90
 * para "R$ 90" numa tela de financas passa desleixo.
 */
export function dinheiroCurto(centavos, moeda = 'BRL') {
  const valor = paraUnidades(Math.abs(centavos ?? 0));
  const sinal = (centavos ?? 0) < 0 ? '-' : '';
  const simbolo = simboloDaMoeda(moeda);

  if (valor < 1000) return dinheiro(centavos, moeda);

  if (valor < 1_000_000) {
    return `${sinal}${simbolo} ${arredondar(valor / 1000)} mil`;
  }

  if (valor < 1_000_000_000) {
    return `${sinal}${simbolo} ${arredondar(valor / 1_000_000)} mi`;
  }

  return `${sinal}${simbolo} ${arredondar(valor / 1_000_000_000)} bi`;
}

function arredondar(valor) {
  // Uma casa decimal, e sem o ",0" inutil no fim.
  const texto = (Math.round(valor * 10) / 10).toFixed(1).replace('.', ',');
  return texto.endsWith(',0') ? texto.slice(0, -2) : texto;
}

export function simboloDaMoeda(moeda = 'BRL') {
  const simbolos = { BRL: 'R$', USD: 'US$', EUR: '€' };
  return simbolos[moeda] ?? moeda;
}

/**
 * Percentual arredondado, com virgula decimal.
 *
 * @param {number} valor
 * @param {number} [casas]
 */
export function percentual(valor, casas = 0) {
  if (!Number.isFinite(valor)) return '—';
  return `${valor.toFixed(casas).replace('.', ',')}%`;
}

/** Percentual com sinal, para o comparativo dos resumos. */
export function percentualComSinal(valor, casas = 0) {
  if (valor === null || !Number.isFinite(valor)) return '—';
  const sinal = valor > 0 ? '↑' : valor < 0 ? '↓' : '';
  return `${sinal} ${percentual(Math.abs(valor), casas)}`;
}

/**
 * Data em linguagem de gente, quando ajuda.
 *
 * Hoje e ontem aparecem pelo nome; o resto vem como data mesmo.
 * Isso ajuda na lista de lancamentos, onde a maioria e recente.
 */
export function dataAmigavel(iso, hoje) {
  if (!iso) return '';
  if (!hoje) return formatarData(iso);

  if (iso === hoje) return 'Hoje';

  const ontem = diaAnterior(hoje);
  if (iso === ontem) return 'Ontem';

  const { ano } = partesDe(iso);
  const { ano: anoAtual } = partesDe(hoje);

  // Data do mesmo ano nao precisa repetir o ano.
  if (ano === anoAtual) return formatarData(iso).slice(0, 5);

  return formatarData(iso);
}

function diaAnterior(iso) {
  const { ano, mes, dia } = partesDe(iso);
  const data = new Date(Date.UTC(ano, mes - 1, dia - 1));
  const p = (n) => String(n).padStart(2, '0');
  return `${data.getUTCFullYear()}-${p(data.getUTCMonth() + 1)}-${p(data.getUTCDate())}`;
}

/**
 * Singular ou plural conforme a quantidade.
 *
 * pluralizar(1, 'lançamento', 'lançamentos') -> "1 lançamento"
 */
export function pluralizar(quantidade, singular, plural) {
  return `${quantidade} ${quantidade === 1 ? singular : plural}`;
}

/** "3 meses", "1 mês", "mais de 10 anos". */
export function duracaoEmMeses(meses) {
  if (meses === null || meses === undefined) return '—';
  if (meses <= 0) return 'agora';
  if (meses === 1) return '1 mês';
  if (meses < 12) return `${meses} meses`;

  const anos = Math.floor(meses / 12);
  const resto = meses % 12;

  if (anos > 10) return 'mais de 10 anos';
  if (resto === 0) return anos === 1 ? '1 ano' : `${anos} anos`;

  return `${anos === 1 ? '1 ano' : `${anos} anos`} e ${resto === 1 ? '1 mês' : `${resto} meses`}`;
}

/** Corta texto comprido sem cortar palavra no meio de forma feia. */
export function encurtar(texto, limite = 40) {
  if (!texto || texto.length <= limite) return texto ?? '';
  return `${texto.slice(0, limite - 1).trimEnd()}…`;
}

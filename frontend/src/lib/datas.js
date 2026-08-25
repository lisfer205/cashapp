/**
 * ===============================================================
 * Datas
 *
 * REGRA QUE VALE PARA O APP INTEIRO:
 * data de lancamento e um TEXTO no formato "AAAA-MM-DD".
 *
 * Sem hora, sem fuso, sem objeto Date circulando por ai.
 *
 * Por que? Porque objeto Date carrega fuso horario, e fuso e a
 * fonte campea de bug em app financeiro:
 *
 *     new Date('2026-08-25')        -> meia-noite em UTC
 *     ...impresso no Brasil (UTC-3) -> 24/08/2026 as 21h
 *
 * Ou seja: um gasto do dia 25 apareceria no dia 24, e no ultimo
 * dia do mes iria parar no resumo do mes errado. Com texto puro
 * isso nao existe: "2026-08-25" e o dia 25, em qualquer lugar
 * do mundo.
 *
 * Bonus: no formato AAAA-MM-DD, comparar como texto da o mesmo
 * resultado que comparar como data. "2026-08-09" < "2026-08-10"
 * e verdadeiro tanto em ordem alfabetica quanto no calendario.
 *
 * As contas internas usam Date em UTC, que nao tem horario de
 * verao e portanto nao tem dia de 23 ou 25 horas.
 * ===============================================================
 */

const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

const DIAS_DA_SEMANA = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
];

const UM_DIA_EM_MS = 24 * 60 * 60 * 1000;

/** Completa com zero a esquerda: 7 -> "07". */
function doisDigitos(numero) {
  return String(numero).padStart(2, '0');
}

// ---------------------------------------------------------------
// Validacao e conversao
// ---------------------------------------------------------------

/** O texto e uma data valida no formato AAAA-MM-DD? */
export function ehData(valor) {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;

  const [ano, mes, dia] = valor.split('-').map(Number);
  if (mes < 1 || mes > 12) return false;
  // Rejeita 31 de fevereiro e companhia.
  return dia >= 1 && dia <= ultimoDiaDoMes(ano, mes);
}

/** Quebra a data em numeros. */
export function partesDe(data) {
  const [ano, mes, dia] = data.split('-').map(Number);
  return { ano, mes, dia };
}

/**
 * Monta uma data a partir de numeros, ajustando o dia para caber
 * no mes.
 *
 * montar(2026, 2, 31) -> "2026-02-28"
 *
 * Esse ajuste e essencial para cartao de credito: um cartao que
 * fecha dia 31 precisa fechar dia 28 em fevereiro.
 */
export function montar(ano, mes, dia) {
  const diaAjustado = Math.min(Math.max(dia, 1), ultimoDiaDoMes(ano, mes));
  return `${ano}-${doisDigitos(mes)}-${doisDigitos(diaAjustado)}`;
}

/** Quantos dias tem o mes. */
export function ultimoDiaDoMes(ano, mes) {
  // Dia 0 do mes seguinte e o ultimo dia deste mes.
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

/** Converte para milissegundos UTC (uso interno das contas). */
function paraMs(data) {
  const { ano, mes, dia } = partesDe(data);
  return Date.UTC(ano, mes - 1, dia);
}

/** Volta de milissegundos UTC para texto. */
function deMs(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${doisDigitos(d.getUTCMonth() + 1)}-${doisDigitos(d.getUTCDate())}`;
}

/**
 * A data de hoje.
 *
 * E a UNICA funcao deste arquivo que olha o relogio. Todo o resto
 * e funcao pura, e recebe a data de hoje como parametro — e isso
 * que permite testar "o que acontece em 10 de setembro" sem
 * precisar esperar setembro chegar.
 *
 * @param {Date} [agora]  injetavel nos testes
 */
export function hoje(agora = new Date()) {
  return `${agora.getFullYear()}-${doisDigitos(agora.getMonth() + 1)}-${doisDigitos(agora.getDate())}`;
}

// ---------------------------------------------------------------
// Comparacao
// ---------------------------------------------------------------

/** Negativo se a < b, zero se iguais, positivo se a > b. */
export function comparar(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function ehAntesDe(a, b) {
  return a < b;
}

export function ehDepoisDe(a, b) {
  return a > b;
}

/** A data esta dentro do intervalo, incluindo as pontas? */
export function estaEntre(data, inicio, fim) {
  return data >= inicio && data <= fim;
}

/** Diferenca em dias (b - a). */
export function diferencaEmDias(a, b) {
  return Math.round((paraMs(b) - paraMs(a)) / UM_DIA_EM_MS);
}

// ---------------------------------------------------------------
// Aritmetica
// ---------------------------------------------------------------

export function adicionarDias(data, quantidade) {
  return deMs(paraMs(data) + quantidade * UM_DIA_EM_MS);
}

/**
 * Soma meses, mantendo o dia quando ele existe no mes de destino.
 *
 *     adicionarMeses("2026-01-31", 1)  ->  "2026-02-28"
 *     adicionarMeses("2026-03-15", -1) ->  "2026-02-15"
 *
 * Note que somar 1 mes e depois subtrair 1 mes nem sempre volta
 * para a data original — e assim que calendario funciona, nao e
 * defeito. Por isso o parcelamento sempre calcula a partir da
 * data da compra, e nunca somando de parcela em parcela.
 */
export function adicionarMeses(data, quantidade) {
  const { ano, mes, dia } = partesDe(data);
  const totalDeMeses = (ano * 12 + (mes - 1)) + quantidade;
  const anoDestino = Math.floor(totalDeMeses / 12);
  const mesDestino = (totalDeMeses % 12) + 1;
  return montar(anoDestino, mesDestino, dia);
}

/** Quantos meses inteiros separam duas datas. */
export function diferencaEmMeses(a, b) {
  const inicio = partesDe(a);
  const fim = partesDe(b);
  return (fim.ano - inicio.ano) * 12 + (fim.mes - inicio.mes);
}

/**
 * Quantos anos separam duas datas, com casas decimais.
 *
 * Conta em meses de calendario, e nao em "dias divididos por
 * 365,25". A diferenca importa na projecao de patrimonio: com
 * media de dias, um carro comprado em 25/08/2025 nao teria
 * perdido exatamente 10% em 25/08/2026, e sim 9,993% — porque o
 * ano teve 365 dias e a conta esperava 365,25.
 *
 * Ninguem entende um numero desses. Aqui, aniversario de compra
 * da exatamente um ano.
 */
export function anosEntre(inicio, fim) {
  if (fim < inicio) return -anosEntre(fim, inicio);

  let meses = diferencaEmMeses(inicio, fim);

  // O mes so conta como completo depois de passar o dia.
  if (partesDe(fim).dia < partesDe(inicio).dia) meses -= 1;
  if (meses < 0) meses = 0;

  // A sobra vira fracao do mes em andamento.
  const marco = adicionarMeses(inicio, meses);
  const proximoMarco = adicionarMeses(inicio, meses + 1);
  const diasDoTrecho = diferencaEmDias(marco, proximoMarco);
  const diasDecorridos = diferencaEmDias(marco, fim);
  const fracao = diasDoTrecho > 0 ? diasDecorridos / diasDoTrecho : 0;

  return (meses + fracao) / 12;
}

// ---------------------------------------------------------------
// Recortes de calendario
// ---------------------------------------------------------------

export function inicioDoMes(data) {
  const { ano, mes } = partesDe(data);
  return montar(ano, mes, 1);
}

export function fimDoMes(data) {
  const { ano, mes } = partesDe(data);
  return montar(ano, mes, ultimoDiaDoMes(ano, mes));
}

/** 0 = domingo, 6 = sabado. */
export function diaDaSemana(data) {
  return new Date(paraMs(data)).getUTCDay();
}

/**
 * Primeiro dia da semana que contem a data.
 *
 * @param {string} data
 * @param {number} [primeiroDia]  0 = domingo (padrao no Brasil),
 *                                1 = segunda (padrao ISO)
 */
export function inicioDaSemana(data, primeiroDia = 0) {
  const recuo = (diaDaSemana(data) - primeiroDia + 7) % 7;
  return adicionarDias(data, -recuo);
}

/** "AAAA-MM" — usado para agrupar por mes e identificar faturas. */
export function competenciaDe(data) {
  return data.slice(0, 7);
}

// ---------------------------------------------------------------
// Periodos
// ---------------------------------------------------------------

/** Tipos aceitos pela tela de Resumos. */
export const TIPOS_DE_PERIODO = [
  'dia',
  'semana',
  'mes',
  'trimestre',
  'semestre',
  'ano',
  'personalizado',
];

/**
 * Monta o intervalo de um periodo em torno de uma data.
 *
 * @param {string} tipo
 * @param {string} referencia  qualquer data dentro do periodo
 * @param {{inicio?: string, fim?: string, primeiroDiaDaSemana?: number}} [opcoes]
 * @returns {{tipo: string, inicio: string, fim: string, rotulo: string}}
 */
export function periodo(tipo, referencia, opcoes = {}) {
  const { ano, mes } = partesDe(referencia);

  switch (tipo) {
    case 'dia':
      return { tipo, inicio: referencia, fim: referencia, rotulo: formatarData(referencia) };

    case 'semana': {
      const inicio = inicioDaSemana(referencia, opcoes.primeiroDiaDaSemana ?? 0);
      const fim = adicionarDias(inicio, 6);
      return { tipo, inicio, fim, rotulo: `${formatarDiaMes(inicio)} a ${formatarData(fim)}` };
    }

    case 'mes':
      return {
        tipo,
        inicio: montar(ano, mes, 1),
        fim: montar(ano, mes, ultimoDiaDoMes(ano, mes)),
        rotulo: `${capitalizar(MESES[mes - 1])} de ${ano}`,
      };

    case 'trimestre': {
      const numero = Math.floor((mes - 1) / 3);
      const mesInicial = numero * 3 + 1;
      return {
        tipo,
        inicio: montar(ano, mesInicial, 1),
        fim: montar(ano, mesInicial + 2, ultimoDiaDoMes(ano, mesInicial + 2)),
        rotulo: `${numero + 1}º trimestre de ${ano}`,
      };
    }

    case 'semestre': {
      const numero = mes <= 6 ? 0 : 1;
      const mesInicial = numero * 6 + 1;
      return {
        tipo,
        inicio: montar(ano, mesInicial, 1),
        fim: montar(ano, mesInicial + 5, ultimoDiaDoMes(ano, mesInicial + 5)),
        rotulo: `${numero + 1}º semestre de ${ano}`,
      };
    }

    case 'ano':
      return {
        tipo,
        inicio: montar(ano, 1, 1),
        fim: montar(ano, 12, 31),
        rotulo: String(ano),
      };

    case 'personalizado': {
      const inicio = opcoes.inicio ?? referencia;
      const fim = opcoes.fim ?? referencia;
      return {
        tipo,
        inicio,
        fim,
        rotulo: `${formatarData(inicio)} a ${formatarData(fim)}`,
      };
    }

    default:
      throw new RangeError(`Tipo de periodo desconhecido: ${tipo}`);
  }
}

/**
 * O periodo imediatamente anterior, do mesmo tamanho.
 * E o que alimenta o comparativo "gastou 12% a mais que no mes
 * passado" da tela de Resumos.
 */
export function periodoAnterior(atual, opcoes = {}) {
  switch (atual.tipo) {
    case 'dia':
      return periodo('dia', adicionarDias(atual.inicio, -1), opcoes);
    case 'semana':
      return periodo('semana', adicionarDias(atual.inicio, -7), opcoes);
    case 'mes':
      return periodo('mes', adicionarMeses(atual.inicio, -1), opcoes);
    case 'trimestre':
      return periodo('trimestre', adicionarMeses(atual.inicio, -3), opcoes);
    case 'semestre':
      return periodo('semestre', adicionarMeses(atual.inicio, -6), opcoes);
    case 'ano':
      return periodo('ano', adicionarMeses(atual.inicio, -12), opcoes);
    case 'personalizado': {
      // Mesma quantidade de dias, encaixada logo antes.
      const duracao = diferencaEmDias(atual.inicio, atual.fim);
      const fim = adicionarDias(atual.inicio, -1);
      const inicio = adicionarDias(fim, -duracao);
      return periodo('personalizado', inicio, { inicio, fim });
    }
    default:
      throw new RangeError(`Tipo de periodo desconhecido: ${atual.tipo}`);
  }
}

// ---------------------------------------------------------------
// Formatacao
// ---------------------------------------------------------------

/** "2026-08-25" -> "25/08/2026" */
export function formatarData(data) {
  const { ano, mes, dia } = partesDe(data);
  return `${doisDigitos(dia)}/${doisDigitos(mes)}/${ano}`;
}

/** "2026-08-25" -> "25/08" */
export function formatarDiaMes(data) {
  const { mes, dia } = partesDe(data);
  return `${doisDigitos(dia)}/${doisDigitos(mes)}`;
}

/** "2026-08" -> "Agosto de 2026" */
export function formatarCompetencia(competencia) {
  const [ano, mes] = competencia.split('-').map(Number);
  return `${capitalizar(MESES[mes - 1])} de ${ano}`;
}

/** "2026-08-25" -> "terça-feira" */
export function nomeDoDiaDaSemana(data) {
  return DIAS_DA_SEMANA[diaDaSemana(data)];
}

function capitalizar(texto) {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

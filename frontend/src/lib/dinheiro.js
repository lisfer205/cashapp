/**
 * ===============================================================
 * Dinheiro
 *
 * REGRA QUE VALE PARA O APP INTEIRO:
 * todo valor monetario e um numero INTEIRO, em CENTAVOS.
 *
 * R$ 1.234,56  ->  123456
 *
 * Por que nao usar 1234.56 direto? Porque numero decimal em
 * computador nao e exato. Em qualquer navegador:
 *
 *     0.1 + 0.2                  ->  0.30000000000000004
 *     19.99 * 3                  ->  59.97000000000001
 *     (0.1 + 0.2) === 0.3        ->  false
 *
 * Com centavos inteiros isso simplesmente nao acontece, e a
 * unica hora em que existe arredondamento e quando a gente
 * manda arredondar — de propria vontade, num lugar so.
 *
 * Um numero inteiro em JavaScript vai com seguranca ate
 * 9.007.199.254.740.991 centavos, ou seja 90 trilhoes de reais.
 * Nao vamos ter esse problema.
 * ===============================================================
 */

/** Quantos centavos tem um real. */
const CENTAVOS_POR_UNIDADE = 100;

/**
 * Converte um valor em reais para centavos.
 *
 * @param {number} valor  ex.: 1234.56
 * @returns {number} ex.: 123456
 */
export function paraCentavos(valor) {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) {
    throw new TypeError('paraCentavos espera um numero finito.');
  }
  return Math.round(valor * CENTAVOS_POR_UNIDADE);
}

/**
 * Converte centavos de volta para reais.
 * Use so na hora de exibir ou exportar — nunca para calcular.
 */
export function paraUnidades(centavos) {
  return centavos / CENTAVOS_POR_UNIDADE;
}

/**
 * Interpreta um valor digitado por uma pessoa.
 *
 * Aceita as formas que aparecem de verdade num teclado:
 *
 *     "1.234,56"   ->  123456   (formato brasileiro)
 *     "1234,56"    ->  123456
 *     "1234.56"    ->  123456   (alguem que usou o ponto)
 *     "1234"       ->  123400
 *     "R$ 45,90"   ->    4590
 *     "-30"        ->   -3000
 *
 * @param {string|number} entrada
 * @returns {number|null} centavos, ou null se nao der para entender
 */
export function analisarValor(entrada) {
  if (typeof entrada === 'number') {
    return Number.isFinite(entrada) ? paraCentavos(entrada) : null;
  }
  if (typeof entrada !== 'string') return null;

  // Fora tudo que nao for digito, virgula, ponto ou sinal.
  const limpo = entrada.trim().replace(/[^\d,.-]/g, '');
  if (limpo === '' || limpo === '-') return null;

  const negativo = limpo.startsWith('-');
  const semSinal = limpo.replace(/-/g, '');

  const ultimaVirgula = semSinal.lastIndexOf(',');
  const ultimoPonto = semSinal.lastIndexOf('.');
  const temVirgula = ultimaVirgula !== -1;
  const temPonto = ultimoPonto !== -1;

  let inteiros;
  let decimais;

  if (!temVirgula && !temPonto) {
    // Sem separador nenhum: e tudo parte inteira.
    inteiros = semSinal;
    decimais = '';
  } else {
    // O separador decimal e o que aparece por ultimo. "1.234,56"
    // usa ponto como milhar e virgula como decimal; "1,234.56"
    // faz o contrario. Olhar a posicao resolve os dois casos.
    const posicao = Math.max(ultimaVirgula, ultimoPonto);
    const separador = semSinal[posicao];
    const parteInteira = semSinal.slice(0, posicao);
    const cauda = semSinal.slice(posicao + 1);

    /**
     * Em portugues a virgula e SEMPRE decimal — "10,999" e dez
     * reais e noventa e nove centavos, nunca dez mil.
     *
     * O ponto e que e ambiguo: "1.234" e mil duzentos e trinta e
     * quatro, mas "45.9" e quarenta e cinco e noventa. A regra
     * que separa os dois: ponto sozinho, com exatamente tres
     * digitos depois e algo diferente de zero antes, e milhar.
     */
    const ehSeparadorDeMilhar =
      separador === '.' &&
      !temVirgula &&
      cauda.length === 3 &&
      parteInteira !== '' &&
      parteInteira !== '0';

    if (ehSeparadorDeMilhar) {
      inteiros = semSinal.replace(/[.,]/g, '');
      decimais = '';
    } else {
      inteiros = parteInteira.replace(/[.,]/g, '');
      decimais = cauda;
    }
  }

  if (!/^\d*$/.test(inteiros) || !/^\d*$/.test(decimais)) return null;
  if (inteiros === '' && decimais === '') return null;

  const centavosDecimais = Number((decimais + '00').slice(0, 2));
  const centavos = Number(inteiros || '0') * CENTAVOS_POR_UNIDADE + centavosDecimais;

  if (!Number.isFinite(centavos)) return null;
  return negativo ? -centavos : centavos;
}

/**
 * Formata centavos para exibir.
 *
 * @param {number} centavos
 * @param {{moeda?: string, comSimbolo?: boolean, sinalSempre?: boolean}} [opcoes]
 */
export function formatar(centavos, opcoes = {}) {
  const { moeda = 'BRL', comSimbolo = true, sinalSempre = false } = opcoes;

  const formatador = new Intl.NumberFormat('pt-BR', {
    style: comSimbolo ? 'currency' : 'decimal',
    currency: moeda,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: sinalSempre ? 'exceptZero' : 'auto',
  });

  return formatador.format(paraUnidades(centavos));
}

/** Soma uma lista de valores em centavos. */
export function somar(valores) {
  let total = 0;
  for (const valor of valores) total += valor;
  return total;
}

/** Soma um campo de uma lista de objetos. */
export function somarPor(itens, obterValor) {
  let total = 0;
  for (const item of itens) total += obterValor(item) ?? 0;
  return total;
}

/**
 * Calcula uma porcentagem de um valor, arredondando ao centavo.
 *
 * @param {number} centavos
 * @param {number} percentual  ex.: 35 para 35%
 */
export function percentualDe(centavos, percentual) {
  return Math.round((centavos * percentual) / 100);
}

/**
 * Que porcentagem "parte" representa de "total".
 * Devolve 0 quando o total e zero, em vez de infinito ou NaN.
 */
export function percentualEntre(parte, total) {
  if (!total) return 0;
  return (parte / total) * 100;
}

/**
 * Divide um valor em N partes iguais, SEM perder nem inventar
 * centavo nenhum.
 *
 * R$ 100,00 em 3x nao da 3 x R$ 33,33 (isso somaria R$ 99,99).
 * O centavo que sobra vai para a primeira parcela, que e como as
 * lojas brasileiras fazem:
 *
 *     ratear(10000, 3)  ->  [3334, 3333, 3333]
 *
 * A soma do resultado e sempre exatamente igual ao valor original.
 *
 * @param {number} centavos
 * @param {number} partes
 * @returns {number[]}
 */
export function ratear(centavos, partes) {
  if (!Number.isInteger(partes) || partes < 1) {
    throw new RangeError('O numero de partes precisa ser um inteiro maior que zero.');
  }

  const base = Math.trunc(centavos / partes);
  const sobra = centavos - base * partes;

  // "sobra" tem o mesmo sinal do valor, entao o rateio funciona
  // igual para despesa (negativa) e receita (positiva).
  const passo = sobra === 0 ? 0 : Math.sign(sobra);
  const quantasRecebemAMais = Math.abs(sobra);

  return Array.from({ length: partes }, (_, indice) =>
    indice < quantasRecebemAMais ? base + passo : base,
  );
}

/**
 * Divide um valor entre pesos diferentes, sem perder centavo.
 *
 * Usado no rateio por perfil: se um ganha 60% e outro 40%, os
 * centavos que sobram da divisao vao para quem tem o maior peso.
 *
 * @param {number} centavos
 * @param {number[]} pesos  ex.: [60, 40]
 * @returns {number[]}
 */
export function ratearPorPesos(centavos, pesos) {
  const somaDosPesos = pesos.reduce((acumulado, peso) => acumulado + peso, 0);
  if (somaDosPesos <= 0) return pesos.map(() => 0);

  const brutos = pesos.map((peso) => (centavos * peso) / somaDosPesos);
  const arredondados = brutos.map((valor) => Math.trunc(valor));

  let sobra = centavos - arredondados.reduce((a, b) => a + b, 0);

  // Distribui a sobra comecando por quem perdeu mais no
  // arredondamento — o metodo do maior resto.
  const ordemPorResto = brutos
    .map((valor, indice) => ({ indice, resto: valor - Math.trunc(valor) }))
    .sort((a, b) => b.resto - a.resto);

  const passo = Math.sign(sobra) || 1;
  let posicao = 0;

  while (sobra !== 0 && ordemPorResto.length > 0) {
    arredondados[ordemPorResto[posicao % ordemPorResto.length].indice] += passo;
    sobra -= passo;
    posicao += 1;
  }

  return arredondados;
}

import { describe, expect, it } from 'vitest';

import {
  analisarValor,
  formatar,
  paraCentavos,
  paraUnidades,
  percentualDe,
  percentualEntre,
  ratear,
  ratearPorPesos,
  somar,
  somarPor,
} from './dinheiro.js';

describe('conversao', () => {
  it('converte reais para centavos', () => {
    expect(paraCentavos(1234.56)).toBe(123456);
    expect(paraCentavos(0)).toBe(0);
    expect(paraCentavos(-30)).toBe(-3000);
  });

  it('arredonda a sujeira do ponto flutuante em vez de propaga-la', () => {
    // 19.99 * 3 da 59.97000000000001 em JavaScript.
    expect(paraCentavos(19.99 * 3)).toBe(5997);
    expect(paraCentavos(0.1 + 0.2)).toBe(30);
  });

  it('volta de centavos para reais', () => {
    expect(paraUnidades(123456)).toBe(1234.56);
  });

  it('recusa entrada que nao e numero finito', () => {
    expect(() => paraCentavos(NaN)).toThrow(TypeError);
    expect(() => paraCentavos(Infinity)).toThrow(TypeError);
    expect(() => paraCentavos('10')).toThrow(TypeError);
  });
});

describe('analisarValor (o que a pessoa digita)', () => {
  it('entende o formato brasileiro', () => {
    expect(analisarValor('1.234,56')).toBe(123456);
    expect(analisarValor('1234,56')).toBe(123456);
    expect(analisarValor('0,99')).toBe(99);
  });

  it('entende quem digita com ponto decimal', () => {
    expect(analisarValor('1234.56')).toBe(123456);
    expect(analisarValor('45.9')).toBe(4590);
  });

  it('trata numero sem decimal como valor cheio', () => {
    expect(analisarValor('1234')).toBe(123400);
    expect(analisarValor('50')).toBe(5000);
  });

  it('distingue separador de milhar de separador decimal', () => {
    // "1.234" e mil duzentos e trinta e quatro, nao um e trinta.
    expect(analisarValor('1.234')).toBe(123400);
    expect(analisarValor('1.234.567')).toBe(123456700);
    // Mas "1,23" e um real e vinte e tres centavos.
    expect(analisarValor('1,23')).toBe(123);
  });

  it('trata virgula sempre como decimal, mesmo com tres digitos', () => {
    // Em portugues a virgula nunca separa milhar. "10,999" e dez
    // reais e noventa e nove centavos, nao dez mil.
    expect(analisarValor('10,999')).toBe(1099);
    // Ja com ponto, "10.999" e dez mil novecentos e noventa e nove.
    expect(analisarValor('10.999')).toBe(1099900);
  });

  it('nao confunde zero seguido de ponto com milhar', () => {
    // "0.123" nunca seria grupo de milhar — ninguem escreve assim.
    expect(analisarValor('0.123')).toBe(12);
  });

  it('ignora simbolo de moeda e espacos', () => {
    expect(analisarValor('R$ 45,90')).toBe(4590);
    expect(analisarValor('  12,00  ')).toBe(1200);
  });

  it('aceita valor negativo', () => {
    expect(analisarValor('-30')).toBe(-3000);
    expect(analisarValor('-1.234,56')).toBe(-123456);
  });

  it('corta centavos alem do segundo digito', () => {
    expect(analisarValor('45,9999')).toBe(4599);
  });

  it('aceita numero direto', () => {
    expect(analisarValor(45.9)).toBe(4590);
  });

  it('devolve null quando nao da para entender', () => {
    expect(analisarValor('')).toBeNull();
    expect(analisarValor('abc')).toBeNull();
    expect(analisarValor('-')).toBeNull();
    expect(analisarValor(null)).toBeNull();
    expect(analisarValor(undefined)).toBeNull();
  });
});

describe('somas e porcentagens', () => {
  it('soma listas', () => {
    expect(somar([100, 250, 3])).toBe(353);
    expect(somar([])).toBe(0);
  });

  it('soma um campo de objetos', () => {
    const itens = [{ valor: 100 }, { valor: 250 }, {}];
    expect(somarPor(itens, (i) => i.valor)).toBe(350);
  });

  it('calcula porcentagem de um valor', () => {
    expect(percentualDe(500000, 35)).toBe(175000);
    expect(percentualDe(10000, 0)).toBe(0);
  });

  it('calcula quanto uma parte representa do total', () => {
    expect(percentualEntre(2500, 10000)).toBe(25);
  });

  it('nao explode quando o total e zero', () => {
    // Acontece de verdade: mes sem nenhuma receita registrada.
    expect(percentualEntre(100, 0)).toBe(0);
  });
});

describe('ratear (parcelamento)', () => {
  it('divide sem perder nem inventar centavo', () => {
    expect(ratear(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(somar(ratear(10000, 3))).toBe(10000);
  });

  it('divide exato quando da certinho', () => {
    expect(ratear(9000, 3)).toEqual([3000, 3000, 3000]);
  });

  it('funciona com uma parcela so', () => {
    expect(ratear(4599, 1)).toEqual([4599]);
  });

  it('mantem a soma exata em muitas divisoes diferentes', () => {
    // O teste que realmente importa: nenhuma combinacao pode
    // fazer o total sumir ou aparecer do nada.
    for (let valor = 1; valor <= 500; valor += 7) {
      for (let partes = 1; partes <= 12; partes += 1) {
        expect(somar(ratear(valor, partes))).toBe(valor);
      }
    }
  });

  it('funciona com valor negativo', () => {
    expect(somar(ratear(-10000, 3))).toBe(-10000);
  });

  it('recusa numero de partes invalido', () => {
    expect(() => ratear(1000, 0)).toThrow(RangeError);
    expect(() => ratear(1000, 2.5)).toThrow(RangeError);
  });
});

describe('ratearPorPesos (divisao por perfil)', () => {
  it('divide conforme os pesos', () => {
    expect(ratearPorPesos(10000, [50, 50])).toEqual([5000, 5000]);
    expect(ratearPorPesos(10000, [60, 40])).toEqual([6000, 4000]);
  });

  it('nao perde centavo em divisao que nao fecha', () => {
    const partes = ratearPorPesos(10000, [1, 1, 1]);
    expect(somar(partes)).toBe(10000);
  });

  it('da o centavo que sobra a quem perdeu mais no arredondamento', () => {
    // 100,00 dividido em 70/30 fecha exato; ja 33/33/34 nao.
    const partes = ratearPorPesos(100, [33, 33, 34]);
    expect(somar(partes)).toBe(100);
  });

  it('devolve zeros quando nao ha peso nenhum', () => {
    // Acontece quando nenhum perfil tem alocacao configurada.
    expect(ratearPorPesos(10000, [0, 0])).toEqual([0, 0]);
    expect(ratearPorPesos(10000, [])).toEqual([]);
  });

  it('mantem a soma exata em varias combinacoes', () => {
    const combinacoes = [
      [1, 2, 3],
      [70, 30],
      [33, 33, 33],
      [1, 1, 1, 1, 1, 1, 1],
      [99, 1],
    ];

    for (const pesos of combinacoes) {
      for (let valor = 1; valor <= 300; valor += 11) {
        expect(somar(ratearPorPesos(valor, pesos))).toBe(valor);
      }
    }
  });
});

describe('formatar', () => {
  it('formata no padrao brasileiro', () => {
    // O Intl usa espaco nao separavel depois do "R$", entao
    // normalizamos antes de comparar.
    const normalizar = (texto) => texto.replace(/ /g, ' ');

    expect(normalizar(formatar(123456))).toBe('R$ 1.234,56');
    expect(normalizar(formatar(0))).toBe('R$ 0,00');
    expect(normalizar(formatar(-4590))).toBe('-R$ 45,90');
  });

  it('formata sem simbolo quando pedido', () => {
    expect(formatar(123456, { comSimbolo: false })).toBe('1.234,56');
  });

  it('mostra o sinal de mais quando pedido', () => {
    expect(formatar(1000, { comSimbolo: false, sinalSempre: true })).toBe('+10,00');
    expect(formatar(0, { comSimbolo: false, sinalSempre: true })).toBe('0,00');
  });
});

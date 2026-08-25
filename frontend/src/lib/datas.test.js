import { describe, expect, it } from 'vitest';

import {
  adicionarDias,
  adicionarMeses,
  anosEntre,
  competenciaDe,
  comparar,
  diaDaSemana,
  diferencaEmDias,
  diferencaEmMeses,
  ehData,
  estaEntre,
  fimDoMes,
  formatarCompetencia,
  formatarData,
  hoje,
  inicioDaSemana,
  inicioDoMes,
  montar,
  nomeDoDiaDaSemana,
  periodo,
  periodoAnterior,
  ultimoDiaDoMes,
} from './datas.js';

describe('validacao', () => {
  it('aceita datas reais', () => {
    expect(ehData('2026-08-25')).toBe(true);
    expect(ehData('2024-02-29')).toBe(true); // 2024 e bissexto
  });

  it('recusa datas que nao existem', () => {
    expect(ehData('2026-02-29')).toBe(false); // 2026 nao e bissexto
    expect(ehData('2026-02-30')).toBe(false);
    expect(ehData('2026-13-01')).toBe(false);
    expect(ehData('2026-00-10')).toBe(false);
    expect(ehData('2026-08-32')).toBe(false);
  });

  it('recusa formatos errados', () => {
    expect(ehData('25/08/2026')).toBe(false);
    expect(ehData('2026-8-25')).toBe(false);
    expect(ehData('')).toBe(false);
    expect(ehData(null)).toBe(false);
  });
});

describe('o problema do fuso horario', () => {
  it('nao desloca o dia como new Date() faria', () => {
    // Esta e a razao de existir deste arquivo. Com objeto Date,
    // "2026-08-25" vira 24/08 as 21h no horario de Brasilia.
    const comoDateIngenuo = new Date('2026-08-25').getDate();
    const comNossoModulo = Number(formatarData('2026-08-25').slice(0, 2));

    expect(comNossoModulo).toBe(25);
    // Deixamos registrado o comportamento que estamos evitando:
    // em fuso negativo o Date ingenuo devolve 24.
    expect([24, 25]).toContain(comoDateIngenuo);
  });

  it('o ultimo dia do mes continua no mes certo', () => {
    // O caso que mais dói: um gasto do dia 31 caindo no resumo
    // do mes seguinte (ou anterior).
    expect(competenciaDe('2026-08-31')).toBe('2026-08');
    expect(competenciaDe('2026-01-01')).toBe('2026-01');
  });

  it('hoje() usa o calendario local, sem converter fuso', () => {
    // 25 de agosto de 2026, uma hora da manha.
    const relogio = new Date(2026, 7, 25, 1, 0, 0);
    expect(hoje(relogio)).toBe('2026-08-25');

    // E as 23h do mesmo dia continua sendo o mesmo dia.
    expect(hoje(new Date(2026, 7, 25, 23, 59, 59))).toBe('2026-08-25');
  });
});

describe('montagem e ajuste de dia', () => {
  it('conta os dias de cada mes', () => {
    expect(ultimoDiaDoMes(2026, 1)).toBe(31);
    expect(ultimoDiaDoMes(2026, 2)).toBe(28);
    expect(ultimoDiaDoMes(2024, 2)).toBe(29);
    expect(ultimoDiaDoMes(2026, 4)).toBe(30);
  });

  it('encaixa o dia dentro do mes', () => {
    // Um cartao que fecha dia 31 precisa fechar dia 28 em
    // fevereiro, senao a fatura simplesmente nao existe.
    expect(montar(2026, 2, 31)).toBe('2026-02-28');
    expect(montar(2024, 2, 31)).toBe('2024-02-29');
    expect(montar(2026, 4, 31)).toBe('2026-04-30');
    expect(montar(2026, 8, 25)).toBe('2026-08-25');
  });

  it('preenche com zero a esquerda', () => {
    expect(montar(2026, 1, 5)).toBe('2026-01-05');
  });
});

describe('comparacao', () => {
  it('ordena como calendario', () => {
    expect(comparar('2026-08-09', '2026-08-10')).toBeLessThan(0);
    expect(comparar('2026-09-01', '2026-08-31')).toBeGreaterThan(0);
    expect(comparar('2026-08-25', '2026-08-25')).toBe(0);
  });

  it('serve para ordenar uma lista direto', () => {
    const datas = ['2026-12-01', '2026-01-15', '2026-08-09', '2026-08-10'];
    expect([...datas].sort(comparar)).toEqual([
      '2026-01-15',
      '2026-08-09',
      '2026-08-10',
      '2026-12-01',
    ]);
  });

  it('testa intervalo incluindo as pontas', () => {
    expect(estaEntre('2026-08-01', '2026-08-01', '2026-08-31')).toBe(true);
    expect(estaEntre('2026-08-31', '2026-08-01', '2026-08-31')).toBe(true);
    expect(estaEntre('2026-09-01', '2026-08-01', '2026-08-31')).toBe(false);
  });

  it('conta dias entre datas', () => {
    expect(diferencaEmDias('2026-08-01', '2026-08-31')).toBe(30);
    expect(diferencaEmDias('2026-08-31', '2026-08-01')).toBe(-30);
    expect(diferencaEmDias('2026-12-31', '2027-01-01')).toBe(1);
  });

  it('conta meses entre datas', () => {
    expect(diferencaEmMeses('2026-01-15', '2026-08-01')).toBe(7);
    expect(diferencaEmMeses('2026-12-01', '2027-02-01')).toBe(2);
  });
});

describe('anos entre datas (projeção de patrimônio)', () => {
  it('o aniversário da data dá exatamente um ano', () => {
    // Se isso não for exato, um carro comprado em 25/08/2025 não
    // teria perdido 10% em 25/08/2026, e sim 9,993%.
    expect(anosEntre('2025-08-25', '2026-08-25')).toBe(1);
    expect(anosEntre('2025-08-25', '2027-08-25')).toBe(2);
  });

  it('vale mesmo atravessando ano bissexto', () => {
    expect(anosEntre('2023-08-25', '2024-08-25')).toBe(1);
    expect(anosEntre('2024-02-29', '2025-02-28')).toBe(1);
  });

  it('meio ano dá 0,5', () => {
    expect(anosEntre('2026-01-15', '2026-07-15')).toBe(0.5);
  });

  it('conta fração dentro do mês', () => {
    const meio = anosEntre('2026-01-01', '2026-01-16');
    expect(meio).toBeGreaterThan(0);
    expect(meio).toBeLessThan(1 / 12);
  });

  it('a mesma data dá zero', () => {
    expect(anosEntre('2026-08-25', '2026-08-25')).toBe(0);
  });

  it('data invertida dá valor negativo', () => {
    expect(anosEntre('2026-08-25', '2025-08-25')).toBe(-1);
  });

  it('não conta o mês antes de chegar o dia', () => {
    // De 31/01 a 28/02 é um mês completo (fevereiro acabou);
    // de 15/01 a 14/02 ainda não é.
    expect(anosEntre('2026-01-31', '2026-02-28')).toBeCloseTo(1 / 12, 10);
    expect(anosEntre('2026-01-15', '2026-02-14')).toBeLessThan(1 / 12);
  });
});

describe('aritmetica', () => {
  it('soma dias atravessando o mes e o ano', () => {
    expect(adicionarDias('2026-08-30', 3)).toBe('2026-09-02');
    expect(adicionarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(adicionarDias('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('soma meses encaixando o dia', () => {
    expect(adicionarMeses('2026-01-31', 1)).toBe('2026-02-28');
    expect(adicionarMeses('2026-08-25', 1)).toBe('2026-09-25');
    expect(adicionarMeses('2026-12-15', 1)).toBe('2027-01-15');
    expect(adicionarMeses('2026-01-15', -1)).toBe('2025-12-15');
  });

  it('soma varios meses de uma vez', () => {
    // Compra parcelada em 12x: a ultima parcela cai no ano seguinte.
    expect(adicionarMeses('2026-08-25', 11)).toBe('2027-07-25');
  });
});

describe('recortes de calendario', () => {
  it('acha o inicio e o fim do mes', () => {
    expect(inicioDoMes('2026-08-25')).toBe('2026-08-01');
    expect(fimDoMes('2026-08-25')).toBe('2026-08-31');
    expect(fimDoMes('2026-02-10')).toBe('2026-02-28');
  });

  it('sabe o dia da semana', () => {
    // 25/08/2026 e uma terca-feira.
    expect(diaDaSemana('2026-08-25')).toBe(2);
    expect(nomeDoDiaDaSemana('2026-08-25')).toBe('terça-feira');
  });

  it('acha o inicio da semana comecando no domingo', () => {
    // Terca 25/08 pertence a semana que comecou no domingo 23/08.
    expect(inicioDaSemana('2026-08-25')).toBe('2026-08-23');
  });

  it('acha o inicio da semana comecando na segunda', () => {
    expect(inicioDaSemana('2026-08-25', 1)).toBe('2026-08-24');
  });
});

describe('periodos', () => {
  it('monta o dia', () => {
    const p = periodo('dia', '2026-08-25');
    expect(p).toMatchObject({ inicio: '2026-08-25', fim: '2026-08-25' });
    expect(p.rotulo).toBe('25/08/2026');
  });

  it('monta a semana', () => {
    const p = periodo('semana', '2026-08-25');
    expect(p).toMatchObject({ inicio: '2026-08-23', fim: '2026-08-29' });
  });

  it('monta o mes', () => {
    const p = periodo('mes', '2026-08-25');
    expect(p).toMatchObject({ inicio: '2026-08-01', fim: '2026-08-31' });
    expect(p.rotulo).toBe('Agosto de 2026');
  });

  it('monta o trimestre', () => {
    expect(periodo('trimestre', '2026-08-25')).toMatchObject({
      inicio: '2026-07-01',
      fim: '2026-09-30',
      rotulo: '3º trimestre de 2026',
    });
    expect(periodo('trimestre', '2026-01-10')).toMatchObject({
      inicio: '2026-01-01',
      fim: '2026-03-31',
    });
  });

  it('monta o semestre', () => {
    expect(periodo('semestre', '2026-08-25')).toMatchObject({
      inicio: '2026-07-01',
      fim: '2026-12-31',
      rotulo: '2º semestre de 2026',
    });
    expect(periodo('semestre', '2026-06-30')).toMatchObject({
      inicio: '2026-01-01',
      fim: '2026-06-30',
    });
  });

  it('monta o ano', () => {
    expect(periodo('ano', '2026-08-25')).toMatchObject({
      inicio: '2026-01-01',
      fim: '2026-12-31',
      rotulo: '2026',
    });
  });

  it('monta o periodo personalizado', () => {
    const p = periodo('personalizado', '2026-08-25', {
      inicio: '2026-08-10',
      fim: '2026-08-20',
    });
    expect(p).toMatchObject({ inicio: '2026-08-10', fim: '2026-08-20' });
    expect(p.rotulo).toBe('10/08/2026 a 20/08/2026');
  });

  it('recusa tipo desconhecido', () => {
    expect(() => periodo('quinzena', '2026-08-25')).toThrow(RangeError);
  });
});

describe('periodo anterior (comparativo dos resumos)', () => {
  it('volta um mes', () => {
    const agosto = periodo('mes', '2026-08-25');
    expect(periodoAnterior(agosto)).toMatchObject({
      inicio: '2026-07-01',
      fim: '2026-07-31',
    });
  });

  it('volta um mes atravessando o ano', () => {
    const janeiro = periodo('mes', '2026-01-15');
    expect(periodoAnterior(janeiro)).toMatchObject({
      inicio: '2025-12-01',
      fim: '2025-12-31',
    });
  });

  it('volta de marco para fevereiro sem inventar dia 30', () => {
    const marco = periodo('mes', '2026-03-31');
    expect(periodoAnterior(marco)).toMatchObject({
      inicio: '2026-02-01',
      fim: '2026-02-28',
    });
  });

  it('volta uma semana', () => {
    const semana = periodo('semana', '2026-08-25');
    expect(periodoAnterior(semana)).toMatchObject({
      inicio: '2026-08-16',
      fim: '2026-08-22',
    });
  });

  it('volta um trimestre', () => {
    const terceiro = periodo('trimestre', '2026-08-25');
    expect(periodoAnterior(terceiro)).toMatchObject({
      inicio: '2026-04-01',
      fim: '2026-06-30',
    });
  });

  it('volta um ano', () => {
    expect(periodoAnterior(periodo('ano', '2026-05-01'))).toMatchObject({
      inicio: '2025-01-01',
      fim: '2025-12-31',
    });
  });

  it('mantem a duracao no periodo personalizado', () => {
    const atual = periodo('personalizado', '2026-08-10', {
      inicio: '2026-08-10',
      fim: '2026-08-20',
    });
    const anterior = periodoAnterior(atual);

    expect(anterior).toMatchObject({ inicio: '2026-07-30', fim: '2026-08-09' });
    // Os dois periodos precisam ter o mesmo tamanho, senao o
    // comparativo em porcentagem seria mentiroso.
    expect(diferencaEmDias(anterior.inicio, anterior.fim)).toBe(
      diferencaEmDias(atual.inicio, atual.fim),
    );
  });
});

describe('formatacao', () => {
  it('formata data', () => {
    expect(formatarData('2026-08-05')).toBe('05/08/2026');
  });

  it('formata competencia', () => {
    expect(formatarCompetencia('2026-08')).toBe('Agosto de 2026');
    expect(formatarCompetencia('2026-03')).toBe('Março de 2026');
  });
});

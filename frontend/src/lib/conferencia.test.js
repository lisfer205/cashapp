import { describe, expect, it } from 'vitest';

import {
  categoriaDoAjuste,
  conferenciaPendente,
  mesAnterior,
  montarAjuste,
  ultimaConferencia,
} from './conferencia.js';

describe('conferência do mês', () => {
  const banco = { id: 'b1', data_aquisicao: '2026-10-15' };

  it('o mês a conferir é o que acabou de fechar', () => {
    expect(mesAnterior('2026-12-01')).toBe('2026-11');
    expect(mesAnterior('2027-01-01')).toBe('2026-12');
  });

  it('do dia 1 em diante, fica pendente até alguém conferir', () => {
    expect(conferenciaPendente({ hoje: '2026-12-01', conferencias: [], contas: [banco] })).toBe(
      '2026-11',
    );
    expect(conferenciaPendente({ hoje: '2026-12-09', conferencias: [], contas: [banco] })).toBe(
      '2026-11',
    );
    expect(
      conferenciaPendente({
        hoje: '2026-12-09',
        conferencias: [{ competencia: '2026-11' }],
        contas: [banco],
      }),
    ).toBeNull();
  });

  it('quem cadastrou os bancos este mês não é cobrado pelo mês passado', () => {
    const novo = { id: 'b2', data_aquisicao: '2026-12-03' };
    expect(conferenciaPendente({ hoje: '2026-12-10', conferencias: [], contas: [novo] })).toBeNull();
    expect(conferenciaPendente({ hoje: '2026-12-10', conferencias: [], contas: [] })).toBeNull();
  });

  it('a última conferência é a registrada por último', () => {
    const ultima = ultimaConferencia([
      { id: 'a', registrado_em: '2026-11-01T10:00:00Z' },
      { id: 'b', registrado_em: '2026-12-01T10:00:00Z' },
    ]);
    expect(ultima.id).toBe('b');
    expect(ultimaConferencia([])).toBeNull();
  });
});

describe('ajuste', () => {
  const receitas = [
    { id: 'r1', nome: 'Salário' },
    { id: 'r2', nome: 'Rendimento de investimentos' },
  ];

  it('dinheiro a mais vem marcado como rendimento; a menos, em branco se nada parecer tarifa', () => {
    expect(categoriaDoAjuste(receitas, 'receita')).toBe('r2');
    expect(categoriaDoAjuste([{ id: 'd1', nome: 'Mercado' }], 'despesa')).toBe('');
    expect(categoriaDoAjuste([{ id: 'd2', nome: 'Tarifas bancárias' }], 'despesa')).toBe('d2');
  });

  it('a diferença vira receita ou despesa no valor exato, no banco certo', () => {
    const juros = montarAjuste({
      contaId: 'b1',
      diferenca: 1234,
      categoriaId: 'r2',
      data: '2026-12-01',
      perfilId: 'p1',
      competencia: '2026-11',
    });
    expect(juros).toMatchObject({
      tipo: 'receita',
      valor: 1234,
      conta_id: 'b1',
      ajuste: true,
      forma_pagamento_id: null,
      descricao: 'Ajuste da conferência de novembro de 2026',
    });

    const tarifa = montarAjuste({
      contaId: 'b1',
      diferenca: -990,
      categoriaId: 'd2',
      data: '2026-12-01',
      perfilId: 'p1',
      competencia: null,
    });
    expect(tarifa).toMatchObject({ tipo: 'despesa', valor: 990, descricao: 'Ajuste de saldo' });
  });
});

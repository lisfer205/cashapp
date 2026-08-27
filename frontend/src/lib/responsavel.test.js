import { describe, expect, it } from 'vitest';

import {
  diferencaDaDivisao,
  montarDivisao,
} from '../components/CampoResponsavel.jsx';
import {
  ehDividido,
  filtrar,
  parteDoPerfil,
  perfisDoLancamento,
  totalDeDespesasDoPerfil,
} from './lancamentos.js';

/** Uma despesa mínima, sem divisão. */
function despesa(extras = {}) {
  return {
    id: 'l1',
    tipo: 'despesa',
    valor: 20000,
    data: '2026-08-05',
    perfil_id: 'p1',
    divisao: null,
    arquivado: false,
    ...extras,
  };
}

/** O jantar do briefing: R$ 200,00 rachados no meio. */
const jantar = despesa({
  divisao: [
    { perfil_id: 'p1', valor: 10000 },
    { perfil_id: 'p2', valor: 10000 },
  ],
});

describe('a parte de cada pessoa', () => {
  it('sem divisão, o dono leva tudo', () => {
    const so_minha = despesa();

    expect(parteDoPerfil(so_minha, 'p1')).toBe(20000);
    expect(parteDoPerfil(so_minha, 'p2')).toBe(0);
  });

  it('com divisão, cada um leva a própria parte', () => {
    expect(parteDoPerfil(jantar, 'p1')).toBe(10000);
    expect(parteDoPerfil(jantar, 'p2')).toBe(10000);
  });

  it('quem não participa leva zero, mesmo sendo o dono do cartão', () => {
    // Pagar não é o mesmo que consumir: dá para bancar o jantar
    // de outra pessoa sem que nada pese no próprio limite.
    const paguei_pra_ela = despesa({
      perfil_id: 'p1',
      divisao: [
        { perfil_id: 'p2', valor: 12000 },
        { perfil_id: 'p3', valor: 8000 },
      ],
    });

    expect(parteDoPerfil(paguei_pra_ela, 'p1')).toBe(0);
  });

  it('a soma das partes nunca vaza nem some', () => {
    const soma = ['p1', 'p2'].reduce((total, id) => total + parteDoPerfil(jantar, id), 0);
    expect(soma).toBe(jantar.valor);
  });

  it('divisão vazia é tratada como ausente', () => {
    expect(parteDoPerfil(despesa({ divisao: [] }), 'p1')).toBe(20000);
  });
});

describe('quem participa', () => {
  it('sem divisão, é só o dono', () => {
    expect(perfisDoLancamento(despesa())).toEqual(['p1']);
  });

  it('com divisão, são os da lista', () => {
    expect(perfisDoLancamento(jantar)).toEqual(['p1', 'p2']);
  });

  it('só conta como dividido a partir de duas pessoas', () => {
    expect(ehDividido(despesa())).toBe(false);
    expect(ehDividido(despesa({ divisao: [{ perfil_id: 'p1', valor: 20000 }] }))).toBe(false);
    expect(ehDividido(jantar)).toBe(true);
  });
});

describe('somar o que pesa no limite de alguém', () => {
  const lista = [
    jantar,
    despesa({ id: 'l2', valor: 5000, perfil_id: 'p2' }),
    despesa({ id: 'l3', valor: 9900, perfil_id: 'p1', arquivado: true }),
    despesa({ id: 'l4', valor: 7000, tipo: 'receita', perfil_id: 'p1' }),
  ];

  it('soma só a parte da pessoa', () => {
    expect(totalDeDespesasDoPerfil(lista, 'p1')).toBe(10000);
    expect(totalDeDespesasDoPerfil(lista, 'p2')).toBe(15000);
  });

  it('ignora arquivados e receitas', () => {
    // Se contasse os dois, p1 daria 26.900 em vez de 10.000.
    expect(totalDeDespesasDoPerfil(lista, 'p1')).not.toBe(26900);
  });
});

describe('filtrar por pessoa olha quem participa', () => {
  it('a despesa dividida aparece na lista dos dois', () => {
    // Senão o limite apareceria consumido por uma despesa que a
    // pessoa não consegue encontrar em lugar nenhum.
    expect(filtrar([jantar], { perfilId: 'p1' })).toHaveLength(1);
    expect(filtrar([jantar], { perfilId: 'p2' })).toHaveLength(1);
    expect(filtrar([jantar], { perfilId: 'p3' })).toHaveLength(0);
  });

  it('dá para pedir só as divididas', () => {
    const lista = [jantar, despesa({ id: 'l2' })];

    expect(filtrar(lista, { dividido: true })).toHaveLength(1);
    expect(filtrar(lista, { dividido: false })).toHaveLength(1);
  });
});

describe('montar a divisão que vai para o servidor', () => {
  it('uma pessoa só não gera divisão nenhuma', () => {
    expect(
      montarDivisao({ participantes: ['p1'], valor: 20000, manual: false, valoresManuais: {} }),
    ).toBeNull();
  });

  it('divide igualmente sem perder centavo', () => {
    const divisao = montarDivisao({
      participantes: ['p1', 'p2', 'p3'],
      valor: 10000,
      manual: false,
      valoresManuais: {},
    });

    // R$ 100,00 em 3 não dá 3 x R$ 33,33: o centavo tem que ir
    // para alguém, ou some.
    expect(divisao.map((p) => p.valor)).toEqual([3334, 3333, 3333]);
    expect(diferencaDaDivisao(divisao, 10000)).toBe(0);
  });

  it('no modo manual usa os valores digitados', () => {
    const divisao = montarDivisao({
      participantes: ['p1', 'p2'],
      valor: 20000,
      manual: true,
      valoresManuais: { p1: 13000, p2: 7000 },
    });

    expect(divisao).toEqual([
      { perfil_id: 'p1', valor: 13000 },
      { perfil_id: 'p2', valor: 7000 },
    ]);
  });

  it('acusa quando os valores digitados não fecham', () => {
    const faltando = montarDivisao({
      participantes: ['p1', 'p2'],
      valor: 20000,
      manual: true,
      valoresManuais: { p1: 13000, p2: 5000 },
    });

    expect(diferencaDaDivisao(faltando, 20000)).toBe(2000);

    const passando = montarDivisao({
      participantes: ['p1', 'p2'],
      valor: 20000,
      manual: true,
      valoresManuais: { p1: 13000, p2: 9000 },
    });

    expect(diferencaDaDivisao(passando, 20000)).toBe(-2000);
  });

  it('quem foi marcado sem valor digitado conta como zero', () => {
    const divisao = montarDivisao({
      participantes: ['p1', 'p2'],
      valor: 20000,
      manual: true,
      valoresManuais: { p1: 20000 },
    });

    expect(divisao[1].valor).toBe(0);
  });
});

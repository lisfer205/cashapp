import { describe, expect, it } from 'vitest';

import {
  alertasDeEmprestimos,
  comPagamento,
  estaAtrasado,
  nomeDaContraparte,
  saldoDoEmprestimo,
  situacaoDoEmprestimo,
  totaisDeEmprestimos,
} from './emprestimos.js';

function emprestimo(extras = {}) {
  return {
    id: 'e1',
    direcao: 'emprestei',
    contraparte: { tipo: 'externo', nome: 'João' },
    valor_original: 100000, // R$ 1.000,00
    data: '2026-06-01',
    prazo_acordado: null,
    pagamentos: [],
    ...extras,
  };
}

describe('saldo', () => {
  it('começa devendo tudo', () => {
    const s = saldoDoEmprestimo(emprestimo());

    expect(s.pago).toBe(0);
    expect(s.saldo).toBe(100000);
    expect(s.situacao).toBe('pendente');
  });

  it('soma os pagamentos parciais', () => {
    const s = saldoDoEmprestimo(
      emprestimo({
        pagamentos: [
          { data: '2026-07-01', valor: 30000 },
          { data: '2026-08-01', valor: 20000 },
        ],
      }),
    );

    expect(s.pago).toBe(50000);
    expect(s.saldo).toBe(50000);
    expect(s.percentualPago).toBe(50);
    expect(s.situacao).toBe('parcial');
  });

  it('fica quitado ao pagar tudo', () => {
    const s = saldoDoEmprestimo(
      emprestimo({ pagamentos: [{ data: '2026-08-01', valor: 100000 }] }),
    );

    expect(s.saldo).toBe(0);
    expect(s.situacao).toBe('quitado');
  });

  it('pagamento a maior não vira saldo negativo', () => {
    const s = saldoDoEmprestimo(
      emprestimo({ pagamentos: [{ data: '2026-08-01', valor: 120000 }] }),
    );

    expect(s.saldo).toBe(0);
    expect(s.situacao).toBe('quitado');
    expect(s.pagouAMais).toBe(true);
    expect(s.percentualPago).toBe(100);
  });

  it('deriva a situação dos números, sem confiar num campo salvo', () => {
    expect(situacaoDoEmprestimo(100000, 0)).toBe('pendente');
    expect(situacaoDoEmprestimo(100000, 1)).toBe('parcial');
    expect(situacaoDoEmprestimo(100000, 100000)).toBe('quitado');
    expect(situacaoDoEmprestimo(0, 0)).toBe('quitado');
  });

  it('registra pagamento mantendo o histórico em ordem', () => {
    const atualizado = comPagamento(
      comPagamento(emprestimo(), { data: '2026-08-01', valor: 20000 }),
      { data: '2026-07-01', valor: 30000 },
    );

    expect(atualizado.pagamentos.map((p) => p.data)).toEqual(['2026-07-01', '2026-08-01']);
    expect(atualizado.status).toBe('parcial');
  });

  it('registrar pagamento não altera o objeto original', () => {
    const original = emprestimo();
    comPagamento(original, { data: '2026-08-01', valor: 20000 });
    expect(original.pagamentos).toHaveLength(0);
  });
});

describe('atraso', () => {
  it('marca atraso quando o prazo passou e ainda há saldo', () => {
    const atrasado = emprestimo({ prazo_acordado: '2026-07-01' });
    expect(estaAtrasado(atrasado, '2026-08-25')).toBe(true);
  });

  it('não marca atraso se já foi quitado', () => {
    const quitado = emprestimo({
      prazo_acordado: '2026-07-01',
      pagamentos: [{ data: '2026-06-15', valor: 100000 }],
    });

    expect(estaAtrasado(quitado, '2026-08-25')).toBe(false);
  });

  it('não marca atraso antes do prazo', () => {
    expect(estaAtrasado(emprestimo({ prazo_acordado: '2026-12-01' }), '2026-08-25')).toBe(false);
  });

  it('sem prazo combinado, nunca está atrasado', () => {
    expect(estaAtrasado(emprestimo(), '2030-01-01')).toBe(false);
  });
});

describe('contraparte', () => {
  const perfis = [{ id: 'p2', nome: 'Ana' }];

  it('mostra o nome de quem é do grupo', () => {
    const interno = emprestimo({ contraparte: { tipo: 'perfil', perfil_id: 'p2' } });
    expect(nomeDaContraparte(interno, perfis)).toBe('Ana');
  });

  it('mostra o nome digitado para gente de fora', () => {
    expect(nomeDaContraparte(emprestimo(), perfis)).toBe('João');
  });

  it('não quebra com perfil que não existe mais', () => {
    const orfao = emprestimo({ contraparte: { tipo: 'perfil', perfil_id: 'sumiu' } });
    expect(nomeDaContraparte(orfao, perfis)).toBe('Alguém do grupo');
  });
});

describe('totais das duas abas', () => {
  const lista = [
    emprestimo({ id: 'a', direcao: 'emprestei', valor_original: 100000 }),
    emprestimo({
      id: 'b',
      direcao: 'emprestei',
      valor_original: 50000,
      pagamentos: [{ data: '2026-07-01', valor: 20000 }],
    }),
    emprestimo({ id: 'c', direcao: 'peguei_emprestado', valor_original: 300000 }),
  ];

  it('separa "me devem" de "eu devo"', () => {
    const totais = totaisDeEmprestimos(lista, '2026-08-25');

    expect(totais.meDevem).toHaveLength(2);
    expect(totais.euDevo).toHaveLength(1);
  });

  it('soma apenas os saldos em aberto', () => {
    const totais = totaisDeEmprestimos(lista, '2026-08-25');

    expect(totais.aReceber).toBe(130000); // 100.000 + 30.000 restantes
    expect(totais.aPagar).toBe(300000);
  });

  it('calcula o efeito líquido no patrimônio', () => {
    expect(totaisDeEmprestimos(lista, '2026-08-25').liquido).toBe(-170000);
  });

  it('ignora empréstimos arquivados', () => {
    const comArquivado = [...lista, emprestimo({ id: 'd', valor_original: 999999, arquivado: true })];
    expect(totaisDeEmprestimos(comArquivado, '2026-08-25').aReceber).toBe(130000);
  });

  it('lista os atrasados', () => {
    const comAtrasado = [...lista, emprestimo({ id: 'e', prazo_acordado: '2026-01-01' })];
    const totais = totaisDeEmprestimos(comAtrasado, '2026-08-25');

    expect(totais.atrasados).toHaveLength(1);
    expect(totais.atrasados[0].emprestimo.id).toBe('e');
  });

  it('funciona com lista vazia', () => {
    expect(totaisDeEmprestimos([], '2026-08-25')).toMatchObject({ aReceber: 0, aPagar: 0 });
  });
});

describe('alertas', () => {
  it('avisa sobre atraso, com texto diferente para cada direção', () => {
    const avisos = alertasDeEmprestimos(
      [
        emprestimo({ id: 'a', direcao: 'emprestei', prazo_acordado: '2026-01-01' }),
        emprestimo({ id: 'b', direcao: 'peguei_emprestado', prazo_acordado: '2026-01-01' }),
      ],
      '2026-08-25',
    );

    expect(avisos).toHaveLength(2);
    expect(avisos[0].mensagem).toContain('receber');
    expect(avisos[1].mensagem).toContain('pagar');
  });

  it('fica quieto quando não há atraso', () => {
    expect(alertasDeEmprestimos([emprestimo()], '2026-08-25')).toHaveLength(0);
  });
});

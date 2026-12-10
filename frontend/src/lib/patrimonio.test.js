import { describe, expect, it } from 'vitest';

import {
  comMovimentos,
  comNovoValor,
  contasDoPatrimonio,
  movimentosPorConta,
  evolucao,
  familiaDoTipo,
  patrimonioLiquido,
  porBem,
  porPerfil,
  porTipo,
  rentabilidade,
  ultimaAvaliacaoAte,
  valorEhEstimado,
  valorEm,
} from './patrimonio.js';

describe('tipos', () => {
  it('separa financeiro de físico', () => {
    expect(familiaDoTipo('tesouro_direto')).toBe('financeiro');
    expect(familiaDoTipo('acoes')).toBe('financeiro');
    expect(familiaDoTipo('veiculo')).toBe('fisico');
    expect(familiaDoTipo('imovel')).toBe('fisico');
  });
});

describe('valor numa data', () => {
  const carro = {
    id: 'carro',
    tipo: 'veiculo',
    nome: 'Onix',
    data_aquisicao: '2025-08-25',
    valor_aquisicao: 8000000, // R$ 80.000,00
    valor_atual: 8000000,
    taxa_variacao_anual: -10, // deprecia 10% ao ano
    historico_valores: [],
  };

  it('usa o valor de aquisição na data da compra', () => {
    expect(valorEm(carro, '2025-08-25')).toBe(8000000);
  });

  it('deprecia um ano depois', () => {
    expect(valorEm(carro, '2026-08-25')).toBe(7200000); // -10%
  });

  it('deprecia sobre o que sobrou, não sobre o valor de fábrica', () => {
    // Dois anos a -10%: 80.000 -> 72.000 -> 64.800.
    // Se fosse linear daria 64.000, e estaria errado.
    expect(valorEm(carro, '2027-08-25')).toBe(6480000);
  });

  it('valoriza quando a taxa é positiva', () => {
    const apartamento = { ...carro, tipo: 'imovel', taxa_variacao_anual: 8 };
    expect(valorEm(apartamento, '2026-08-25')).toBe(8640000); // +8%
  });

  it('projeta proporcionalmente em meio ano', () => {
    const meioAno = valorEm(carro, '2026-02-25');
    expect(meioAno).toBeGreaterThan(7200000);
    expect(meioAno).toBeLessThan(8000000);
  });

  it('sem taxa, o valor não muda sozinho', () => {
    const semTaxa = { ...carro, taxa_variacao_anual: undefined };
    expect(valorEm(semTaxa, '2030-01-01')).toBe(8000000);
  });

  it('vale zero antes de ter sido adquirido', () => {
    // Senão o gráfico de evolução mostraria o carro existindo
    // antes da compra.
    expect(valorEm(carro, '2024-01-01')).toBe(0);
  });

  it('uma avaliação manual vira a nova base da projeção', () => {
    const avaliado = {
      ...carro,
      historico_valores: [{ data: '2026-08-25', valor: 7500000 }],
    };

    // A base passa a ser 75.000 em 25/08/2026, não mais os 80.000
    // da compra.
    expect(valorEm(avaliado, '2026-08-25')).toBe(7500000);
    expect(valorEm(avaliado, '2027-08-25')).toBe(6750000); // -10% sobre 75.000
  });

  it('usa a avaliação mais recente até a data pedida', () => {
    const avaliado = {
      ...carro,
      taxa_variacao_anual: 0,
      historico_valores: [
        { data: '2026-01-01', valor: 7800000 },
        { data: '2026-06-01', valor: 7600000 },
      ],
    };

    expect(valorEm(avaliado, '2026-03-01')).toBe(7800000);
    expect(valorEm(avaliado, '2026-07-01')).toBe(7600000);
  });

  it('acha a última avaliação até uma data', () => {
    const avaliado = {
      ...carro,
      historico_valores: [{ data: '2026-01-01', valor: 7800000 }],
    };

    expect(ultimaAvaliacaoAte(avaliado, '2026-06-01')).toEqual({
      data: '2026-01-01',
      valor: 7800000,
    });
  });

  it('marca o valor como estimado quando foi projetado', () => {
    expect(valorEhEstimado(carro, '2027-01-01')).toBe(true);
    expect(valorEhEstimado(carro, '2025-08-25')).toBe(false);

    const semTaxa = { ...carro, taxa_variacao_anual: 0 };
    expect(valorEhEstimado(semTaxa, '2027-01-01')).toBe(false);
  });

  it('registra novo valor sem apagar o histórico', () => {
    const atualizado = comNovoValor(carro, { data: '2026-08-25', valor: 7500000 });

    expect(atualizado.valor_atual).toBe(7500000);
    expect(atualizado.historico_valores).toHaveLength(1);
    // O original continua intacto.
    expect(carro.historico_valores).toHaveLength(0);
  });
});

describe('rentabilidade', () => {
  it('compara o total aportado com o valor de hoje', () => {
    const tesouro = {
      id: 't',
      tipo: 'tesouro_direto',
      valor_atual: 1200000,
      aportes: [
        { data: '2026-01-01', valor: 500000 },
        { data: '2026-06-01', valor: 500000 },
      ],
    };

    const r = rentabilidade(tesouro, '2026-08-25');

    expect(r.totalAportado).toBe(1000000);
    expect(r.valorAtual).toBe(1200000);
    expect(r.ganho).toBe(200000);
    expect(r.percentual).toBe(20);
  });

  it('só conta aportes já feitos até a data', () => {
    const tesouro = {
      id: 't',
      tipo: 'tesouro_direto',
      valor_atual: 600000,
      aportes: [
        { data: '2026-01-01', valor: 500000 },
        { data: '2026-12-01', valor: 500000 },
      ],
    };

    expect(rentabilidade(tesouro, '2026-08-25').totalAportado).toBe(500000);
  });

  it('mostra prejuízo com sinal negativo', () => {
    const cripto = {
      id: 'c',
      tipo: 'criptomoedas',
      valor_atual: 300000,
      aportes: [{ data: '2026-01-01', valor: 500000 }],
    };

    const r = rentabilidade(cripto, '2026-08-25');
    expect(r.ganho).toBe(-200000);
    expect(r.percentual).toBe(-40);
  });

  it('cai para o valor de aquisição quando não há aportes', () => {
    const joia = {
      id: 'j',
      tipo: 'joias',
      valor_aquisicao: 100000,
      valor_atual: 150000,
    };

    expect(rentabilidade(joia, '2026-08-25').totalAportado).toBe(100000);
  });

  it('não explode quando nada foi aportado', () => {
    const r = rentabilidade({ id: 'x', tipo: 'acoes', valor_atual: 1000 }, '2026-08-25');

    expect(r.temBase).toBe(false);
    expect(Number.isFinite(r.percentual)).toBe(true);
  });
});

describe('patrimônio líquido', () => {
  const itens = [
    {
      id: 'ap',
      nome: 'Apartamento',
      tipo: 'imovel',
      responsaveis: ['p1', 'p2'],
      data_aquisicao: '2020-01-01',
      valor_aquisicao: 30000000,
      valor_atual: 30000000,
      historico_valores: [{ data: '2026-08-01', valor: 45000000 }],
    },
    {
      id: 'cdb',
      nome: 'CDB',
      tipo: 'cdb',
      responsaveis: ['p1'],
      data_aquisicao: '2026-01-01',
      valor_aquisicao: 1000000,
      valor_atual: 1000000,
      historico_valores: [{ data: '2026-08-01', valor: 1100000 }],
    },
  ];

  it('soma bens e subtrai dívidas', () => {
    const liquido = patrimonioLiquido(itens, { aReceber: 50000, aPagar: 200000 }, '2026-08-25');

    expect(liquido.bens).toBe(46100000);
    expect(liquido.totalDeAtivos).toBe(46150000);
    expect(liquido.dividas).toBe(200000);
    expect(liquido.liquido).toBe(45950000);
  });

  it('empréstimo a receber conta como ativo', () => {
    const semEmprestimo = patrimonioLiquido(itens, {}, '2026-08-25');
    const comEmprestimo = patrimonioLiquido(itens, { aReceber: 50000 }, '2026-08-25');

    expect(comEmprestimo.liquido - semEmprestimo.liquido).toBe(50000);
  });

  it('ignora itens arquivados', () => {
    const comArquivado = [...itens, { ...itens[1], id: 'velho', arquivado: true }];
    expect(patrimonioLiquido(comArquivado, {}, '2026-08-25').bens).toBe(46100000);
  });

  it('funciona sem nenhum bem', () => {
    expect(patrimonioLiquido([], { aPagar: 100000 }, '2026-08-25').liquido).toBe(-100000);
  });

  it('agrupa por tipo, com percentuais', () => {
    const grupos = porTipo(itens, '2026-08-25');

    expect(grupos[0].tipo).toBe('imovel'); // o maior vem primeiro
    expect(grupos[0].rotulo).toBe('Imóvel');
    expect(grupos.reduce((s, g) => s + g.percentual, 0)).toBeCloseTo(100, 5);
  });

  const perfis = [
    { id: 'p1', nome: 'Luis' },
    { id: 'p2', nome: 'Ana' },
  ];

  it('lista os bens do maior para o menor, com os donos', () => {
    const lista = porBem(itens, '2026-08-25', perfis);

    expect(lista[0].nome).toBe('Apartamento');
    expect(lista[0].donos.map((d) => d.nome)).toEqual(['Luis', 'Ana']);
    expect(lista[1].nome).toBe('CDB');
    expect(lista.reduce((s, i) => s + i.percentual, 0)).toBeCloseTo(100, 5);
  });

  it('divide o valor do bem igualmente entre os responsáveis', () => {
    const grupos = porPerfil(itens, '2026-08-25', perfis);

    const luis = grupos.find((g) => g.perfil_id === 'p1');
    const ana = grupos.find((g) => g.perfil_id === 'p2');

    // Metade do apartamento para cada, e o CDB inteiro do Luis.
    expect(ana.total).toBe(22500000);
    expect(luis.total).toBe(22500000 + 1100000);
  });

  it('a soma das pessoas bate com o total dos bens', () => {
    const grupos = porPerfil(itens, '2026-08-25', perfis);
    const soma = grupos.reduce((total, g) => total + g.total, 0);

    expect(soma).toBe(45000000 + 1100000);
  });

  it('bem sem responsáveis é de todo mundo', () => {
    // E o que sobra de um bem antigo marcado como compartilhado.
    const orfao = [{ ...itens[1], responsaveis: [] }];
    const grupos = porPerfil(orfao, '2026-08-25', perfis);

    expect(grupos).toHaveLength(2);
    expect(grupos[0].total).toBe(550000);
  });

  it('monta a série de evolução', () => {
    const serie = evolucao(itens, ['2026-06-01', '2026-08-25']);

    expect(serie).toHaveLength(2);
    expect(serie[0].data).toBe('2026-06-01');
    // Em junho o apartamento ainda valia o de aquisição.
    expect(serie[0].bens).toBeLessThan(serie[1].bens);
  });
});

describe('saldo do banco segue os lançamentos', () => {
  // Cadastrado em 01/08 com R$ 1.000,00.
  const banco = {
    id: 'b1',
    tipo: 'conta',
    nome: 'Nubank',
    valor_atual: 100000,
    data_aquisicao: '2026-08-01',
    criado_em: '2026-08-01T10:00:00.000Z',
    historico_valores: [],
  };

  const lancamento = (extra) => ({
    tipo: 'despesa',
    valor: 10000,
    data: '2026-08-10',
    conta_id: 'b1',
    criado_em: '2026-08-10T12:00:00.000Z',
    ...extra,
  });

  it('despesa tira, receita põe, só até a data pedida', () => {
    const [comMov] = comMovimentos(
      [banco],
      [
        lancamento({ valor: 10000, data: '2026-08-10' }),
        lancamento({ tipo: 'receita', valor: 50000, data: '2026-08-15' }),
      ],
    );

    expect(valorEm(comMov, '2026-08-09')).toBe(100000);
    expect(valorEm(comMov, '2026-08-10')).toBe(90000);
    expect(valorEm(comMov, '2026-08-31')).toBe(140000);
  });

  it('arquivado, sem banco ou de outro banco não mexe', () => {
    const [comMov] = comMovimentos(
      [banco],
      [
        lancamento({ arquivado: true }),
        lancamento({ conta_id: null }),
        lancamento({ conta_id: 'outro' }),
      ],
    );
    expect(valorEm(comMov, '2026-08-31')).toBe(100000);
  });

  it('saldo digitado depois zera a conta: o que veio antes já está nele', () => {
    const corrigido = {
      ...banco,
      historico_valores: [
        { data: '2026-08-20', valor: 70000, registrado_em: '2026-08-20T18:00:00.000Z' },
      ],
    };
    const [comMov] = comMovimentos(
      [corrigido],
      [
        lancamento({ data: '2026-08-10' }), // antes: já no saldo digitado
        lancamento({ data: '2026-08-20', criado_em: '2026-08-20T09:00:00.000Z' }), // mesmo dia, antes
        lancamento({ data: '2026-08-20', criado_em: '2026-08-20T21:00:00.000Z' }), // mesmo dia, depois
        lancamento({ data: '2026-08-25' }), // depois
      ],
    );

    expect(valorEm(comMov, '2026-08-31')).toBe(70000 - 10000 - 10000);
  });

  it('saldo antigo sem hora: o lançamento do mesmo dia conta', () => {
    const antigo = { ...banco, historico_valores: [{ data: '2026-08-20', valor: 70000 }] };
    const [comMov] = comMovimentos([antigo], [lancamento({ data: '2026-08-20' })]);
    expect(valorEm(comMov, '2026-08-20')).toBe(60000);
  });

  it('lançamento do dia do cadastro, feito depois dele, conta', () => {
    const [comMov] = comMovimentos(
      [banco],
      [lancamento({ data: '2026-08-01', criado_em: '2026-08-01T15:00:00.000Z' })],
    );
    expect(valorEm(comMov, '2026-08-01')).toBe(90000);
  });

  it('sem lançamento com banco, nada muda', () => {
    const bens = [banco];
    expect(comMovimentos(bens, [])).toBe(bens);
    expect(movimentosPorConta([lancamento({ conta_id: null })]).size).toBe(0);
  });

  it('só banco recebe lançamento', () => {
    const contas = contasDoPatrimonio([
      banco,
      { id: 'c', tipo: 'veiculo' },
      { id: 'p', tipo: 'poupanca' },
      { id: 'x', tipo: 'conta', arquivado: true },
    ]);
    expect(contas.map((c) => c.id)).toEqual(['b1', 'p']);
  });
});

describe('pagar a fatura tira do banco', () => {
  it('o pagamento sai do banco escolhido; a compra no cartão, não', () => {
    const banco = {
      id: 'b1',
      tipo: 'conta',
      valor_atual: 200000,
      data_aquisicao: '2026-08-01',
      criado_em: '2026-08-01T10:00:00.000Z',
    };
    const cartao = {
      id: 'c1',
      tipo: 'cartao_credito',
      pagamentos_fatura: [
        { id: 'pg', competencia: '2026-08', data: '2026-08-15', valor: 50000, conta_id: 'b1' },
        { id: 'pg2', competencia: '2026-07', data: '2026-08-15', valor: 9999, conta_id: null },
      ],
    };

    const [comMov] = comMovimentos([banco], [], [cartao]);
    expect(valorEm(comMov, '2026-08-14')).toBe(200000);
    expect(valorEm(comMov, '2026-08-15')).toBe(150000);
  });
});


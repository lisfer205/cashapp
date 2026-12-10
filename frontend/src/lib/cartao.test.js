import { describe, expect, it } from 'vitest';

import { somar } from './dinheiro.js';
import {
  cartoesDaFamilia,
  cicloDaFatura,
  competenciaDaFatura,
  faturaAtual,
  faturasDoCartao,
  faturasVencendo,
  fechamentoQueCobre,
  gerarParcelas,
  limiteDisponivel,
  proximaFatura,
  rotuloDaParcela,
  situacaoDaFatura,
  vencimentoDaFatura,
} from './cartao.js';

/** Cartao padrao dos testes: fecha dia 5, vence dia 15. */
const cartao = {
  id: 'cartao-1',
  tipo: 'cartao_credito',
  nome: 'Nubank',
  ativo: true,
  dia_fechamento: 5,
  dia_vencimento: 15,
  limite_total: 500000, // R$ 5.000,00
  cartao_adicional_de: null,
};

let contador = 0;
function compra(valor, data, cartaoId = 'cartao-1') {
  contador += 1;
  return {
    id: `l${contador}`,
    tipo: 'despesa',
    valor,
    data,
    forma_pagamento_id: cartaoId,
    perfil_id: 'p1',
    arquivado: false,
  };
}

// ===============================================================
// Em que fatura a compra cai
// ===============================================================

describe('em qual fatura a compra cai', () => {
  it('compra antes do fechamento entra na fatura deste mês', () => {
    expect(fechamentoQueCobre(cartao, '2026-08-03')).toBe('2026-08-05');
  });

  it('compra NO dia do fechamento ainda entra nesta fatura', () => {
    expect(fechamentoQueCobre(cartao, '2026-08-05')).toBe('2026-08-05');
  });

  it('compra no dia seguinte já vai para a próxima', () => {
    // Um dia de diferença, um mês de diferença no pagamento.
    expect(fechamentoQueCobre(cartao, '2026-08-06')).toBe('2026-09-05');
  });

  it('compra no fim do mês vai para a fatura do mês seguinte', () => {
    expect(fechamentoQueCobre(cartao, '2026-08-31')).toBe('2026-09-05');
  });

  it('atravessa a virada do ano', () => {
    expect(fechamentoQueCobre(cartao, '2026-12-20')).toBe('2027-01-05');
  });

  it('identifica a fatura pela competência do fechamento', () => {
    // Detalhe que engana: a compra é de agosto, mas a fatura é a
    // de setembro.
    expect(competenciaDaFatura(cartao, '2026-08-31')).toBe('2026-09');
    expect(competenciaDaFatura(cartao, '2026-08-01')).toBe('2026-08');
  });
});

describe('cartão que fecha em dia que nem todo mês tem', () => {
  const cartaoDia31 = { ...cartao, dia_fechamento: 31, dia_vencimento: 10 };

  it('fecha no último dia de fevereiro', () => {
    expect(fechamentoQueCobre(cartaoDia31, '2026-02-20')).toBe('2026-02-28');
  });

  it('fecha dia 29 em fevereiro bissexto', () => {
    expect(fechamentoQueCobre(cartaoDia31, '2024-02-20')).toBe('2024-02-29');
  });

  it('fecha dia 30 em abril', () => {
    expect(fechamentoQueCobre(cartaoDia31, '2026-04-15')).toBe('2026-04-30');
  });

  it('compra no dia 28 de fevereiro ainda entra na fatura de fevereiro', () => {
    expect(competenciaDaFatura(cartaoDia31, '2026-02-28')).toBe('2026-02');
  });
});

// ===============================================================
// Vencimento
// ===============================================================

describe('vencimento da fatura', () => {
  it('vence no mesmo mês quando o vencimento é depois do fechamento', () => {
    expect(vencimentoDaFatura(cartao, '2026-08-05')).toBe('2026-08-15');
  });

  it('vence no mês seguinte quando o vencimento é antes do fechamento', () => {
    const cartaoInvertido = { ...cartao, dia_fechamento: 25, dia_vencimento: 5 };
    expect(vencimentoDaFatura(cartaoInvertido, '2026-08-25')).toBe('2026-09-05');
  });

  it('mantém a regra mesmo quando o fechamento é puxado para trás', () => {
    // Fecha dia 31, vence dia 10 -> sempre no mês seguinte. Em
    // fevereiro o fechamento vira 28, e o vencimento continua em
    // março, não em fevereiro.
    const cartaoDia31 = { ...cartao, dia_fechamento: 31, dia_vencimento: 10 };
    expect(vencimentoDaFatura(cartaoDia31, '2026-02-28')).toBe('2026-03-10');
  });

  it('atravessa a virada do ano', () => {
    const cartaoInvertido = { ...cartao, dia_fechamento: 25, dia_vencimento: 5 };
    expect(vencimentoDaFatura(cartaoInvertido, '2026-12-25')).toBe('2027-01-05');
  });
});

// ===============================================================
// Ciclo
// ===============================================================

describe('ciclo da fatura', () => {
  it('vai do dia seguinte ao fechamento anterior até o fechamento', () => {
    expect(cicloDaFatura(cartao, '2026-09')).toEqual({
      competencia: '2026-09',
      inicio: '2026-08-06',
      fechamento: '2026-09-05',
      vencimento: '2026-09-15',
    });
  });

  it('atravessa a virada do ano para trás', () => {
    expect(cicloDaFatura(cartao, '2026-01')).toMatchObject({
      inicio: '2025-12-06',
      fechamento: '2026-01-05',
    });
  });

  it('sabe a situação em relação a hoje', () => {
    const ciclo = cicloDaFatura(cartao, '2026-09');

    expect(situacaoDaFatura(ciclo, '2026-09-01')).toBe('aberta');
    expect(situacaoDaFatura(ciclo, '2026-09-05')).toBe('aberta');
    expect(situacaoDaFatura(ciclo, '2026-09-06')).toBe('a_vencer');
    expect(situacaoDaFatura(ciclo, '2026-09-15')).toBe('a_vencer');
    expect(situacaoDaFatura(ciclo, '2026-09-16')).toBe('vencida');
  });
});

// ===============================================================
// Montagem das faturas
// ===============================================================

describe('faturas do cartão', () => {
  const lancamentos = [
    compra(10000, '2026-08-01'), // fatura de agosto
    compra(20000, '2026-08-05'), // fatura de agosto (último dia)
    compra(30000, '2026-08-06'), // fatura de setembro (um dia depois)
    compra(40000, '2026-09-02'), // fatura de setembro
  ];

  it('agrupa as compras na fatura certa', () => {
    const faturas = faturasDoCartao(cartao, lancamentos, '2026-09-03');

    const agosto = faturas.find((f) => f.competencia === '2026-08');
    const setembro = faturas.find((f) => f.competencia === '2026-09');

    expect(agosto.total).toBe(30000);
    expect(setembro.total).toBe(70000);
  });

  it('devolve as faturas em ordem cronológica', () => {
    const faturas = faturasDoCartao(cartao, lancamentos, '2026-09-03');
    const competencias = faturas.map((f) => f.competencia);

    expect(competencias).toEqual([...competencias].sort());
  });

  it('mostra a fatura em aberto mesmo sem nenhuma compra ainda', () => {
    // Começo do ciclo: a tela não pode ficar em branco.
    const faturas = faturasDoCartao(cartao, [], '2026-09-03');

    expect(faturas).toHaveLength(1);
    expect(faturas[0]).toMatchObject({ competencia: '2026-09', total: 0, quantidade: 0 });
  });

  it('ignora compras de outros cartões', () => {
    const misturado = [...lancamentos, compra(99999, '2026-09-02', 'outro-cartao')];
    const faturas = faturasDoCartao(cartao, misturado, '2026-09-03');

    expect(faturas.find((f) => f.competencia === '2026-09').total).toBe(70000);
  });

  it('ignora lançamentos arquivados e receitas', () => {
    const misturado = [
      ...lancamentos,
      { ...compra(50000, '2026-09-02'), arquivado: true },
      { ...compra(50000, '2026-09-02'), tipo: 'receita' },
    ];

    expect(
      faturasDoCartao(cartao, misturado, '2026-09-03').find((f) => f.competencia === '2026-09')
        .total,
    ).toBe(70000);
  });

  it('acha a fatura atual e a próxima', () => {
    const atual = faturaAtual(cartao, lancamentos, '2026-09-03');
    expect(atual.competencia).toBe('2026-09');

    const comParcelaFutura = [...lancamentos, compra(15000, '2026-10-20')];
    expect(proximaFatura(cartao, comParcelaFutura, '2026-09-03').competencia).toBe('2026-11');
  });
});

// ===============================================================
// Limite disponivel
// ===============================================================

describe('limite disponível', () => {
  it('desconta as faturas em aberto e a vencer', () => {
    const lancamentos = [
      compra(100000, '2026-09-02'), // fatura de setembro (aberta)
      compra(50000, '2026-10-01'), // fatura de outubro (futura)
    ];

    const limite = limiteDisponivel([cartao], 'cartao-1', lancamentos, '2026-09-03');

    expect(limite.limiteTotal).toBe(500000);
    expect(limite.emAberto).toBe(150000);
    expect(limite.disponivel).toBe(350000);
    expect(limite.percentualUsado).toBe(30);
  });

  it('considera pagas as faturas cujo vencimento já passou', () => {
    // Simplificação assumida enquanto não registramos pagamento
    // de fatura. Sem ela, dívida velha ficaria presa ao limite
    // para sempre.
    const lancamentos = [compra(100000, '2026-07-02')]; // venceu em 15/07

    const limite = limiteDisponivel([cartao], 'cartao-1', lancamentos, '2026-09-03');
    expect(limite.emAberto).toBe(0);
    expect(limite.disponivel).toBe(500000);
  });

  it('soma os gastos do cartão adicional no limite do titular', () => {
    const adicional = {
      ...cartao,
      id: 'cartao-2',
      nome: 'Adicional da Ana',
      cartao_adicional_de: 'cartao-1',
      limite_total: 0,
    };

    const lancamentos = [
      compra(100000, '2026-09-02', 'cartao-1'),
      compra(70000, '2026-09-02', 'cartao-2'),
    ];

    const limite = limiteDisponivel([cartao, adicional], 'cartao-1', lancamentos, '2026-09-03');

    expect(limite.emAberto).toBe(170000);
    expect(limite.disponivel).toBe(330000);
  });

  it('o adicional enxerga o limite do titular, não um limite próprio', () => {
    const adicional = {
      ...cartao,
      id: 'cartao-2',
      cartao_adicional_de: 'cartao-1',
      limite_total: 0,
    };

    const limite = limiteDisponivel([cartao, adicional], 'cartao-2', [], '2026-09-03');
    expect(limite.limiteTotal).toBe(500000);
  });

  it('agrupa a família de cartões corretamente', () => {
    const adicional = { ...cartao, id: 'cartao-2', cartao_adicional_de: 'cartao-1' };
    const virtual = { ...cartao, id: 'cartao-3', cartao_adicional_de: 'cartao-1' };
    const outro = { ...cartao, id: 'cartao-9', cartao_adicional_de: null };

    const familia = cartoesDaFamilia([cartao, adicional, virtual, outro], 'cartao-2');
    expect(familia.map((c) => c.id).sort()).toEqual(['cartao-1', 'cartao-2', 'cartao-3']);
  });

  it('não quebra com cartão inexistente', () => {
    expect(limiteDisponivel([cartao], 'nao-existe', [], '2026-09-03')).toMatchObject({
      disponivel: 0,
    });
  });
});

// ===============================================================
// Parcelamento
// ===============================================================

describe('parcelamento', () => {
  const modelo = {
    tipo: 'despesa',
    descricao: 'Geladeira',
    perfil_id: 'p1',
    forma_pagamento_id: 'cartao-1',
    categoria_id: 'casa',
  };

  it('gera uma parcela por mês', () => {
    const parcelas = gerarParcelas({
      valorTotal: 120000,
      quantidade: 3,
      dataDaCompra: '2026-08-10',
      idGrupo: 'g1',
      modelo,
    });

    expect(parcelas.map((p) => p.data)).toEqual(['2026-08-10', '2026-09-10', '2026-10-10']);
    expect(parcelas.map((p) => p.valor)).toEqual([40000, 40000, 40000]);
  });

  it('a soma das parcelas é exatamente o valor da compra', () => {
    const parcelas = gerarParcelas({
      valorTotal: 10000,
      quantidade: 3,
      dataDaCompra: '2026-08-10',
      idGrupo: 'g1',
      modelo,
    });

    expect(parcelas.map((p) => p.valor)).toEqual([3334, 3333, 3333]);
    expect(somar(parcelas.map((p) => p.valor))).toBe(10000);
  });

  it('nunca perde nem inventa centavo, em nenhuma combinação', () => {
    for (const valor of [1, 99, 10000, 123456, 999999]) {
      for (let quantidade = 1; quantidade <= 24; quantidade += 1) {
        const parcelas = gerarParcelas({
          valorTotal: valor,
          quantidade,
          dataDaCompra: '2026-08-10',
          idGrupo: 'g',
          modelo,
        });
        expect(somar(parcelas.map((p) => p.valor))).toBe(valor);
      }
    }
  });

  it('não prende as parcelas no dia 28 depois de passar por fevereiro', () => {
    // O erro que este teste tranca: somar "mais um mês" a cada
    // parcela faria 31/01 -> 28/02 -> 28/03 -> 28/04, e todas as
    // parcelas seguintes cairiam no dia 28 para sempre.
    const parcelas = gerarParcelas({
      valorTotal: 120000,
      quantidade: 4,
      dataDaCompra: '2026-01-31',
      idGrupo: 'g1',
      modelo,
    });

    expect(parcelas.map((p) => p.data)).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31', // voltou para o dia 31, e não ficou em 28
      '2026-04-30',
    ]);
  });

  it('marca o número de cada parcela e o grupo', () => {
    const parcelas = gerarParcelas({
      valorTotal: 120000,
      quantidade: 3,
      dataDaCompra: '2026-08-10',
      idGrupo: 'compra-geladeira',
      modelo,
    });

    expect(parcelas[1].parcelas).toEqual({
      total: 3,
      numero: 2,
      id_grupo_parcelamento: 'compra-geladeira',
    });
    expect(rotuloDaParcela(parcelas[1])).toBe('2/3');
  });

  it('as parcelas caem em faturas consecutivas', () => {
    const parcelas = gerarParcelas({
      valorTotal: 120000,
      quantidade: 3,
      dataDaCompra: '2026-08-10', // depois do fechamento dia 5
      idGrupo: 'g1',
      modelo,
    });

    const competencias = parcelas.map((p) => competenciaDaFatura(cartao, p.data));
    expect(competencias).toEqual(['2026-09', '2026-10', '2026-11']);
  });

  it('recusa quantidade inválida', () => {
    const chamar = (quantidade) =>
      gerarParcelas({ valorTotal: 1000, quantidade, dataDaCompra: '2026-08-10', idGrupo: 'g', modelo });

    expect(() => chamar(0)).toThrow(RangeError);
    expect(() => chamar(-1)).toThrow(RangeError);
    expect(() => chamar(2.5)).toThrow(RangeError);
  });

  it('mantém os campos do modelo em todas as parcelas', () => {
    const parcelas = gerarParcelas({
      valorTotal: 1000,
      quantidade: 2,
      dataDaCompra: '2026-08-10',
      idGrupo: 'g',
      modelo,
    });

    expect(parcelas[0].descricao).toBe('Geladeira');
    expect(parcelas[1].categoria_id).toBe('casa');
  });
});

// ===============================================================
// Alerta de vencimento
// ===============================================================

describe('aviso de fatura vencendo', () => {
  it('avisa quando faltam 3 dias ou menos', () => {
    // Fatura de agosto: fechou 05/08, vence 15/08.
    const lancamentos = [compra(50000, '2026-08-01')];
    const avisos = faturasVencendo([cartao], lancamentos, '2026-08-13');

    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatchObject({
      cartao_nome: 'Nubank',
      diasAteVencer: 2,
      total: 50000,
    });
  });

  it('não avisa quando ainda falta muito', () => {
    const lancamentos = [compra(50000, '2026-08-01')];
    expect(faturasVencendo([cartao], lancamentos, '2026-08-08')).toHaveLength(0);
  });

  it('trata véspera do vencimento como gravidade alta', () => {
    const lancamentos = [compra(50000, '2026-08-01')];
    expect(faturasVencendo([cartao], lancamentos, '2026-08-14')[0].gravidade).toBe('alta');
  });

  it('não avisa sobre fatura zerada', () => {
    expect(faturasVencendo([cartao], [], '2026-08-13')).toHaveLength(0);
  });

  it('não avisa sobre fatura que ainda nem fechou', () => {
    const lancamentos = [compra(50000, '2026-08-06')]; // fatura de setembro
    expect(faturasVencendo([cartao], lancamentos, '2026-08-13')).toHaveLength(0);
  });

  it('ignora cartão desativado e formas de pagamento que não são crédito', () => {
    const desativado = { ...cartao, id: 'c-off', ativo: false };
    const debito = { ...cartao, id: 'c-deb', tipo: 'cartao_debito' };
    const lancamentos = [compra(50000, '2026-08-01', 'c-off'), compra(50000, '2026-08-01', 'c-deb')];

    expect(faturasVencendo([desativado, debito], lancamentos, '2026-08-13')).toHaveLength(0);
  });
});

describe('pagar a fatura', () => {
  // Fatura de agosto: fechou 05/08, vence 15/08, R$ 500,00.
  const lancamentos = [compra(50000, '2026-08-01')];
  const pagamento = (valor, extras = {}) => ({
    id: `pg-${valor}`,
    competencia: '2026-08',
    data: '2026-08-10',
    valor,
    conta_id: 'banco-1',
    ...extras,
  });

  it('pagar tudo marca a fatura como paga e cala o aviso', () => {
    const pago = { ...cartao, pagamentos_fatura: [pagamento(50000)] };
    const agosto = faturasDoCartao(pago, lancamentos, '2026-08-13').find(
      (f) => f.competencia === '2026-08',
    );

    expect(agosto).toMatchObject({ pago: 50000, restante: 0, paga: true });
    expect(faturasVencendo([pago], lancamentos, '2026-08-13')).toHaveLength(0);
  });

  it('pagar uma parte deixa o resto em aberto, e o aviso mostra o resto', () => {
    const metade = { ...cartao, pagamentos_fatura: [pagamento(20000)] };
    const agosto = faturasDoCartao(metade, lancamentos, '2026-08-13').find(
      (f) => f.competencia === '2026-08',
    );

    expect(agosto).toMatchObject({ pago: 20000, restante: 30000, paga: false });
    expect(faturasVencendo([metade], lancamentos, '2026-08-13')[0].total).toBe(30000);
  });

  it('pagamento de outra fatura não conta nesta', () => {
    const outra = { ...cartao, pagamentos_fatura: [pagamento(50000, { competencia: '2026-07' })] };
    const agosto = faturasDoCartao(outra, lancamentos, '2026-08-13').find(
      (f) => f.competencia === '2026-08',
    );
    expect(agosto.paga).toBe(false);
  });
});

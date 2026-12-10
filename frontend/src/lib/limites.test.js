import { describe, expect, it } from 'vitest';

import { periodo } from './datas.js';
import {
  alertasDeLimite,
  calcularLimites,
  dataDeReferencia,
  estourouSeguidamente,
  fatiasPorPerfil,
  nivelDoLimite,
  orcamentoDaRenda,
  separarReceita,
  situacao,
} from './limites.js';

// ---------------------------------------------------------------
// Auxiliares dos testes
// ---------------------------------------------------------------

function versao(vigenteAPartirDe, extras = {}) {
  return {
    id: `v-${vigenteAPartirDe}`,
    vigente_a_partir_de: vigenteAPartirDe,
    criada_em: `${vigenteAPartirDe}T12:00:00.000Z`,
    renda_mensal_estimada: 1000000, // R$ 10.000,00
    percentual_gasto_livre: 40, // R$ 4.000,00 de limite
    regra_orcamento: '50-30-20',
    modo_divisao: 'percentual_fixo',
    alocacao_por_perfil: [],
    alocacao_metas: [],
    ...extras,
  };
}

let contador = 0;
function despesa(valor, data, extras = {}) {
  contador += 1;
  return {
    id: `l${contador}`,
    tipo: 'despesa',
    valor,
    data,
    perfil_id: 'perfil-1',
    divisao: null,
    arquivado: false,
    ...extras,
  };
}

// ===============================================================
// O CENÁRIO OBRIGATÓRIO, agora com dinheiro de verdade
// ===============================================================

describe('CENÁRIO OBRIGATÓRIO: o resumo de agosto não muda quando entra o Perfil 2', () => {
  const perfil1 = { id: 'perfil-1', nome: 'Luis' };
  const perfil2 = { id: 'perfil-2', nome: 'Ana' };

  const configuracoes = [
    // Agosto: só o Luis, com 100% do limite de R$ 4.000,00.
    versao('2026-08-01', {
      alocacao_por_perfil: [{ perfil_id: 'perfil-1', percentual: 100 }],
    }),
    // 10 de setembro: entra a Ana, 50/50.
    versao('2026-09-10', {
      criada_em: '2026-09-10T09:30:00.000Z',
      alocacao_por_perfil: [
        { perfil_id: 'perfil-1', percentual: 50 },
        { perfil_id: 'perfil-2', percentual: 50 },
      ],
    }),
  ];

  const lancamentos = [
    despesa(120000, '2026-08-05', { perfil_id: 'perfil-1' }),
    despesa(80000, '2026-08-20', { perfil_id: 'perfil-1' }),
    despesa(50000, '2026-09-15', { perfil_id: 'perfil-1' }),
    despesa(30000, '2026-09-20', { perfil_id: 'perfil-2' }),
  ];

  it('agosto: o Luis tem 100% do limite, ou seja R$ 4.000,00', () => {
    const resultado = calcularLimites({
      configuracoes,
      perfis: [perfil1, perfil2],
      lancamentos,
      periodo: periodo('mes', '2026-08-15'),
      hoje: '2026-11-01', // calculado hoje, olhando para tras
    });

    const luis = resultado.porPerfil.find((p) => p.perfil_id === 'perfil-1');
    const ana = resultado.porPerfil.find((p) => p.perfil_id === 'perfil-2');

    expect(luis.percentualDoLimite).toBe(100);
    expect(luis.limite).toBe(400000);

    // A Ana nem existia: fatia zero em agosto.
    expect(ana.percentualDoLimite).toBe(0);
    expect(ana.limite).toBe(0);
  });

  it('a fatia alocada não se confunde com o quanto foi gasto', () => {
    // Os dois já se chamaram "percentual" e um sobrescrevia o
    // outro: o Luis tinha 100% do limite e havia usado 50% dele,
    // e o resultado mostrava "50% de fatia". Este teste tranca
    // essa porta.
    const resultado = calcularLimites({
      configuracoes,
      perfis: [perfil1, perfil2],
      lancamentos,
      periodo: periodo('mes', '2026-08-15'),
      hoje: '2026-11-01',
    });

    const luis = resultado.porPerfil.find((p) => p.perfil_id === 'perfil-1');

    expect(luis.percentualDoLimite).toBe(100); // fatia dele
    expect(luis.percentual).toBe(50); // quanto ele já usou
  });

  it('agosto: o gasto e a sobra continuam os de agosto', () => {
    const resultado = calcularLimites({
      configuracoes,
      perfis: [perfil1, perfil2],
      lancamentos,
      periodo: periodo('mes', '2026-08-15'),
      hoje: '2026-11-01',
    });

    // R$ 1.200,00 + R$ 800,00 = R$ 2.000,00 de R$ 4.000,00
    expect(resultado.grupo.gasto).toBe(200000);
    expect(resultado.grupo.limite).toBe(400000);
    expect(resultado.grupo.percentual).toBe(50);
    expect(resultado.grupo.restante).toBe(200000);
  });

  it('setembro: passa a valer o 50/50, R$ 2.000,00 para cada', () => {
    const resultado = calcularLimites({
      configuracoes,
      perfis: [perfil1, perfil2],
      lancamentos,
      periodo: periodo('mes', '2026-09-15'),
      hoje: '2026-11-01',
    });

    const luis = resultado.porPerfil.find((p) => p.perfil_id === 'perfil-1');
    const ana = resultado.porPerfil.find((p) => p.perfil_id === 'perfil-2');

    expect(luis.limite).toBe(200000);
    expect(ana.limite).toBe(200000);
    expect(luis.gasto).toBe(50000);
    expect(ana.gasto).toBe(30000);
  });

  it('recalcular agosto DEPOIS da mudança dá o mesmo resultado de antes', () => {
    // A prova real: o mesmo cálculo, feito antes e depois de a Ana
    // entrar, precisa devolver números idênticos para agosto.
    const antesDaAna = calcularLimites({
      configuracoes: [configuracoes[0]],
      perfis: [perfil1],
      lancamentos,
      periodo: periodo('mes', '2026-08-15'),
      hoje: '2026-08-31',
    });

    const depoisDaAna = calcularLimites({
      configuracoes,
      perfis: [perfil1, perfil2],
      lancamentos,
      periodo: periodo('mes', '2026-08-15'),
      hoje: '2026-12-01',
    });

    expect(depoisDaAna.grupo.gasto).toBe(antesDaAna.grupo.gasto);
    expect(depoisDaAna.grupo.limite).toBe(antesDaAna.grupo.limite);

    const luisAntes = antesDaAna.porPerfil.find((p) => p.perfil_id === 'perfil-1');
    const luisDepois = depoisDaAna.porPerfil.find((p) => p.perfil_id === 'perfil-1');

    expect(luisDepois.limite).toBe(luisAntes.limite);
    expect(luisDepois.percentualDoLimite).toBe(luisAntes.percentualDoLimite);
  });

  it('nenhum lançamento foi alterado pelo cálculo', () => {
    const copia = JSON.parse(JSON.stringify(lancamentos));

    calcularLimites({
      configuracoes,
      perfis: [perfil1, perfil2],
      lancamentos,
      periodo: periodo('mes', '2026-09-15'),
      hoje: '2026-11-01',
    });

    expect(lancamentos).toEqual(copia);
  });
});

// ===============================================================
// Qual configuracao vale no periodo
// ===============================================================

describe('data de referência do período', () => {
  const agosto = periodo('mes', '2026-08-15');

  it('sem "hoje", usa o fim do período', () => {
    expect(dataDeReferencia(agosto)).toBe('2026-08-31');
  });

  it('no meio do mês, usa hoje', () => {
    expect(dataDeReferencia(agosto, '2026-08-15')).toBe('2026-08-15');
  });

  it('para um mês já passado, usa o fim dele', () => {
    expect(dataDeReferencia(agosto, '2026-12-01')).toBe('2026-08-31');
  });

  it('para um mês futuro, usa o começo dele', () => {
    // Assim uma regra agendada para depois não vaza para o cálculo.
    expect(dataDeReferencia(agosto, '2026-01-01')).toBe('2026-08-01');
  });
});

// ===============================================================
// Orcamento da renda
// ===============================================================

describe('orçamento da renda', () => {
  it('separa metas e limite de gasto', () => {
    const config = versao('2026-08-01', {
      renda_mensal_estimada: 1000000,
      percentual_gasto_livre: 60,
      alocacao_metas: [
        { meta_id: 'reserva', percentual_da_renda: 20 },
        { meta_id: 'viagem', percentual_da_renda: 10 },
      ],
    });

    const orcamento = orcamentoDaRenda(config);

    expect(orcamento.limiteDeGasto).toBe(600000);
    expect(orcamento.totalParaMetas).toBe(300000);
    expect(orcamento.naoAlocadoDaRenda).toBe(100000);
  });

  it('as partes somam exatamente a renda, mesmo com percentuais quebrados', () => {
    // 33,33% de R$ 1.234,56 não dá número redondo; a soma ainda
    // precisa fechar centavo a centavo.
    const config = versao('2026-08-01', {
      renda_mensal_estimada: 123456,
      percentual_gasto_livre: 33.33,
      alocacao_metas: [
        { meta_id: 'a', percentual_da_renda: 33.33 },
        { meta_id: 'b', percentual_da_renda: 33.34 },
      ],
    });

    const o = orcamentoDaRenda(config);
    expect(o.limiteDeGasto + o.totalParaMetas + o.naoAlocadoDaRenda).toBe(123456);
  });

  it('devolve zeros quando não há configuração', () => {
    expect(orcamentoDaRenda(null)).toMatchObject({ renda: 0, limiteDeGasto: 0 });
  });
});

describe('separarReceita (reserva antes do gasto)', () => {
  const config = versao('2026-08-01', {
    percentual_gasto_livre: 50,
    alocacao_metas: [
      { meta_id: 'reserva', percentual_da_renda: 20 },
      { meta_id: 'viagem', percentual_da_renda: 10 },
    ],
  });

  it('reserva as metas antes de liberar o que dá para gastar', () => {
    const separado = separarReceita(500000, config); // R$ 5.000,00

    expect(separado.totalParaMetas).toBe(150000); // 30%
    expect(separado.disponivelParaGastar).toBe(250000); // 50%
    expect(separado.naoAlocado).toBe(100000); // 20%
  });

  it('o dinheiro das metas nunca entra no disponível', () => {
    const separado = separarReceita(500000, config);
    expect(separado.disponivelParaGastar).toBeLessThan(separado.recebido);
    expect(separado.disponivelParaGastar + separado.totalParaMetas).toBeLessThanOrEqual(
      separado.recebido,
    );
  });

  it('nada se perde na divisão', () => {
    for (const valor of [1, 33, 100, 12345, 999999]) {
      const s = separarReceita(valor, config);
      expect(s.totalParaMetas + s.disponivelParaGastar + s.naoAlocado).toBe(valor);
    }
  });

  it('sem configuração, tudo fica disponível', () => {
    expect(separarReceita(100000, null)).toMatchObject({
      disponivelParaGastar: 100000,
      totalParaMetas: 0,
    });
  });
});

// ===============================================================
// Fatias por perfil
// ===============================================================

describe('fatias por perfil', () => {
  const perfis = [
    { id: 'p1', nome: 'Luis' },
    { id: 'p2', nome: 'Ana' },
  ];

  it('divide o limite conforme os percentuais', () => {
    const config = versao('2026-08-01', {
      alocacao_por_perfil: [
        { perfil_id: 'p1', percentual: 60 },
        { perfil_id: 'p2', percentual: 40 },
      ],
    });

    const { fatias, naoAlocado } = fatiasPorPerfil(config, perfis, 400000);

    expect(fatias[0].limite).toBe(240000);
    expect(fatias[1].limite).toBe(160000);
    expect(naoAlocado).toBe(0);
  });

  it('a sobra não alocada cobre as despesas da casa', () => {
    const config = versao('2026-08-01', {
      alocacao_por_perfil: [
        { perfil_id: 'p1', percentual: 30 },
        { perfil_id: 'p2', percentual: 30 },
      ],
    });

    const { naoAlocado } = fatiasPorPerfil(config, perfis, 400000);
    expect(naoAlocado).toBe(160000); // os 40% restantes
  });

  it('perfil sem alocação fica com limite zero', () => {
    const config = versao('2026-08-01', {
      alocacao_por_perfil: [{ perfil_id: 'p1', percentual: 100 }],
    });

    const { fatias } = fatiasPorPerfil(config, perfis, 400000);
    expect(fatias.find((f) => f.perfil_id === 'p2').limite).toBe(0);
  });
});

// ===============================================================
// Situacao e niveis
// ===============================================================

describe('níveis de alerta', () => {
  it('respeita os cortes em 70, 90 e 100', () => {
    expect(nivelDoLimite(0)).toBe('tranquilo');
    expect(nivelDoLimite(69.9)).toBe('tranquilo');
    expect(nivelDoLimite(70)).toBe('atencao');
    expect(nivelDoLimite(89.9)).toBe('atencao');
    expect(nivelDoLimite(90)).toBe('critico');
    expect(nivelDoLimite(99.9)).toBe('critico');
    expect(nivelDoLimite(100)).toBe('estourado');
    expect(nivelDoLimite(180)).toBe('estourado');
  });

  it('monta a situação de um limite', () => {
    const s = situacao(124000, 200000);

    expect(s.percentual).toBe(62);
    expect(s.restante).toBe(76000);
    expect(s.nivel).toBe('tranquilo');
    expect(s.estourou).toBe(false);
  });

  it('mostra quanto passou quando estoura', () => {
    const s = situacao(250000, 200000);

    expect(s.estourou).toBe(true);
    expect(s.restante).toBe(-50000);
    expect(s.percentual).toBe(125);
    // A barra não passa de 100%, senão vaza do layout.
    expect(s.percentualNaBarra).toBe(100);
  });

  it('não explode quando não há limite definido', () => {
    // Mês antes de configurar qualquer coisa.
    const s = situacao(50000, 0);

    expect(s.semLimiteDefinido).toBe(true);
    expect(s.nivel).toBe('tranquilo');
    expect(Number.isFinite(s.percentual)).toBe(true);
  });
});

// ===============================================================
// Compartilhado x pessoal
// ===============================================================

describe('despesa dividida entre pessoas', () => {
  const perfis = [
    { id: 'p1', nome: 'Luis' },
    { id: 'p2', nome: 'Ana' },
  ];

  const configuracoes = [
    versao('2026-08-01', {
      alocacao_por_perfil: [
        { perfil_id: 'p1', percentual: 50 },
        { perfil_id: 'p2', percentual: 50 },
      ],
    }),
  ];

  // O jantar do briefing: R$ 200,00 rachados no meio.
  const lancamentos = [
    despesa(20000, '2026-08-05', {
      perfil_id: 'p1',
      divisao: [
        { perfil_id: 'p1', valor: 10000 },
        { perfil_id: 'p2', valor: 10000 },
      ],
    }),
    despesa(60000, '2026-08-10', { perfil_id: 'p1' }),
    despesa(40000, '2026-08-12', { perfil_id: 'p2' }),
  ];

  const resultado = calcularLimites({
    configuracoes,
    perfis,
    lancamentos,
    periodo: periodo('mes', '2026-08-15'),
    hoje: '2026-08-31',
  });

  it('cada um sente só a própria parte', () => {
    const luis = resultado.porPerfil.find((p) => p.perfil_id === 'p1');
    const ana = resultado.porPerfil.find((p) => p.perfil_id === 'p2');

    // Luis pagou os R$ 200,00 inteiros, mas só R$ 100,00 são dele.
    expect(luis.gasto).toBe(70000);
    expect(ana.gasto).toBe(50000);
  });

  it('a soma dos perfis bate exatamente com o total do mês', () => {
    // E o que faz as barras da tela de Início fecharem entre si.
    const soma = resultado.porPerfil.reduce((total, p) => total + p.gasto, 0);

    expect(soma).toBe(resultado.grupo.gasto);
    expect(resultado.grupo.gasto).toBe(120000);
  });

  it('uma divisão desigual respeita os valores digitados', () => {
    const comAjuste = calcularLimites({
      configuracoes,
      perfis,
      lancamentos: [
        despesa(20000, '2026-08-05', {
          perfil_id: 'p1',
          divisao: [
            { perfil_id: 'p1', valor: 13000 },
            { perfil_id: 'p2', valor: 7000 },
          ],
        }),
      ],
      periodo: periodo('mes', '2026-08-15'),
      hoje: '2026-08-31',
    });

    expect(comAjuste.porPerfil.find((p) => p.perfil_id === 'p1').gasto).toBe(13000);
    expect(comAjuste.porPerfil.find((p) => p.perfil_id === 'p2').gasto).toBe(7000);
  });

  it('não sobra bolso comum quando a divisão fecha 100%', () => {
    expect(resultado.limiteNaoAlocado).toBe(0);
  });
});

// ===============================================================
// Alertas
// ===============================================================

describe('alertas', () => {
  const perfis = [{ id: 'p1', nome: 'Luis' }];

  function montar(gasto) {
    return calcularLimites({
      configuracoes: [
        versao('2026-08-01', {
          alocacao_por_perfil: [{ perfil_id: 'p1', percentual: 100 }],
        }),
      ],
      perfis,
      lancamentos: [despesa(gasto, '2026-08-10', { perfil_id: 'p1' })],
      periodo: periodo('mes', '2026-08-15'),
      hoje: '2026-08-31',
    });
  }

  it('fica quieto quando está tudo tranquilo', () => {
    const avisos = alertasDeLimite(montar(100000)); // 25%
    expect(avisos.filter((a) => a.codigo.startsWith('limite_'))).toHaveLength(0);
  });

  it('avisa a partir de 70%', () => {
    const avisos = alertasDeLimite(montar(300000)); // 75%
    expect(avisos.some((a) => a.codigo === 'limite_grupo')).toBe(true);
  });

  it('trata o estouro como gravidade alta e cita o nome da pessoa', () => {
    const avisos = alertasDeLimite(montar(500000)); // 125%
    const doPerfil = avisos.find((a) => a.codigo === 'limite_perfil:p1');

    expect(doPerfil.gravidade).toBe('alta');
    expect(doPerfil.mensagem).toContain('Luis');
  });

  it('coloca os avisos graves primeiro', () => {
    const avisos = alertasDeLimite(montar(500000));
    const gravidades = avisos.map((a) => a.gravidade);
    expect(gravidades).toEqual([...gravidades].sort());
  });
});

describe('estouro repetido (sugerir revisão dos percentuais)', () => {
  it('detecta três meses seguidos no vermelho', () => {
    const historico = [
      { competencia: '2026-06', estourou: true },
      { competencia: '2026-07', estourou: true },
      { competencia: '2026-08', estourou: true },
    ];

    expect(estourouSeguidamente(historico)).toBe(true);
  });

  it('não acusa quando um mês no meio ficou dentro', () => {
    const historico = [
      { competencia: '2026-06', estourou: true },
      { competencia: '2026-07', estourou: false },
      { competencia: '2026-08', estourou: true },
    ];

    expect(estourouSeguidamente(historico)).toBe(false);
  });

  it('olha apenas os meses mais recentes', () => {
    const historico = [
      { competencia: '2026-05', estourou: false },
      { competencia: '2026-06', estourou: true },
      { competencia: '2026-07', estourou: true },
      { competencia: '2026-08', estourou: true },
    ];

    expect(estourouSeguidamente(historico)).toBe(true);
  });

  it('não acusa com histórico curto demais', () => {
    expect(estourouSeguidamente([{ competencia: '2026-08', estourou: true }])).toBe(false);
  });
});

// ===============================================================
// Sem configuracao
// ===============================================================

describe('antes de configurar qualquer coisa', () => {
  it('não quebra e avisa que falta configuração', () => {
    const resultado = calcularLimites({
      configuracoes: [],
      perfis: [{ id: 'p1', nome: 'Luis' }],
      lancamentos: [despesa(50000, '2026-08-10')],
      periodo: periodo('mes', '2026-08-15'),
      hoje: '2026-08-31',
    });

    expect(resultado.temConfiguracao).toBe(false);
    expect(resultado.grupo.limite).toBe(0);
    expect(resultado.grupo.gasto).toBe(50000);
    expect(resultado.grupo.semLimiteDefinido).toBe(true);
  });
});

describe('ajuste da conferência não come o limite', () => {
  it('a tarifa lançada como ajuste fica fora do limite de quem conferiu', () => {
    const resultado = calcularLimites({
      configuracoes: [
        versao('2026-08-01', { alocacao_por_perfil: [{ perfil_id: 'perfil-1', percentual: 100 }] }),
      ],
      perfis: [{ id: 'perfil-1', nome: 'Luis' }],
      lancamentos: [
        despesa(30000, '2026-08-05'),
        despesa(2500, '2026-08-31', { ajuste: true, conta_id: 'banco-1' }),
      ],
      periodo: periodo('mes', '2026-08-15'),
      hoje: '2026-08-31',
    });

    expect(resultado.porPerfil[0].gasto).toBe(30000);
  });
});

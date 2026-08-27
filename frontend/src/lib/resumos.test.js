import { describe, expect, it } from 'vitest';

import { periodo } from './datas.js';
import {
  heatmapAnual,
  historicoMensal,
  resumoComComparativo,
  resumoDoPeriodo,
  serieMensal,
  variacao,
} from './resumos.js';

// ---------------------------------------------------------------
// Cenario base
// ---------------------------------------------------------------

const categorias = [
  { id: 'mercado', nome: 'Mercado', icone: '🛒', cor: '#3f9d6d', natureza: 'essencial' },
  { id: 'aluguel', nome: 'Moradia', icone: '🏠', cor: '#4f7cac', natureza: 'essencial' },
  { id: 'restaurante', nome: 'Restaurantes', icone: '🍽️', cor: '#c47b3f', natureza: 'desejo' },
];

const perfis = [
  { id: 'p1', nome: 'Luis', avatar_cor: '#0d7a56' },
  { id: 'p2', nome: 'Ana', avatar_cor: '#2f6fb0' },
];

const configuracoes = [
  {
    id: 'v1',
    vigente_a_partir_de: '2026-01-01',
    criada_em: '2026-01-01T00:00:00.000Z',
    renda_mensal_estimada: 1000000, // R$ 10.000,00
    percentual_gasto_livre: 60, // limite de R$ 6.000,00
    regra_orcamento: '50-30-20',
    modo_divisao: 'percentual_fixo',
    alocacao_por_perfil: [
      { perfil_id: 'p1', percentual: 50 },
      { perfil_id: 'p2', percentual: 50 },
    ],
    alocacao_metas: [{ meta_id: 'reserva', percentual_da_renda: 20 }],
  },
];

let contador = 0;
function lancamento(extras) {
  contador += 1;
  return {
    id: `l${contador}`,
    tipo: 'despesa',
    perfil_id: 'p1',
    divisao: null,
    arquivado: false,
    ...extras,
  };
}

const metas = [
  {
    id: 'reserva',
    nome: 'Reserva',
    valor_alvo: 2400000,
    valor_acumulado: 400000,
    historico_aportes: [
      { data: '2026-08-05', valor: 200000, perfil_id: 'p1' },
      { data: '2026-07-05', valor: 200000, perfil_id: 'p1' },
    ],
  },
];

const lancamentos = [
  // ---- Agosto ----
  lancamento({ valor: 500000, data: '2026-08-01', tipo: 'receita', categoria_id: null }),
  lancamento({ valor: 500000, data: '2026-08-01', tipo: 'receita', perfil_id: 'p2' }),
  // Aluguel e mercado rachados no meio entre as duas pessoas.
  lancamento({
    valor: 180000,
    data: '2026-08-02',
    categoria_id: 'aluguel',
    divisao: [
      { perfil_id: 'p1', valor: 90000 },
      { perfil_id: 'p2', valor: 90000 },
    ],
  }),
  lancamento({
    valor: 90000,
    data: '2026-08-10',
    categoria_id: 'mercado',
    divisao: [
      { perfil_id: 'p1', valor: 45000 },
      { perfil_id: 'p2', valor: 45000 },
    ],
  }),
  lancamento({ valor: 40000, data: '2026-08-15', categoria_id: 'restaurante' }),
  lancamento({ valor: 30000, data: '2026-08-20', categoria_id: 'restaurante', perfil_id: 'p2' }),
  // ---- Julho (para o comparativo) ----
  lancamento({ valor: 400000, data: '2026-07-01', tipo: 'receita' }),
  lancamento({
    valor: 180000,
    data: '2026-07-02',
    categoria_id: 'aluguel',
    divisao: [
      { perfil_id: 'p1', valor: 90000 },
      { perfil_id: 'p2', valor: 90000 },
    ],
  }),
  lancamento({ valor: 20000, data: '2026-07-15', categoria_id: 'restaurante' }),
];

const entrada = { lancamentos, categorias, perfis, metas, configuracoes, hoje: '2026-09-01' };

// ===============================================================
// Os numeros do topo
// ===============================================================

describe('resumo do período', () => {
  const agosto = resumoDoPeriodo({ ...entrada, periodo: periodo('mes', '2026-08-15') });

  it('soma ganho, gasto e guardado', () => {
    expect(agosto.totalGanho).toBe(1000000);
    expect(agosto.totalGasto).toBe(340000);
    expect(agosto.totalGuardado).toBe(200000);
  });

  it('a sobra desconta o que foi gasto E o que foi guardado', () => {
    // Guardar não é sobrar: o dinheiro da meta já tem dono.
    expect(agosto.sobra).toBe(1000000 - 340000 - 200000);
  });

  it('conta apenas os aportes feitos dentro do período', () => {
    // O aporte de julho não pode aparecer em agosto.
    expect(agosto.totalGuardado).toBe(200000);
  });

  it('ignora lançamentos de outros meses', () => {
    expect(agosto.quantidadeDeLancamentos).toBe(6);
  });

  it('ignora lançamentos arquivados', () => {
    const comArquivado = [
      ...lancamentos,
      lancamento({ valor: 999999, data: '2026-08-10', categoria_id: 'mercado', arquivado: true }),
    ];

    const resumo = resumoDoPeriodo({
      ...entrada,
      lancamentos: comArquivado,
      periodo: periodo('mes', '2026-08-15'),
    });

    expect(resumo.totalGasto).toBe(340000);
  });
});

// ===============================================================
// Quebras
// ===============================================================

describe('gasto por categoria', () => {
  const agosto = resumoDoPeriodo({ ...entrada, periodo: periodo('mes', '2026-08-15') });

  it('ordena da maior para a menor', () => {
    expect(agosto.porCategoria.map((c) => c.categoria_id)).toEqual([
      'aluguel',
      'mercado',
      'restaurante',
    ]);
  });

  it('soma os lançamentos da mesma categoria', () => {
    const restaurante = agosto.porCategoria.find((c) => c.categoria_id === 'restaurante');
    expect(restaurante.total).toBe(70000);
    expect(restaurante.quantidade).toBe(2);
  });

  it('traz nome, ícone e cor para o gráfico', () => {
    const aluguel = agosto.porCategoria.find((c) => c.categoria_id === 'aluguel');
    expect(aluguel).toMatchObject({ nome: 'Moradia', icone: '🏠', cor: '#4f7cac' });
  });

  it('os percentuais somam 100', () => {
    const soma = agosto.porCategoria.reduce((s, c) => s + c.percentual, 0);
    expect(soma).toBeCloseTo(100, 5);
  });

  it('não quebra com categoria apagada', () => {
    const orfao = [lancamento({ valor: 1000, data: '2026-08-10', categoria_id: 'sumiu' })];
    const resumo = resumoDoPeriodo({
      ...entrada,
      lancamentos: orfao,
      periodo: periodo('mes', '2026-08-15'),
    });

    expect(resumo.porCategoria[0].nome).toBe('Sem categoria');
  });
});

describe('gasto por perfil', () => {
  const agosto = resumoDoPeriodo({ ...entrada, periodo: periodo('mes', '2026-08-15') });

  it('separa a parte do que foi dividido do que é só da pessoa', () => {
    const luis = agosto.porPerfil.find((p) => p.perfil_id === 'p1');

    // Metade do aluguel e metade do mercado.
    expect(luis.dividido).toBe(135000);
    expect(luis.proprio).toBe(40000); // restaurante
    expect(luis.total).toBe(175000);
  });

  it('a soma das pessoas bate com o total gasto do período', () => {
    const soma = agosto.porPerfil.reduce((total, p) => total + p.total, 0);
    expect(soma).toBe(agosto.totalGasto);
  });

  it('traz o nome e a cor de cada pessoa', () => {
    expect(agosto.porPerfil.find((p) => p.perfil_id === 'p2')).toMatchObject({
      nome: 'Ana',
      cor: '#2f6fb0',
    });
  });

  it('não quebra com perfil removido', () => {
    const orfao = [lancamento({ valor: 1000, data: '2026-08-10', perfil_id: 'sumiu' })];
    const resumo = resumoDoPeriodo({
      ...entrada,
      lancamentos: orfao,
      periodo: periodo('mes', '2026-08-15'),
    });

    expect(resumo.porPerfil[0].nome).toBe('Perfil removido');
  });
});

describe('gasto por natureza', () => {
  it('separa essenciais de desejos', () => {
    const agosto = resumoDoPeriodo({ ...entrada, periodo: periodo('mes', '2026-08-15') });

    expect(agosto.porNatureza.essencial.total).toBe(270000);
    expect(agosto.porNatureza.desejo.total).toBe(70000);
    expect(agosto.porNatureza.investimento.total).toBe(0);
  });
});

// ===============================================================
// Aderencia ao orcamento
// ===============================================================

describe('aderência ao orçamento', () => {
  const agosto = resumoDoPeriodo({ ...entrada, periodo: periodo('mes', '2026-08-15') });

  it('reconhece a regra configurada', () => {
    expect(agosto.aderencia.temRegra).toBe(true);
    expect(agosto.aderencia.regra).toBe('50-30-20');
  });

  it('compara com a renda, e não com o total gasto', () => {
    // Essenciais: alvo 50% de R$ 10.000,00 = R$ 5.000,00.
    const essenciais = agosto.aderencia.naturezas.find((n) => n.natureza === 'essencial');

    expect(essenciais.alvoValor).toBe(500000);
    expect(essenciais.gasto).toBe(270000);
    expect(essenciais.estourou).toBe(false);
  });

  it('acusa a natureza que estourou o alvo', () => {
    // Desejos: alvo 30% = R$ 3.000,00. Vamos gastar R$ 4.000,00.
    const gastador = [
      ...lancamentos,
      lancamento({ valor: 400000, data: '2026-08-25', categoria_id: 'restaurante' }),
    ];

    const resumo = resumoDoPeriodo({
      ...entrada,
      lancamentos: gastador,
      periodo: periodo('mes', '2026-08-15'),
    });

    const estouradas = resumo.aderencia.naturezasEstouradas.map((n) => n.natureza);
    expect(estouradas).toContain('desejo');
  });

  it('diz se ficou dentro do limite do grupo', () => {
    expect(agosto.aderencia.dentroDoLimite).toBe(true);
    expect(agosto.aderencia.estourouPor).toBe(0);
  });

  it('mostra em quanto estourou', () => {
    // Limite de R$ 6.000,00; vamos gastar R$ 6.500,00.
    const gastador = [
      ...lancamentos,
      lancamento({ valor: 610000, data: '2026-08-25', categoria_id: 'restaurante' }),
    ];

    const resumo = resumoDoPeriodo({
      ...entrada,
      lancamentos: gastador,
      periodo: periodo('mes', '2026-08-15'),
    });

    expect(resumo.aderencia.dentroDoLimite).toBe(false);
    expect(resumo.aderencia.estourouPor).toBe(350000);
  });

  it('lista as três categorias que mais pesaram', () => {
    expect(agosto.aderencia.categoriasQueMaisPesaram).toHaveLength(3);
    expect(agosto.aderencia.categoriasQueMaisPesaram[0].categoria_id).toBe('aluguel');
  });

  it('funciona com regra personalizada, sem alvos por natureza', () => {
    const personalizada = [{ ...configuracoes[0], regra_orcamento: 'personalizada' }];
    const resumo = resumoDoPeriodo({
      ...entrada,
      configuracoes: personalizada,
      periodo: periodo('mes', '2026-08-15'),
    });

    expect(resumo.aderencia.temRegra).toBe(false);
    expect(resumo.aderencia.categoriasQueMaisPesaram.length).toBeGreaterThan(0);
  });
});

// ===============================================================
// Comparativo
// ===============================================================

describe('variação entre períodos', () => {
  it('calcula diferença, percentual e direção', () => {
    expect(variacao(120, 100)).toMatchObject({
      diferenca: 20,
      percentual: 20,
      direcao: 'subiu',
    });

    expect(variacao(80, 100)).toMatchObject({ diferenca: -20, direcao: 'desceu' });
    expect(variacao(100, 100)).toMatchObject({ diferenca: 0, direcao: 'igual' });
  });

  it('não inventa percentual quando o período anterior foi zero', () => {
    // "Aumentou infinito por cento" não é informação.
    expect(variacao(100, 0).percentual).toBeNull();
    expect(variacao(100, 0).direcao).toBe('subiu');
  });

  it('trata base negativa sem inverter o sinal', () => {
    // Saldo que era -100 e virou -50: melhorou.
    expect(variacao(-50, -100)).toMatchObject({ diferenca: 50, percentual: 50 });
  });
});

describe('resumo com comparativo', () => {
  const agosto = resumoComComparativo({ ...entrada, periodo: periodo('mes', '2026-08-15') });

  it('compara com o período imediatamente anterior', () => {
    expect(agosto.anterior.periodo.inicio).toBe('2026-07-01');
    expect(agosto.anterior.totalGasto).toBe(200000);
  });

  it('calcula a variação do gasto', () => {
    // R$ 2.000,00 -> R$ 3.400,00
    expect(agosto.comparativo.gasto).toMatchObject({ diferenca: 140000, direcao: 'subiu' });
    expect(agosto.comparativo.gasto.percentual).toBe(70);
  });

  it('compara categoria a categoria, ordenando pela maior mudança', () => {
    const mercado = agosto.comparativo.porCategoria.find((c) => c.categoria_id === 'mercado');
    // Não existia em julho.
    expect(mercado.anterior).toBe(0);
    expect(mercado.percentual).toBeNull();

    const diferencas = agosto.comparativo.porCategoria.map((c) => Math.abs(c.diferenca));
    expect(diferencas).toEqual([...diferencas].sort((a, b) => b - a));
  });

  it('usa a configuração de cada período, não a de hoje', () => {
    // Configuração nova em setembro não pode mexer no que já
    // aconteceu em agosto e julho.
    const comMudanca = [
      ...configuracoes,
      {
        ...configuracoes[0],
        id: 'v2',
        vigente_a_partir_de: '2026-09-01',
        criada_em: '2026-09-01T00:00:00.000Z',
        renda_mensal_estimada: 5000000,
      },
    ];

    const recalculado = resumoComComparativo({
      ...entrada,
      configuracoes: comMudanca,
      periodo: periodo('mes', '2026-08-15'),
      hoje: '2026-12-01',
    });

    expect(recalculado.limites.orcamento.renda).toBe(1000000);
    expect(recalculado.totalGasto).toBe(agosto.totalGasto);
  });
});

// ===============================================================
// Series para graficos
// ===============================================================

describe('série mensal', () => {
  const serie = serieMensal(lancamentos, 2026);

  it('devolve os doze meses, mesmo os vazios', () => {
    expect(serie).toHaveLength(12);
    expect(serie[0]).toMatchObject({ competencia: '2026-01', ganho: 0, gasto: 0 });
  });

  it('coloca cada lançamento no mês certo', () => {
    expect(serie[6]).toMatchObject({ competencia: '2026-07', gasto: 200000 });
    expect(serie[7]).toMatchObject({ competencia: '2026-08', gasto: 340000 });
  });

  it('calcula o saldo do mês', () => {
    expect(serie[7].saldo).toBe(1000000 - 340000);
  });
});

describe('mapa de calor anual', () => {
  const mapa = heatmapAnual(lancamentos, 2026);

  it('devolve todos os dias do ano', () => {
    expect(mapa.dias).toHaveLength(365); // 2026 não é bissexto
    expect(mapa.dias[0].data).toBe('2026-01-01');
    expect(mapa.dias.at(-1).data).toBe('2026-12-31');
  });

  it('devolve 366 dias em ano bissexto', () => {
    expect(heatmapAnual([], 2024).dias).toHaveLength(366);
  });

  it('dia sem gasto fica no nível 0', () => {
    expect(mapa.dias.find((d) => d.data === '2026-01-05')).toMatchObject({ total: 0, nivel: 0 });
  });

  it('dia com gasto fica entre os níveis 1 e 4', () => {
    const comGasto = mapa.dias.filter((d) => d.total > 0);

    expect(comGasto.length).toBeGreaterThan(0);
    for (const dia of comGasto) {
      expect(dia.nivel).toBeGreaterThanOrEqual(1);
      expect(dia.nivel).toBeLessThanOrEqual(4);
    }
  });

  it('soma os gastos do mesmo dia', () => {
    const doisNoMesmoDia = [
      lancamento({ valor: 1000, data: '2026-03-10', categoria_id: 'mercado' }),
      lancamento({ valor: 2000, data: '2026-03-10', categoria_id: 'mercado' }),
    ];

    const resultado = heatmapAnual(doisNoMesmoDia, 2026);
    expect(resultado.dias.find((d) => d.data === '2026-03-10').total).toBe(3000);
  });

  it('um único dia caro não achata todos os outros', () => {
    // Com "porcentagem do maior", 30 dias de R$ 50,00 ao lado de
    // um dia de R$ 10.000,00 ficariam todos no nível 1 e o mapa
    // não mostraria nada. Com quartis, eles se distribuem.
    const dias = Array.from({ length: 30 }, (_, i) =>
      lancamento({ valor: 5000 + i * 100, data: `2026-04-${String(i + 1).padStart(2, '0')}` }),
    );
    dias.push(lancamento({ valor: 1000000, data: '2026-05-01' }));

    const resultado = heatmapAnual(dias, 2026);
    const niveis = new Set(resultado.dias.filter((d) => d.total > 0).map((d) => d.nivel));

    expect(niveis.size).toBeGreaterThanOrEqual(3);
  });

  it('não quebra num ano sem nenhum gasto', () => {
    const vazio = heatmapAnual([], 2026);
    expect(vazio.diasComGasto).toBe(0);
    expect(vazio.dias.every((d) => d.nivel === 0)).toBe(true);
  });
});

describe('histórico mensal', () => {
  it('devolve um resumo por competência', () => {
    const historico = historicoMensal(entrada, ['2026-07', '2026-08']);

    expect(historico).toHaveLength(2);
    expect(historico[0]).toMatchObject({ competencia: '2026-07', totalGasto: 200000 });
    expect(historico[1]).toMatchObject({ competencia: '2026-08', totalGasto: 340000 });
  });

  it('marca se o mês estourou o limite', () => {
    const historico = historicoMensal(entrada, ['2026-08']);
    expect(historico[0].estourou).toBe(false);
  });

  it('detalha o estouro por perfil', () => {
    const historico = historicoMensal(entrada, ['2026-08']);
    expect(historico[0].porPerfil).toHaveLength(2);
  });
});

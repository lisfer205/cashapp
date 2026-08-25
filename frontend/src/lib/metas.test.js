import { describe, expect, it } from 'vitest';

import {
  alertasDeMetas,
  analisarPrazo,
  aporteMensalPrevisto,
  planoDeDespesaAnual,
  progressoDaMeta,
  resumoDasMetas,
  sugerirReservaDeEmergencia,
  totalAportado,
} from './metas.js';

const config = {
  renda_mensal_estimada: 1000000, // R$ 10.000,00
  percentual_gasto_livre: 50,
  alocacao_metas: [
    { meta_id: 'viagem', percentual_da_renda: 10 }, // R$ 1.000,00/mês
    { meta_id: 'reserva', percentual_da_renda: 5 }, // R$ 500,00/mês
  ],
};

function meta(extras = {}) {
  return {
    id: 'viagem',
    nome: 'Viagem para o Chile',
    tipo: 'sonho',
    valor_alvo: 1200000, // R$ 12.000,00
    valor_acumulado: 200000, // R$ 2.000,00
    prazo_desejado: null,
    historico_aportes: [],
    concluida: false,
    ...extras,
  };
}

describe('progresso', () => {
  it('calcula acumulado, restante e percentual', () => {
    const p = progressoDaMeta(meta());

    expect(p.acumulado).toBe(200000);
    expect(p.restante).toBe(1000000);
    expect(p.percentual).toBeCloseTo(16.67, 1);
    expect(p.concluida).toBe(false);
  });

  it('marca como concluída ao bater o alvo', () => {
    expect(progressoDaMeta(meta({ valor_acumulado: 1200000 })).concluida).toBe(true);
    expect(progressoDaMeta(meta({ valor_acumulado: 1500000 })).concluida).toBe(true);
  });

  it('não deixa o restante ficar negativo', () => {
    expect(progressoDaMeta(meta({ valor_acumulado: 1500000 })).restante).toBe(0);
  });

  it('limita a barra em 100%', () => {
    expect(progressoDaMeta(meta({ valor_acumulado: 2400000 })).percentualNaBarra).toBe(100);
  });

  it('não explode com alvo zero', () => {
    const p = progressoDaMeta(meta({ valor_alvo: 0, valor_acumulado: 0 }));
    expect(Number.isFinite(p.percentual)).toBe(true);
    expect(p.concluida).toBe(false);
  });

  it('soma o histórico de aportes', () => {
    const comAportes = meta({
      historico_aportes: [
        { data: '2026-06-01', valor: 100000, perfil_id: 'p1' },
        { data: '2026-07-01', valor: 100000, perfil_id: 'p2' },
      ],
    });

    expect(totalAportado(comAportes)).toBe(200000);
  });
});

describe('aporte mensal previsto', () => {
  it('vem do percentual da renda na configuração vigente', () => {
    expect(aporteMensalPrevisto(meta(), config)).toBe(100000); // 10% de 10.000
  });

  it('é zero para meta sem alocação', () => {
    expect(aporteMensalPrevisto(meta({ id: 'sem-alocacao' }), config)).toBe(0);
  });

  it('é zero sem configuração', () => {
    expect(aporteMensalPrevisto(meta(), null)).toBe(0);
  });
});

describe('estimativa de conclusão', () => {
  it('calcula quantos meses faltam e a data', () => {
    // Faltam R$ 10.000,00, entrando R$ 1.000,00 por mês.
    const analise = analisarPrazo(meta(), config, '2026-08-25');

    expect(analise.mesesNecessarios).toBe(10);
    expect(analise.dataEstimada).toBe('2027-06-25');
  });

  it('arredonda para cima os meses (mês quebrado ainda é um mês)', () => {
    const analise = analisarPrazo(
      meta({ valor_acumulado: 200000, valor_alvo: 1250000 }),
      config,
      '2026-08-25',
    );

    // Faltam R$ 10.500,00 -> 10,5 meses -> 11.
    expect(analise.mesesNecessarios).toBe(11);
  });

  it('não inventa data quando não há aporte nenhum', () => {
    const analise = analisarPrazo(meta({ id: 'sem-alocacao' }), config, '2026-08-25');

    expect(analise.aporteMensal).toBe(0);
    expect(analise.mesesNecessarios).toBeNull();
    expect(analise.dataEstimada).toBeNull();
  });

  it('meta concluída não fica esperando aporte', () => {
    const analise = analisarPrazo(meta({ valor_acumulado: 1200000 }), config, '2026-08-25');

    expect(analise.mesesNecessarios).toBe(0);
    expect(analise.alcancavel).toBe(true);
  });
});

describe('prazo desejado', () => {
  it('confirma quando o prazo é alcançável', () => {
    // 10 meses de aporte, 12 meses de prazo.
    const analise = analisarPrazo(
      meta({ prazo_desejado: '2027-08-25' }),
      config,
      '2026-08-25',
    );

    expect(analise.alcancavel).toBe(true);
  });

  it('avisa quando o prazo NÃO é alcançável', () => {
    // 10 meses de aporte, 6 meses de prazo.
    const analise = analisarPrazo(
      meta({ prazo_desejado: '2027-02-25' }),
      config,
      '2026-08-25',
    );

    expect(analise.alcancavel).toBe(false);
    expect(analise.mesesAtePrazo).toBe(6);
  });

  it('sugere qual percentual da renda resolveria', () => {
    // R$ 10.000,00 em 6 meses = R$ 1.666,67/mês = 16,67% de R$ 10.000,00
    const analise = analisarPrazo(
      meta({ prazo_desejado: '2027-02-25' }),
      config,
      '2026-08-25',
    );

    expect(analise.aporteNecessario).toBe(166667);
    expect(analise.percentualNecessario).toBeCloseTo(16.67, 1);
  });

  it('a sugestão é sempre maior que o aporte atual quando o prazo não fecha', () => {
    const analise = analisarPrazo(
      meta({ prazo_desejado: '2027-02-25' }),
      config,
      '2026-08-25',
    );

    expect(analise.aporteNecessario).toBeGreaterThan(analise.aporteMensal);
  });

  it('trata prazo já vencido', () => {
    const analise = analisarPrazo(
      meta({ prazo_desejado: '2026-05-01' }),
      config,
      '2026-08-25',
    );

    expect(analise.alcancavel).toBe(false);
    expect(analise.aporteNecessario).toBe(1000000); // o restante, de uma vez
  });

  it('não avalia alcançabilidade quando não há prazo', () => {
    expect(analisarPrazo(meta(), config, '2026-08-25').alcancavel).toBeNull();
  });
});

describe('reserva de emergência', () => {
  const essenciais = 400000; // R$ 4.000,00/mês

  it('sugere 6 meses para CLT', () => {
    const sugestao = sugerirReservaDeEmergencia('clt', essenciais);
    expect(sugestao.meses).toBe(6);
    expect(sugestao.valorAlvo).toBe(2400000);
  });

  it('sugere 3 meses para servidor público', () => {
    // Renda praticamente garantida: colchão menor basta.
    expect(sugerirReservaDeEmergencia('servidor_publico', essenciais)).toMatchObject({
      meses: 3,
      valorAlvo: 1200000,
    });
  });

  it('sugere 12 meses para autônomo', () => {
    // Renda imprevisível: colchão maior.
    expect(sugerirReservaDeEmergencia('autonomo', essenciais)).toMatchObject({
      meses: 12,
      valorAlvo: 4800000,
    });
  });

  it('explica o porquê em português', () => {
    expect(sugerirReservaDeEmergencia('autonomo', essenciais).explicacao).toContain('12 meses');
  });

  it('cai no padrão de 6 meses para tipo desconhecido', () => {
    expect(sugerirReservaDeEmergencia('outra-coisa', essenciais).meses).toBe(6);
  });

  it('não gera alvo negativo', () => {
    expect(sugerirReservaDeEmergencia('clt', -100).valorAlvo).toBe(0);
  });
});

describe('despesa anual (IPVA, IPTU, matrícula)', () => {
  it('divide o valor pelos meses que faltam', () => {
    // R$ 2.400,00 de IPVA vencendo em 12 meses.
    const plano = planoDeDespesaAnual({
      valorAnual: 240000,
      dataDoVencimento: '2027-08-25',
      hoje: '2026-08-25',
    });

    expect(plano.mesesAte).toBe(12);
    expect(plano.valorMensal).toBe(20000);
  });

  it('arredonda para cima, para nunca faltar na hora do boleto', () => {
    // R$ 1.000,00 em 3 meses = R$ 333,33 e uma sobra de 1 centavo.
    const plano = planoDeDespesaAnual({
      valorAnual: 100000,
      dataDoVencimento: '2026-11-25',
      hoje: '2026-08-25',
    });

    expect(plano.valorMensal).toBe(33334);
    expect(plano.valorMensal * 3).toBeGreaterThanOrEqual(100000);
  });

  it('considera o que já foi guardado', () => {
    const plano = planoDeDespesaAnual({
      valorAnual: 240000,
      jaGuardado: 120000,
      dataDoVencimento: '2027-08-25',
      hoje: '2026-08-25',
    });

    expect(plano.restante).toBe(120000);
    expect(plano.valorMensal).toBe(10000);
  });

  it('marca como atrasado quando o prazo já passou', () => {
    const plano = planoDeDespesaAnual({
      valorAnual: 240000,
      dataDoVencimento: '2026-05-01',
      hoje: '2026-08-25',
    });

    expect(plano.atrasado).toBe(true);
    // Sem dividir por zero nem por número negativo.
    expect(plano.valorMensal).toBe(240000);
  });

  it('mostra também a parcela de referência em 12 vezes', () => {
    const plano = planoDeDespesaAnual({
      valorAnual: 240000,
      dataDoVencimento: '2027-08-25',
      hoje: '2026-08-25',
    });

    expect(plano.valorMensalEmDozeVezes).toBe(20000);
  });
});

describe('resumo geral', () => {
  const metas = [
    meta({ id: 'viagem', prazo_desejado: '2027-02-25' }), // não alcançável
    meta({ id: 'reserva', nome: 'Reserva', valor_alvo: 500000, valor_acumulado: 500000, concluida: true }),
  ];

  it('separa ativas de concluídas', () => {
    const resumo = resumoDasMetas(metas, config, '2026-08-25');

    expect(resumo.quantidadeAtiva).toBe(1);
    expect(resumo.quantidadeConcluida).toBe(1);
  });

  it('soma o aporte mensal de todas as metas', () => {
    // 10% + 5% de R$ 10.000,00
    expect(resumoDasMetas(metas, config, '2026-08-25').aporteMensalTotal).toBe(150000);
  });

  it('lista as metas que não vão bater o prazo', () => {
    const resumo = resumoDasMetas(metas, config, '2026-08-25');

    expect(resumo.emRisco).toHaveLength(1);
    expect(resumo.emRisco[0].meta.id).toBe('viagem');
  });

  it('gera um alerta com a sugestão de percentual', () => {
    const avisos = alertasDeMetas(metas, config, '2026-08-25');

    expect(avisos).toHaveLength(1);
    expect(avisos[0].mensagem).toContain('Viagem para o Chile');
    expect(avisos[0].mensagem).toContain('16,67%');
  });

  it('ignora metas arquivadas', () => {
    const comArquivada = [...metas, meta({ id: 'antiga', arquivada: true })];
    expect(resumoDasMetas(comArquivada, config, '2026-08-25').detalhadas).toHaveLength(2);
  });

  it('não quebra sem meta nenhuma', () => {
    expect(resumoDasMetas([], config, '2026-08-25')).toMatchObject({
      quantidadeAtiva: 0,
      totalAcumulado: 0,
    });
  });
});

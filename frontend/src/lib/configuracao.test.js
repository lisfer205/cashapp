import { describe, expect, it } from 'vitest';

import {
  compararVersoes,
  configVigenteEm,
  configuracaoInicial,
  configuracoesNoPeriodo,
  criarVersao,
  dividirIgualmente,
  dividirProporcionalmente,
  ordenarConfiguracoes,
  percentualDaMeta,
  percentualDisponivelParaMeta,
  percentualDoPerfil,
  percentualNaoAlocado,
  totalAlocadoAosPerfis,
  totalAlocadoAsMetas,
  validarConfiguracao,
  versaoComPercentualDaMeta,
} from './configuracao.js';

/** Monta uma ConfigVersion com o minimo necessario para o teste. */
function versao(vigenteAPartirDe, extras = {}) {
  return {
    id: `v-${vigenteAPartirDe}`,
    vigente_a_partir_de: vigenteAPartirDe,
    criada_em: `${vigenteAPartirDe}T12:00:00.000Z`,
    criada_por_perfil_id: 'p1',
    renda_mensal_estimada: 800000,
    percentual_gasto_livre: 40,
    regra_orcamento: '50-30-20',
    modo_divisao: 'percentual_fixo',
    alocacao_por_perfil: [],
    alocacao_metas: [],
    ...extras,
  };
}

// ===============================================================
// O cenario obrigatorio do briefing
// ===============================================================

describe('CENÁRIO OBRIGATÓRIO: perfil novo não pode reescrever o passado', () => {
  /**
   * Agosto: só existia o Perfil 1, com 100% do limite.
   * 10 de setembro: entra o Perfil 2 e passam a dividir 50/50.
   *
   * O resumo de agosto tem que continuar mostrando 100% para o
   * Perfil 1, para sempre.
   */
  const historico = [
    versao('2026-08-01', {
      alocacao_por_perfil: [{ perfil_id: 'perfil-1', percentual: 100 }],
    }),
    versao('2026-09-10', {
      criada_em: '2026-09-10T09:30:00.000Z',
      alocacao_por_perfil: [
        { perfil_id: 'perfil-1', percentual: 50 },
        { perfil_id: 'perfil-2', percentual: 50 },
      ],
    }),
  ];

  it('agosto continua com o Perfil 1 em 100%', () => {
    const config = configVigenteEm(historico, '2026-08-15');

    expect(percentualDoPerfil(config, 'perfil-1')).toBe(100);
    expect(percentualDoPerfil(config, 'perfil-2')).toBe(0);
  });

  it('o último dia de agosto ainda usa a regra antiga', () => {
    const config = configVigenteEm(historico, '2026-08-31');
    expect(percentualDoPerfil(config, 'perfil-1')).toBe(100);
  });

  it('o começo de setembro, ANTES do dia 10, ainda usa a regra antiga', () => {
    // Detalhe que passa despercebido: a mudança vale a partir do
    // dia 10, então os dias 1 a 9 de setembro seguem a regra
    // anterior. Não é "o mês inteiro de setembro".
    const config = configVigenteEm(historico, '2026-09-09');
    expect(percentualDoPerfil(config, 'perfil-1')).toBe(100);
    expect(percentualDoPerfil(config, 'perfil-2')).toBe(0);
  });

  it('a partir do dia 10 de setembro vale o 50/50', () => {
    const config = configVigenteEm(historico, '2026-09-10');

    expect(percentualDoPerfil(config, 'perfil-1')).toBe(50);
    expect(percentualDoPerfil(config, 'perfil-2')).toBe(50);
  });

  it('outubro e os meses seguintes seguem o 50/50', () => {
    for (const data of ['2026-10-01', '2026-12-31', '2027-06-15']) {
      const config = configVigenteEm(historico, data);
      expect(percentualDoPerfil(config, 'perfil-2')).toBe(50);
    }
  });

  it('nenhuma versão do histórico foi alterada no processo', () => {
    // A prova de que só acrescentamos: a versão de agosto continua
    // idêntica ao que era, com um perfil só.
    expect(historico[0].alocacao_por_perfil).toEqual([
      { perfil_id: 'perfil-1', percentual: 100 },
    ]);
    expect(historico).toHaveLength(2);
  });

  it('criar a versão de setembro não tocou na de agosto', () => {
    const lista = [versao('2026-08-01', {
      alocacao_por_perfil: [{ perfil_id: 'perfil-1', percentual: 100 }],
    })];

    const nova = criarVersao(
      lista,
      {
        alocacao_por_perfil: [
          { perfil_id: 'perfil-1', percentual: 50 },
          { perfil_id: 'perfil-2', percentual: 50 },
        ],
      },
      { vigenteAPartirDe: '2026-09-10', id: 'v2', criadaEm: '2026-09-10T09:30:00.000Z', perfilId: 'perfil-1' },
    );

    lista.push(nova);

    // Agosto intacto...
    expect(percentualDoPerfil(configVigenteEm(lista, '2026-08-20'), 'perfil-1')).toBe(100);
    // ...e setembro com a regra nova.
    expect(percentualDoPerfil(configVigenteEm(lista, '2026-09-20'), 'perfil-1')).toBe(50);
  });

  it('a versão nova herda o que não foi alterado', () => {
    const lista = [versao('2026-08-01', { renda_mensal_estimada: 950000 })];

    const nova = criarVersao(
      lista,
      { percentual_gasto_livre: 35 },
      { vigenteAPartirDe: '2026-09-10', id: 'v2', criadaEm: '2026-09-10T09:30:00.000Z' },
    );

    expect(nova.renda_mensal_estimada).toBe(950000);
    expect(nova.percentual_gasto_livre).toBe(35);
  });

  it('alterar a versão nova não contamina a antiga (cópia profunda)', () => {
    const lista = [
      versao('2026-08-01', {
        alocacao_por_perfil: [{ perfil_id: 'perfil-1', percentual: 100 }],
      }),
    ];

    const nova = criarVersao(lista, {}, {
      vigenteAPartirDe: '2026-09-10',
      id: 'v2',
      criadaEm: '2026-09-10T00:00:00.000Z',
    });

    // Mexer na cópia é o erro clássico de quem passa o array por
    // referência: alteraria o passado sem ninguém perceber.
    nova.alocacao_por_perfil[0].percentual = 42;

    expect(lista[0].alocacao_por_perfil[0].percentual).toBe(100);
  });
});

// ===============================================================
// configVigenteEm em detalhe
// ===============================================================

describe('configVigenteEm', () => {
  it('devolve null quando não existe configuração nenhuma', () => {
    expect(configVigenteEm([], '2026-08-25')).toBeNull();
    expect(configVigenteEm(null, '2026-08-25')).toBeNull();
    expect(configVigenteEm(undefined, '2026-08-25')).toBeNull();
  });

  it('devolve null para datas anteriores à primeira versão', () => {
    const historico = [versao('2026-08-01')];
    expect(configVigenteEm(historico, '2026-07-31')).toBeNull();
  });

  it('inclui o próprio dia em que a vigência começa', () => {
    const historico = [versao('2026-08-01')];
    expect(configVigenteEm(historico, '2026-08-01')).not.toBeNull();
  });

  it('ignora versões com vigência no futuro', () => {
    // Dá para agendar uma mudança (ex.: aumento de salário em
    // janeiro). Ela não pode valer antes da hora.
    const historico = [
      versao('2026-08-01', { renda_mensal_estimada: 800000 }),
      versao('2027-01-01', { renda_mensal_estimada: 1000000 }),
    ];

    expect(configVigenteEm(historico, '2026-12-31').renda_mensal_estimada).toBe(800000);
    expect(configVigenteEm(historico, '2027-01-01').renda_mensal_estimada).toBe(1000000);
  });

  it('funciona com a lista fora de ordem', () => {
    // Nunca dá para confiar que o arquivo veio ordenado.
    const historico = [
      versao('2027-01-01', { renda_mensal_estimada: 1000000 }),
      versao('2026-08-01', { renda_mensal_estimada: 800000 }),
      versao('2026-09-10', { renda_mensal_estimada: 900000 }),
    ];

    expect(configVigenteEm(historico, '2026-09-15').renda_mensal_estimada).toBe(900000);
  });

  it('com duas versões no mesmo dia, vale a criada por último', () => {
    const historico = [
      versao('2026-09-10', {
        criada_em: '2026-09-10T09:00:00.000Z',
        renda_mensal_estimada: 111,
      }),
      versao('2026-09-10', {
        criada_em: '2026-09-10T18:00:00.000Z',
        renda_mensal_estimada: 222,
      }),
    ];

    expect(configVigenteEm(historico, '2026-09-10').renda_mensal_estimada).toBe(222);
    expect(configVigenteEm(historico, '2026-11-01').renda_mensal_estimada).toBe(222);
  });

  it('não altera a lista original', () => {
    const historico = [versao('2027-01-01'), versao('2026-08-01')];
    const copia = JSON.parse(JSON.stringify(historico));

    configVigenteEm(historico, '2026-09-01');

    expect(historico).toEqual(copia);
  });
});

describe('ordenarConfiguracoes', () => {
  it('ordena por vigência e desempata pela data de criação', () => {
    const historico = [
      versao('2026-09-10', { id: 'b', criada_em: '2026-09-10T18:00:00.000Z' }),
      versao('2026-08-01', { id: 'a' }),
      versao('2026-09-10', { id: 'c', criada_em: '2026-09-10T09:00:00.000Z' }),
    ];

    expect(ordenarConfiguracoes(historico).map((c) => c.id)).toEqual(['a', 'c', 'b']);
  });

  it('não altera a lista original', () => {
    const historico = [versao('2027-01-01'), versao('2026-08-01')];
    ordenarConfiguracoes(historico);
    expect(historico[0].vigente_a_partir_de).toBe('2027-01-01');
  });
});

describe('configuracoesNoPeriodo', () => {
  const historico = [
    versao('2026-08-01', { id: 'agosto' }),
    versao('2026-09-10', { id: 'setembro' }),
    versao('2026-11-01', { id: 'novembro' }),
  ];

  it('avisa quando a regra mudou no meio do período', () => {
    const doMes = configuracoesNoPeriodo(historico, '2026-09-01', '2026-09-30');

    expect(doMes.map((c) => c.id)).toEqual(['agosto', 'setembro']);
    expect(doMes.length).toBeGreaterThan(1); // a tela mostra o aviso
  });

  it('devolve uma versão só quando nada mudou no período', () => {
    const doMes = configuracoesNoPeriodo(historico, '2026-10-01', '2026-10-31');
    expect(doMes.map((c) => c.id)).toEqual(['setembro']);
  });

  it('devolve lista vazia antes de existir qualquer configuração', () => {
    expect(configuracoesNoPeriodo(historico, '2026-06-01', '2026-06-30')).toEqual([]);
  });
});

// ===============================================================
// Validacao
// ===============================================================

describe('validarConfiguracao', () => {
  it('aceita uma configuração coerente', () => {
    const config = versao('2026-08-01', {
      percentual_gasto_livre: 60,
      alocacao_metas: [{ meta_id: 'm1', percentual_da_renda: 20 }],
      alocacao_por_perfil: [{ perfil_id: 'p1', percentual: 100 }],
    });

    expect(validarConfiguracao(config).valida).toBe(true);
  });

  it('bloqueia quando gasto livre + metas passa de 100% da renda', () => {
    const config = versao('2026-08-01', {
      percentual_gasto_livre: 70,
      alocacao_metas: [
        { meta_id: 'm1', percentual_da_renda: 20 },
        { meta_id: 'm2', percentual_da_renda: 25 },
      ],
    });

    const { valida, problemas } = validarConfiguracao(config);

    expect(valida).toBe(false);
    expect(problemas.map((p) => p.codigo)).toContain('renda_estourada');
    // A mensagem precisa dizer o número, não só "deu erro".
    expect(problemas.find((p) => p.codigo === 'renda_estourada').mensagem).toContain('115');
  });

  it('aceita exatamente 100% comprometidos', () => {
    const config = versao('2026-08-01', {
      percentual_gasto_livre: 80,
      alocacao_metas: [{ meta_id: 'm1', percentual_da_renda: 20 }],
    });

    expect(validarConfiguracao(config).valida).toBe(true);
  });

  it('não acusa erro por sujeira de arredondamento', () => {
    // 33,33 x 3 = 99,99000000000001 em ponto flutuante.
    const config = versao('2026-08-01', {
      percentual_gasto_livre: 0,
      alocacao_metas: [
        { meta_id: 'm1', percentual_da_renda: 33.33 },
        { meta_id: 'm2', percentual_da_renda: 33.33 },
        { meta_id: 'm3', percentual_da_renda: 33.34 },
      ],
    });

    expect(validarConfiguracao(config).valida).toBe(true);
  });

  it('bloqueia quando a soma dos perfis passa de 100% do limite', () => {
    const config = versao('2026-08-01', {
      alocacao_por_perfil: [
        { perfil_id: 'p1', percentual: 60 },
        { perfil_id: 'p2', percentual: 60 },
      ],
    });

    expect(validarConfiguracao(config).problemas.map((p) => p.codigo)).toContain(
      'perfis_estourados',
    );
  });

  it('recusa perfis somando menos de 100%', () => {
    // Nao existe bolso comum: 30% sem dono e limite que ninguem
    // pode gastar, e o total do mes nunca fecharia.
    const config = versao('2026-08-01', {
      alocacao_por_perfil: [
        { perfil_id: 'p1', percentual: 40 },
        { perfil_id: 'p2', percentual: 30 },
      ],
    });

    const resultado = validarConfiguracao(config);

    expect(resultado.valida).toBe(false);
    expect(resultado.problemas.some((p) => p.codigo === 'perfis_incompletos')).toBe(true);
    expect(totalAlocadoAosPerfis(config)).toBe(70);
  });

  it('aceita perfis somando exatamente 100%', () => {
    const config = versao('2026-08-01', {
      alocacao_por_perfil: [
        { perfil_id: 'p1', percentual: 60 },
        { perfil_id: 'p2', percentual: 40 },
      ],
    });

    expect(validarConfiguracao(config).valida).toBe(true);
  });

  it('grupo sem nenhuma fatia definida ainda não é erro', () => {
    // Orcamento recem-criado, antes de alguem dividir.
    const config = versao('2026-08-01', { alocacao_por_perfil: [] });

    expect(validarConfiguracao(config).valida).toBe(true);
  });

  it('recusa percentual negativo', () => {
    const config = versao('2026-08-01', {
      alocacao_por_perfil: [{ perfil_id: 'p1', percentual: -10 }],
    });

    expect(validarConfiguracao(config).problemas.map((p) => p.codigo)).toContain(
      'percentual_negativo',
    );
  });

  it('recusa renda negativa', () => {
    const config = versao('2026-08-01', { renda_mensal_estimada: -1 });
    expect(validarConfiguracao(config).problemas.map((p) => p.codigo)).toContain('renda_invalida');
  });

  it('exige renda própria de cada perfil no modo proporcional', () => {
    const config = versao('2026-08-01', {
      modo_divisao: 'proporcional_renda',
      alocacao_por_perfil: [
        { perfil_id: 'p1', percentual: 50, renda_propria: 500000 },
        { perfil_id: 'p2', percentual: 50 },
      ],
    });

    expect(validarConfiguracao(config).problemas.map((p) => p.codigo)).toContain(
      'renda_propria_faltando',
    );
  });

  it('acusa vários problemas de uma vez', () => {
    // A tela mostra tudo junto; corrigir um por vez seria tortura.
    const config = versao('2026-08-01', {
      renda_mensal_estimada: -1,
      percentual_gasto_livre: 150,
      regra_orcamento: 'inexistente',
    });

    expect(validarConfiguracao(config).problemas.length).toBeGreaterThanOrEqual(3);
  });

  it('lida com configuração ausente', () => {
    expect(validarConfiguracao(null).valida).toBe(false);
  });
});

// ===============================================================
// Consultas e divisao
// ===============================================================

describe('consultas', () => {
  it('soma o que foi alocado às metas', () => {
    const config = versao('2026-08-01', {
      alocacao_metas: [
        { meta_id: 'm1', percentual_da_renda: 10 },
        { meta_id: 'm2', percentual_da_renda: 5 },
      ],
    });

    expect(totalAlocadoAsMetas(config)).toBe(15);
  });

  it('calcula quanto da renda ficou sem destino', () => {
    const config = versao('2026-08-01', {
      percentual_gasto_livre: 60,
      alocacao_metas: [{ meta_id: 'm1', percentual_da_renda: 20 }],
    });

    expect(percentualNaoAlocado(config)).toBe(20);
  });

  it('considera tudo não alocado quando não há configuração', () => {
    expect(percentualNaoAlocado(null)).toBe(100);
  });

  it('devolve 0% para perfil sem alocação', () => {
    expect(percentualDoPerfil(versao('2026-08-01'), 'desconhecido')).toBe(0);
    expect(percentualDoPerfil(null, 'p1')).toBe(0);
  });
});

describe('divisão entre perfis', () => {
  it('divide igualmente somando exatamente 100', () => {
    expect(dividirIgualmente(['a', 'b'])).toEqual([
      { perfil_id: 'a', percentual: 50 },
      { perfil_id: 'b', percentual: 50 },
    ]);
  });

  it('divide entre três sem deixar sobra fantasma', () => {
    const divisao = dividirIgualmente(['a', 'b', 'c']);
    const soma = divisao.reduce((s, d) => s + d.percentual, 0);

    expect(soma).toBe(100);
    expect(divisao.map((d) => d.percentual)).toEqual([34, 33, 33]);
  });

  it('sempre soma 100, para qualquer quantidade de pessoas', () => {
    for (let quantidade = 1; quantidade <= 12; quantidade += 1) {
      const ids = Array.from({ length: quantidade }, (_, i) => `p${i}`);
      const soma = dividirIgualmente(ids).reduce((s, d) => s + d.percentual, 0);
      expect(soma).toBe(100);
    }
  });

  it('lida com lista vazia', () => {
    expect(dividirIgualmente([])).toEqual([]);
  });

  it('divide proporcionalmente à renda de cada um', () => {
    const divisao = dividirProporcionalmente([
      { perfil_id: 'a', renda_propria: 600000 },
      { perfil_id: 'b', renda_propria: 400000 },
    ]);

    expect(divisao.map((d) => d.percentual)).toEqual([60, 40]);
  });

  it('proporcional também sempre soma 100', () => {
    const divisao = dividirProporcionalmente([
      { perfil_id: 'a', renda_propria: 333333 },
      { perfil_id: 'b', renda_propria: 333333 },
      { perfil_id: 'c', renda_propria: 333334 },
    ]);

    expect(divisao.reduce((s, d) => s + d.percentual, 0)).toBe(100);
  });

  it('não quebra quando ninguém tem renda cadastrada', () => {
    const divisao = dividirProporcionalmente([
      { perfil_id: 'a', renda_propria: 0 },
      { perfil_id: 'b', renda_propria: 0 },
    ]);

    expect(divisao.map((d) => d.percentual)).toEqual([0, 0]);
  });
});

describe('compararVersoes (preview antes de salvar)', () => {
  it('lista o que muda, com nome de gente', () => {
    const anterior = versao('2026-08-01', {
      alocacao_por_perfil: [{ perfil_id: 'p1', percentual: 100 }],
    });
    const nova = versao('2026-09-10', {
      percentual_gasto_livre: 35,
      alocacao_por_perfil: [
        { perfil_id: 'p1', percentual: 50 },
        { perfil_id: 'p2', percentual: 50 },
      ],
    });

    const mudancas = compararVersoes(anterior, nova, { p1: 'Luis', p2: 'Ana' });
    const campos = mudancas.map((m) => m.campo);

    expect(campos).toContain('percentual_gasto_livre');
    expect(campos).toContain('perfil:p1');
    expect(campos).toContain('perfil:p2');

    const doLuis = mudancas.find((m) => m.campo === 'perfil:p1');
    expect(doLuis).toMatchObject({ rotulo: 'Fatia de Luis', de: 100, para: 50 });

    // A Ana não existia antes: entra saindo de 0.
    expect(mudancas.find((m) => m.campo === 'perfil:p2')).toMatchObject({ de: 0, para: 50 });
  });

  it('não lista nada quando nada mudou', () => {
    const config = versao('2026-08-01');
    expect(compararVersoes(config, { ...config })).toEqual([]);
  });

  it('funciona quando não havia configuração anterior', () => {
    const nova = versao('2026-08-01', { renda_mensal_estimada: 800000 });
    const mudancas = compararVersoes(null, nova);

    expect(mudancas.map((m) => m.campo)).toContain('renda_mensal_estimada');
    expect(mudancas.find((m) => m.campo === 'renda_mensal_estimada').de).toBe(
      configuracaoInicial().renda_mensal_estimada,
    );
  });
});

describe('percentual da meta direto no cadastro dela', () => {
  const v1 = {
    id: 'c1',
    vigente_a_partir_de: '2026-01-01',
    criada_em: '2026-01-01T10:00:00Z',
    renda_mensal_estimada: 1000000,
    percentual_gasto_livre: 60,
    regra_orcamento: '50-30-20',
    modo_divisao: 'percentual_fixo',
    alocacao_por_perfil: [
      { perfil_id: 'p1', percentual: 70 },
      { perfil_id: 'p2', percentual: 30 },
    ],
    alocacao_metas: [
      { meta_id: 'm1', percentual_da_renda: 10 },
      { meta_id: 'm2', percentual_da_renda: 5 },
    ],
  };

  it('lê o percentual de cada meta', () => {
    expect(percentualDaMeta(v1, 'm1')).toBe(10);
    expect(percentualDaMeta(v1, 'outra')).toBe(0);
    expect(percentualDaMeta(null, 'm1')).toBe(0);
  });

  it('o disponível desconta gasto livre e as outras metas, não a própria', () => {
    expect(percentualDisponivelParaMeta(v1, 'm1')).toBe(35); // 100 - 60 - 5
    expect(percentualDisponivelParaMeta(v1, 'nova')).toBe(25); // 100 - 60 - 15
    // Sem orçamento: o inicial reserva 50% para gastos.
    expect(percentualDisponivelParaMeta(null, 'nova')).toBe(50);
  });

  it('troca só a meta pedida e copia o resto da versão de hoje', () => {
    const nova = versaoComPercentualDaMeta([v1], 'm1', 20, { hoje: '2026-12-10' });

    expect(nova.vigente_a_partir_de).toBe('2026-12-10');
    expect(nova.renda_mensal_estimada).toBe(1000000);
    expect(nova.percentual_gasto_livre).toBe(60);
    expect(nova.alocacao_por_perfil).toEqual(v1.alocacao_por_perfil);
    expect(nova.alocacao_metas).toEqual([
      { meta_id: 'm2', percentual_da_renda: 5 },
      { meta_id: 'm1', percentual_da_renda: 20 },
    ]);
    expect(validarConfiguracao(nova).valida).toBe(true);
    // A versão antiga continua igual: o passado não muda.
    expect(v1.alocacao_metas[0].percentual_da_renda).toBe(10);
  });

  it('zero tira a meta da divisão', () => {
    const nova = versaoComPercentualDaMeta([v1], 'm1', 0, { hoje: '2026-12-10' });
    expect(nova.alocacao_metas).toEqual([{ meta_id: 'm2', percentual_da_renda: 5 }]);
  });

  it('sem orçamento ainda, nasce válido e dividido igualmente', () => {
    const nova = versaoComPercentualDaMeta([], 'm1', 10, {
      hoje: '2026-12-10',
      renda: 500000,
      perfisIds: ['p1', 'p2'],
    });

    expect(nova.renda_mensal_estimada).toBe(500000);
    expect(nova.alocacao_por_perfil.map((a) => a.percentual)).toEqual([50, 50]);
    expect(validarConfiguracao(nova).valida).toBe(true);
  });
});

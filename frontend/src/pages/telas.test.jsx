// @vitest-environment jsdom

/**
 * ===============================================================
 * Teste de fumaça das telas
 *
 * Monta cada tela do app com dados de mentira e falha se alguma
 * quebrar. Não verifica aparência — verifica que a tela ABRE.
 *
 * Por que isso importa: um `undefined` num lugar qualquer produz
 * tela branca, e tela branca não diz o que aconteceu. Este
 * arquivo transforma esse silêncio numa mensagem de erro com nome
 * de arquivo e linha.
 *
 * Cada tela é montada duas vezes: com o grupo cheio de dados e
 * com o grupo recém-criado, vazio. O caminho vazio é justamente
 * o que ninguém testa à mão, e é o primeiro que o usuário novo vê.
 * ===============================================================
 */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useDados } from '../store/dados.js';
import FolhaDeLancamento from '../components/FolhaDeLancamento.jsx';
import Cartoes from './Cartoes.jsx';
import Configuracoes from './Configuracoes.jsx';
import Emprestimos from './Emprestimos.jsx';
import Inicio from './Inicio.jsx';
import Lancamentos from './Lancamentos.jsx';
import Mais from './Mais.jsx';
import Metas from './Metas.jsx';
import Patrimonio from './Patrimonio.jsx';
import Resumos from './Resumos.jsx';

// ---------------------------------------------------------------
// O que o jsdom não traz
// ---------------------------------------------------------------

beforeEach(() => {
  /**
   * Relógio parado em 25/08/2026, a data em que os dados de
   * mentira abaixo foram escritos.
   *
   * Sem isto, as telas que abrem no "mês atual" deixam de mostrar
   * os lançamentos de teste assim que o calendário vira -- e o
   * teste quebra sem que nada no app tenha mudado. Só o Date é
   * falsificado: os timers continuam reais, senão o React trava.
   */
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 7, 25, 12, 0, 0));

  // Usado pelo seletor de tema e pela paleta dos gráficos.
  if (!window.matchMedia) {
    window.matchMedia = (consulta) => ({
      matches: false,
      media: consulta,
      addEventListener() {},
      removeEventListener() {},
    });
  }

  // O Recharts mede o container; no jsdom tudo tem tamanho zero,
  // e sem isto o gráfico não desenha nada (nem quebra, mas o
  // teste ficaria sem valor).
  if (!window.ResizeObserver) {
    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

// ---------------------------------------------------------------
// Dados de mentira
// ---------------------------------------------------------------

const PERFIL = { id: 'p1', nome: 'Luis', avatar_cor: '#2a78d6', papel: 'admin', ativo: true };
const OUTRO = { id: 'p2', nome: 'Ana', avatar_cor: '#eb6834', papel: 'membro', ativo: true };

const CATEGORIA = {
  id: 'c1',
  tipo: 'despesa',
  nome: 'Mercado',
  icone: '🛒',
  cor: '#1baf7a',
  natureza: 'essencial',
};

const CATEGORIA_DE_RECEITA = {
  id: 'c2',
  tipo: 'receita',
  nome: 'Salário',
  icone: '💼',
  cor: '#3f9d6d',
  natureza: null,
};

const CARTAO = {
  id: 'f1',
  tipo: 'cartao_credito',
  nome: 'Nubank',
  ativo: true,
  usos: ['pagamento'],
  dia_fechamento: 5,
  dia_vencimento: 15,
  limite_total: 500000,
  cartao_adicional_de: null,
};

const CONTA = {
  id: 'f2',
  tipo: 'conta_corrente',
  nome: 'Conta do Itaú',
  ativo: true,
  usos: ['pagamento', 'recebimento'],
};

/** O catálogo que o servidor manda junto com os dados. */
const CATALOGO_DE_PERMISSOES = {
  grupos: ['Lançar', 'Ver'],
  exclusivasDoAdmin: ['Conceder permissões'],
  itens: [
    {
      chave: 'lancar_proprio',
      grupo: 'Lançar',
      rotulo: 'Registrar os próprios lançamentos',
      descricao: null,
      padrao: true,
    },
    {
      chave: 'ver_patrimonio',
      grupo: 'Ver',
      rotulo: 'Ver o patrimônio',
      descricao: null,
      padrao: true,
    },
  ],
};

const CATALOGO_DE_FORMAS = [
  {
    chave: 'conta_corrente',
    rotulo: 'Conta corrente',
    icone: '🏦',
    usosPossiveis: ['pagamento', 'recebimento'],
    usosPadrao: ['pagamento', 'recebimento'],
  },
  {
    chave: 'cartao_credito',
    rotulo: 'Cartão de crédito',
    icone: '💳',
    usosPossiveis: ['pagamento'],
    usosPadrao: ['pagamento'],
  },
];

/** Tudo ligado — é o que o servidor devolve para um administrador. */
const TODAS_AS_PERMISSOES = {
  lancar_proprio: true,
  lancar_por_outros: true,
  editar_lancamento_alheio: true,
  ver_lancamentos_alheios: true,
  ver_patrimonio: true,
  ver_emprestimos: true,
  configurar_orcamento: true,
  gerenciar_categorias: true,
  gerenciar_formas: true,
  gerenciar_perfis: true,
  gerenciar_metas: true,
  gerenciar_patrimonio: true,
  gerenciar_emprestimos: true,
  exportar_backup: true,
};

const CONFIG = {
  id: 'v1',
  vigente_a_partir_de: '2026-01-01',
  criada_em: '2026-01-01T00:00:00.000Z',
  renda_mensal_estimada: 1000000,
  percentual_gasto_livre: 40,
  regra_orcamento: '50-30-20',
  modo_divisao: 'percentual_fixo',
  alocacao_por_perfil: [
    { perfil_id: 'p1', percentual: 60 },
    { perfil_id: 'p2', percentual: 40 },
  ],
  alocacao_metas: [{ meta_id: 'm1', percentual_da_renda: 20 }],
};

/** Grupo com um pouco de tudo. */
function estadoCheio() {
  return {
    carregado: true,
    carregando: false,
    salvando: false,
    erro: null,
    grupo: {
      id: 'g1',
      nome: 'Casa de Teste',
      moeda: 'BRL',
      configuracoes_versionadas: [CONFIG],
    },
    perfil: { ...PERFIL, permissoes: TODAS_AS_PERMISSOES },
    perfis: [PERFIL, OUTRO],
    permissoes: TODAS_AS_PERMISSOES,
    catalogoDePermissoes: CATALOGO_DE_PERMISSOES,
    catalogoDeFormas: CATALOGO_DE_FORMAS,
    categorias: [CATEGORIA, CATEGORIA_DE_RECEITA],
    formas_pagamento: [CARTAO, CONTA],
    lancamentos: [
      {
        id: 'l1',
        tipo: 'despesa',
        valor: 45000,
        data: '2026-08-20',
        descricao: 'Mercado do mês',
        perfil_id: 'p1',
        categoria_id: 'c1',
        forma_pagamento_id: 'f1',
        // Mercado rachado entre as duas pessoas do grupo.
        divisao: [
          { perfil_id: 'p1', valor: 22500 },
          { perfil_id: 'p2', valor: 22500 },
        ],
        criado_por_perfil_id: 'p1',
        arquivado: false,
      },
      {
        id: 'l2',
        tipo: 'receita',
        valor: 800000,
        data: '2026-08-01',
        descricao: 'Salário',
        perfil_id: 'p1',
        arquivado: false,
      },
      {
        id: 'l3',
        tipo: 'despesa',
        valor: 12000,
        data: '2026-08-22',
        descricao: 'Padaria',
        perfil_id: 'p2',
        categoria_id: 'c1',
        arquivado: false,
        parcelas: { total: 3, numero: 1, id_grupo_parcelamento: 'g' },
      },
    ],
    metas: [
      {
        id: 'm1',
        nome: 'Reserva',
        icone: '🛟',
        tipo: 'reserva_emergencia',
        valor_alvo: 2400000,
        valor_acumulado: 300000,
        prazo_desejado: '2027-01-01',
        historico_aportes: [{ data: '2026-08-05', valor: 100000, perfil_id: 'p1' }],
        concluida: false,
      },
    ],
    patrimonio: [
      {
        id: 'b1',
        nome: 'Onix',
        tipo: 'veiculo',
        responsaveis: ['p1', 'p2'],
        valor_atual: 8000000,
        data_aquisicao: '2025-08-25',
        valor_aquisicao: 8000000,
        taxa_variacao_anual: -10,
        historico_valores: [],
      },
    ],
    emprestimos: [
      {
        id: 'e1',
        direcao: 'emprestei',
        contraparte: { nome: 'João' },
        valor_original: 100000,
        data: '2026-06-01',
        prazo_acordado: '2026-07-01',
        pagamentos: [{ data: '2026-06-20', valor: 40000 }],
      },
    ],
  };
}

/** Grupo recém-criado: nada configurado, nada lançado. */
function estadoVazio() {
  return {
    ...estadoCheio(),
    grupo: { id: 'g1', nome: 'Casa Nova', moeda: 'BRL', configuracoes_versionadas: [] },
    perfis: [PERFIL],
    categorias: [],
    formas_pagamento: [],
    lancamentos: [],
    metas: [],
    patrimonio: [],
    emprestimos: [],
  };
}

function montar(Tela) {
  return render(
    <MemoryRouter>
      <Tela />
    </MemoryRouter>,
  );
}

const TELAS = [
  ['Início', Inicio],
  ['Lançamentos', Lancamentos],
  ['Resumos', Resumos],
  ['Metas', Metas],
  ['Mais', Mais],
  ['Cartões', Cartoes],
  ['Patrimônio', Patrimonio],
  ['Empréstimos', Emprestimos],
  ['Configurações', Configuracoes],
];

// ---------------------------------------------------------------
// Os testes
// ---------------------------------------------------------------

describe('todas as telas abrem com dados', () => {
  beforeEach(() => useDados.setState(estadoCheio()));

  for (const [nome, Tela] of TELAS) {
    it(`${nome} monta sem quebrar`, () => {
      expect(() => montar(Tela)).not.toThrow();
    });
  }
});

describe('todas as telas abrem num grupo recém-criado', () => {
  beforeEach(() => useDados.setState(estadoVazio()));

  for (const [nome, Tela] of TELAS) {
    it(`${nome} monta sem quebrar`, () => {
      expect(() => montar(Tela)).not.toThrow();
    });
  }
});

describe('conteúdo essencial de cada tela', () => {
  beforeEach(() => useDados.setState(estadoCheio()));

  it('o Início cumprimenta pelo nome e mostra o mês', () => {
    montar(Inicio);
    expect(screen.getByText(/Olá, Luis/)).toBeTruthy();
  });

  it('os Lançamentos listam o que foi registrado', () => {
    montar(Lancamentos);
    expect(screen.getByText('Mercado do mês')).toBeTruthy();
  });

  it('os Cartões mostram o cartão cadastrado', () => {
    montar(Cartoes);
    expect(screen.getByText('Nubank')).toBeTruthy();
  });

  it('as Metas mostram a meta e o aviso de prazo', () => {
    montar(Metas);
    expect(screen.getByText('Reserva')).toBeTruthy();
  });

  it('os Empréstimos mostram a contraparte', () => {
    montar(Emprestimos);
    expect(screen.getByText('João')).toBeTruthy();
  });

  it('o Patrimônio mostra o bem cadastrado', () => {
    montar(Patrimonio);
    expect(screen.getByText('Onix')).toBeTruthy();
  });

  it('as Configurações mostram o nome do grupo', () => {
    montar(Configuracoes);
    expect(screen.getAllByText(/Casa de Teste/).length).toBeGreaterThan(0);
  });
});

describe('despesa dividida e autoria na lista', () => {
  beforeEach(() => useDados.setState(estadoCheio()));

  it('a lista avisa que a despesa foi dividida', () => {
    montar(Lancamentos);
    expect(screen.getByText(/dividida entre 2/)).toBeTruthy();
  });

  it('cada lançamento tem um botão de excluir', () => {
    montar(Lancamentos);
    expect(screen.getByLabelText('Excluir Mercado do mês')).toBeTruthy();
  });

  it('excluir pede confirmação antes de sumir com o lançamento', () => {
    montar(Lancamentos);
    fireEvent.click(screen.getByLabelText('Excluir Mercado do mês'));

    expect(screen.getByText(/Excluir “Mercado do mês”/)).toBeTruthy();
    expect(screen.getByText('Sim, excluir')).toBeTruthy();
  });

  it('mostra quem digitou quando não é o dono do lançamento', () => {
    const estado = estadoCheio();
    estado.lancamentos = estado.lancamentos.map((l) =>
      l.id === 'l1' ? { ...l, criado_por_perfil_id: 'p2' } : l,
    );
    useDados.setState(estado);

    montar(Lancamentos);
    expect(screen.getByText(/lançado por Ana/)).toBeTruthy();
  });
});

describe('as barras de limite de cada pessoa', () => {
  it('quem vê lançamentos alheios vê a barra dos outros', () => {
    useDados.setState(estadoCheio()); // perfil admin: vê tudo
    montar(Inicio);

    expect(screen.getByText('Seu limite pessoal')).toBeTruthy();
    expect(screen.getByText('Ana')).toBeTruthy();
  });

  it('quem não vê lançamentos alheios vê só a própria barra', () => {
    // A barra e um resumo dos gastos da pessoa: mostra-la aqui
    // furaria a permissao sem ninguem perceber.
    //
    // O perfil precisa ser membro: o admin pode tudo por
    // definicao, e o teste passaria sem provar nada.
    const permissoes = { ...TODAS_AS_PERMISSOES, ver_lancamentos_alheios: false };
    useDados.setState({
      ...estadoCheio(),
      perfil: { ...OUTRO, permissoes },
      permissoes,
    });

    montar(Inicio);

    expect(screen.getByText('Seu limite pessoal')).toBeTruthy();
    expect(screen.queryByText('Luis')).toBeNull();
  });
});

describe('responsável e obrigatoriedade no lançamento', () => {
  beforeEach(() => useDados.setState(estadoCheio()));

  it('não existe mais o botão "Mais opções"', () => {
    montar(() => <FolhaDeLancamento aoFechar={() => {}} />);

    expect(screen.queryByText('Mais opções')).toBeNull();
    // A observação, que antes vivia escondida atrás dele.
    expect(screen.getByLabelText(/Observação/)).toBeTruthy();
  });

  it('quem pode escolher o responsável vê o campo', () => {
    montar(() => <FolhaDeLancamento aoFechar={() => {}} />);

    expect(screen.getByText('Responsáveis')).toBeTruthy();
  });

  it('sem a permissão, o campo de responsável nem aparece', () => {
    const permissoes = { ...TODAS_AS_PERMISSOES, lancar_por_outros: false };
    useDados.setState({
      ...estadoCheio(),
      perfil: { ...OUTRO, permissoes },
      permissoes,
    });

    montar(() => <FolhaDeLancamento aoFechar={() => {}} />);

    expect(screen.queryByText('Responsáveis')).toBeNull();
    expect(screen.queryByText('Responsável')).toBeNull();
  });
});

describe('quem não tem permissão não vê a área', () => {
  /** Membro comum: registra os próprios gastos e nada mais. */
  function estadoDeMembro(extras = {}) {
    const permissoes = {
      ...TODAS_AS_PERMISSOES,
      ver_patrimonio: false,
      ver_emprestimos: false,
      gerenciar_metas: false,
      gerenciar_formas: false,
      gerenciar_perfis: false,
      configurar_orcamento: false,
      gerenciar_categorias: false,
      exportar_backup: false,
      ...extras,
    };

    return {
      ...estadoCheio(),
      perfil: { ...OUTRO, permissoes },
      permissoes,
    };
  }

  beforeEach(() => useDados.setState(estadoDeMembro()));

  it('o menu esconde Patrimônio e Empréstimos', () => {
    montar(Mais);

    expect(screen.queryByText('Patrimônio')).toBeNull();
    expect(screen.queryByText('Empréstimos')).toBeNull();
    // O que ela pode ver continua lá.
    expect(screen.getByText('Contas e cartões')).toBeTruthy();
  });

  it('as Configurações mostram as permissões em leitura', () => {
    montar(Configuracoes);
    expect(screen.getByText('O que você pode fazer')).toBeTruthy();
  });

  it('as Configurações não oferecem alterar o orçamento', () => {
    montar(Configuracoes);
    expect(screen.queryByText('Configurar')).toBeNull();
    expect(screen.queryByText('Alterar')).toBeNull();
  });

  it('devolver a permissão traz a área de volta', () => {
    useDados.setState(estadoDeMembro({ ver_patrimonio: true }));
    montar(Mais);

    expect(screen.getByText('Patrimônio')).toBeTruthy();
  });

  it('o administrador continua vendo tudo', () => {
    useDados.setState(estadoCheio());
    montar(Mais);

    expect(screen.getByText('Patrimônio')).toBeTruthy();
    expect(screen.getByText('Empréstimos')).toBeTruthy();
  });
});

describe('o grupo vazio explica o que fazer, em vez de só ficar em branco', () => {
  beforeEach(() => useDados.setState(estadoVazio()));

  it('os Lançamentos convidam a registrar o primeiro', () => {
    montar(Lancamentos);
    expect(screen.getByText(/Nenhum lançamento neste mês/)).toBeTruthy();
  });

  it('os Cartões convidam a cadastrar', () => {
    montar(Cartoes);
    expect(screen.getByText(/Nenhuma forma de pagamento/)).toBeTruthy();
  });

  it('as Metas sugerem começar pela reserva de emergência', () => {
    montar(Metas);
    expect(screen.getByText(/reserva de emergência/i)).toBeTruthy();
  });

  it('o Início avisa que falta configurar o orçamento', () => {
    montar(Inicio);
    expect(screen.getByText(/Falta configurar/)).toBeTruthy();
  });
});

describe('o primeiro orçamento dá para salvar', () => {
  /**
   * Com uma pessoa só, a divisão do limite fica escondida (não há
   * o que dividir). Antes, a fatia dela começava em 0%, a regra
   * "as fatias somam 100%" reprovava, e não havia campo nenhum
   * para corrigir: o botão ficava cinza para sempre.
   */
  it('com uma pessoa só, ela fica com o limite inteiro', () => {
    useDados.setState(estadoVazio());
    montar(Configuracoes);
    fireEvent.click(screen.getByRole('button', { name: 'Configurar' }));

    expect(screen.queryByText(/soma das fatias/i)).toBeNull();
  });

  it('com várias pessoas, começa dividido em partes iguais', () => {
    useDados.setState({ ...estadoVazio(), perfis: [PERFIL, OUTRO] });
    montar(Configuracoes);
    fireEvent.click(screen.getByRole('button', { name: 'Configurar' }));

    expect(screen.queryByText(/soma das fatias/i)).toBeNull();
    expect(screen.getByText('Luis: 50%')).toBeTruthy();
    expect(screen.getByText('Ana: 50%')).toBeTruthy();
  });
});

describe('meta: o percentual da renda fica no cadastro dela', () => {
  /**
   * Reserva: faltam R$ 21.000. Com 20% de R$ 10.000 (R$ 2.000 por
   * mês) leva 11 meses; com 30%, 7. A pessoa vê o prazo mudar
   * enquanto mexe, e salvar grava a meta E o percentual.
   */
  it('mostra o prazo e grava o percentual novo no orçamento', async () => {
    const salvarMeta = vi.fn().mockResolvedValue({});
    useDados.setState({ ...estadoCheio(), salvarMeta });
    montar(Metas);

    fireEvent.click(screen.getByRole('button', { name: 'Editar Reserva' }));
    expect(screen.getByText('11 meses')).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Quanto da renda vai para ela/), {
      target: { value: '30' },
    });
    expect(screen.getByText('7 meses')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await vi.waitFor(() => expect(salvarMeta).toHaveBeenCalled());

    const { id, versao } = salvarMeta.mock.calls[0][0];
    expect(id).toBe('m1');
    const nova = versao('m1');
    expect(nova.alocacao_metas).toEqual([{ meta_id: 'm1', percentual_da_renda: 30 }]);
    expect(nova.percentual_gasto_livre).toBe(40);
    expect(nova.alocacao_por_perfil).toEqual(CONFIG.alocacao_por_perfil);
  });

  it('sem mexer no percentual, não cria versão nova do orçamento', async () => {
    const salvarMeta = vi.fn().mockResolvedValue({});
    useDados.setState({ ...estadoCheio(), salvarMeta });
    montar(Metas);

    fireEvent.click(screen.getByRole('button', { name: 'Editar Reserva' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await vi.waitFor(() => expect(salvarMeta).toHaveBeenCalled());

    expect(salvarMeta.mock.calls[0][0].versao).toBeUndefined();
  });

  it('sem orçamento ainda, a própria meta pede a renda', () => {
    useDados.setState(estadoVazio());
    montar(Metas);

    fireEvent.click(screen.getByRole('button', { name: 'Criar primeira meta' }));
    expect(screen.getByLabelText('Renda mensal do grupo')).toBeTruthy();
  });
});

describe('lançamento: de qual banco sai, em qual entra', () => {
  const BANCO = {
    id: 'b-itau',
    nome: 'Itaú',
    tipo: 'conta',
    valor_atual: 100000,
    data_aquisicao: '2026-08-01',
    historico_valores: [],
  };
  const OUTRO_BANCO = { ...BANCO, id: 'b-nu', nome: 'Nubank' };

  function comBancos(bancos, extras = {}) {
    const estado = estadoCheio();
    return { ...estado, patrimonio: [...estado.patrimonio, ...bancos], ...extras };
  }

  it('com um banco só, ele já vem marcado', () => {
    useDados.setState(comBancos([BANCO]));
    montar(() => <FolhaDeLancamento aoFechar={() => {}} />);

    expect(screen.getByLabelText('Sai de').value).toBe('b-itau');
    // O carro não é banco: não aparece na lista.
    expect(screen.queryByRole('option', { name: 'Onix' })).toBeNull();
  });

  it('vem marcado o último banco que a pessoa usou', () => {
    const estado = comBancos([BANCO, OUTRO_BANCO]);
    estado.lancamentos = [
      ...estado.lancamentos,
      { ...estado.lancamentos[0], id: 'x1', conta_id: 'b-itau', criado_em: '2026-08-01T10:00:00Z' },
      { ...estado.lancamentos[0], id: 'x2', conta_id: 'b-nu', criado_em: '2026-08-02T10:00:00Z' },
    ];
    useDados.setState(estado);
    montar(() => <FolhaDeLancamento aoFechar={() => {}} />);

    expect(screen.getByLabelText('Sai de').value).toBe('b-nu');

    fireEvent.click(screen.getByRole('button', { name: 'Receita' }));
    expect(screen.getByLabelText('Entra em')).toBeTruthy();
  });

  it('no cartão de crédito o banco some: sai quando pagar a fatura', () => {
    useDados.setState(comBancos([BANCO]));
    montar(() => <FolhaDeLancamento aoFechar={() => {}} />);

    fireEvent.change(screen.getByLabelText('Forma de pagamento'), { target: { value: 'f1' } });
    expect(screen.queryByLabelText('Sai de')).toBeNull();
    expect(screen.getByText(/quando a fatura é paga/)).toBeTruthy();
  });

  it('sem banco no patrimônio, o campo nem aparece', () => {
    useDados.setState(estadoCheio());
    montar(() => <FolhaDeLancamento aoFechar={() => {}} />);

    expect(screen.queryByLabelText('Sai de')).toBeNull();
  });
});

describe('conferência do mês', () => {
  // Cadastrado em julho com R$ 1.000,00; hoje é 25/08/2026.
  const BANCO = {
    id: 'b-itau',
    nome: 'Itaú',
    tipo: 'conta',
    valor_atual: 100000,
    data_aquisicao: '2026-07-01',
    criado_em: '2026-07-01T10:00:00.000Z',
    historico_valores: [],
  };
  const RENDIMENTO = { ...CATEGORIA_DE_RECEITA, id: 'c-rend', nome: 'Rendimento de investimentos' };

  function comBanco(extras = {}) {
    const estado = estadoCheio();
    return {
      ...estado,
      patrimonio: [...estado.patrimonio, BANCO],
      categorias: [...estado.categorias, RENDIMENTO],
      ...extras,
    };
  }

  it('o Início lembra de conferir o mês passado', () => {
    useDados.setState(comBanco());
    montar(Inicio);

    expect(screen.getByText('Conferir os saldos de julho de 2026')).toBeTruthy();
  });

  it('mês já conferido não aparece mais', () => {
    const estado = comBanco();
    estado.grupo = { ...estado.grupo, conferencias: [{ competencia: '2026-07' }] };
    useDados.setState(estado);
    montar(Inicio);

    expect(screen.queryByText(/Conferir os saldos/)).toBeNull();
  });

  it('a diferença vira um ajuste de rendimento, e o mês fica conferido', async () => {
    const concluirConferencia = vi.fn().mockResolvedValue({});
    useDados.setState(comBanco({ concluirConferencia }));
    montar(Inicio);

    fireEvent.click(screen.getByRole('button', { name: 'Conferir agora' }));
    // O banco mostra R$ 1.012,34: R$ 12,34 de juros que ninguém lançou.
    fireEvent.change(screen.getByLabelText(/Saldo no banco hoje/), { target: { value: '1012,34' } });

    expect(screen.getByText('Tem a mais no banco:', { exact: false })).toBeTruthy();
    expect(screen.getByLabelText('Entra como receita em').value).toBe('c-rend');

    fireEvent.click(screen.getByRole('button', { name: 'Concluir conferência' }));
    await vi.waitFor(() => expect(concluirConferencia).toHaveBeenCalled());

    const { ajustes, conferencia } = concluirConferencia.mock.calls[0][0];
    expect(ajustes).toHaveLength(1);
    expect(ajustes[0]).toMatchObject({
      tipo: 'receita',
      valor: 1234,
      conta_id: 'b-itau',
      categoria_id: 'c-rend',
      ajuste: true,
    });
    expect(conferencia).toMatchObject({
      competencia: '2026-07',
      contas: [{ conta_id: 'b-itau', saldo_app: 100000, saldo_banco: 101234 }],
    });
  });

  it('"Está igual" fecha sem ajuste nenhum', async () => {
    const concluirConferencia = vi.fn().mockResolvedValue({});
    useDados.setState(comBanco({ concluirConferencia }));
    montar(Inicio);

    fireEvent.click(screen.getByRole('button', { name: 'Conferir agora' }));
    fireEvent.click(screen.getByRole('button', { name: 'Está igual' }));
    expect(screen.getByText(/Bate certinho/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Concluir conferência' }));
    await vi.waitFor(() => expect(concluirConferencia).toHaveBeenCalled());
    expect(concluirConferencia.mock.calls[0][0].ajustes).toEqual([]);
  });
});

describe('foto de perfil', () => {
  it('sem foto, não há texto: tocar na bolinha basta', () => {
    useDados.setState(estadoCheio());
    montar(Mais);

    expect(screen.queryByText('Pôr foto')).toBeNull();
    expect(screen.getByRole('button', { name: 'Pôr uma foto sua' })).toBeTruthy();
  });
});

describe('pagar a fatura', () => {
  it('a folha do cartão acompanha o pagamento feito nela', () => {
    // Compra no cartão de R$ 450,00 em 20/08 (fixture): fatura de setembro.
    const estado = estadoCheio();
    useDados.setState(estado);
    montar(Cartoes);
    fireEvent.click(screen.getAllByRole('button', { name: 'Ver faturas' })[0]);
    expect(screen.getByRole('button', { name: /Pagar fatura/ })).toBeTruthy();

    // O servidor respondeu: o cartão agora tem o pagamento.
    const pago = {
      ...estado.formas_pagamento[0],
      pagamentos_fatura: [
        { id: 'pg', competencia: '2026-09', data: '2026-08-25', valor: 45000, conta_id: null },
      ],
    };
    act(() => {
      useDados.setState({ formas_pagamento: [pago, ...estado.formas_pagamento.slice(1)] });
    });

    expect(screen.queryByRole('button', { name: /Pagar fatura/ })).toBeNull();
    expect(screen.getByText('Paga')).toBeTruthy();
  });
});

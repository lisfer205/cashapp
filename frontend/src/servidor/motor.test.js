import { describe, expect, it, vi } from 'vitest';

import { ErroDaApi } from '../lib/erro.js';
import { criarArmazem } from '../nuvem/armazem.js';
import { gerarChave, importarChave } from '../nuvem/cifra.js';
import { copiaEmMemoria } from '../nuvem/copia.js';
import { criarGitHubFalso } from '../nuvem/github-falso.js';
import { criarPerfil, geradorSimples, modeloInicial, normalizarModelo } from './modelo.js';
import { criarMotor, filaEmMemoria, filaNoAparelho } from './motor.js';

/**
 * Um GitHub que pode "perder a internet" ou recusar a chave, para
 * provocar as falhas de envio.
 */
function githubInstavel(falso) {
  const controle = { falha: null };

  const embrulhado = {};
  for (const nome of ['lerPonta', 'listarArquivos', 'lerArquivo', 'gravar', 'iniciar']) {
    embrulhado[nome] = async (...args) => {
      if (controle.falha === 'sem_internet') {
        throw new ErroDaApi('Sem conexão com o GitHub.', { codigo: 'sem_conexao' });
      }
      if (controle.falha === 'token') {
        throw new ErroDaApi('O GitHub recusou a chave de acesso.', { codigo: 'token_invalido', status: 401 });
      }
      if (controle.falha === 'resposta_perdida' && nome === 'gravar') {
        // O GitHub GRAVA, mas a resposta nunca chega: a internet
        // caiu no meio, ou o app foi fechado.
        await falso.gravar(...args);
        controle.falha = null;
        throw new ErroDaApi('Sem conexão com o GitHub.', { codigo: 'sem_conexao' });
      }
      return falso[nome](...args);
    };
  }

  return { github: embrulhado, controle };
}

/** Um grupo pronto (Ana admin, Beto membro) e um jeito de abrir aparelhos. */
async function cenario() {
  const falso = criarGitHubFalso();
  const chave = await importarChave(gerarChave());
  const gerar = geradorSimples();

  const { modelo, admin } = modeloInicial({ nomeGrupo: 'Casa', moeda: 'BRL', nomePerfil: 'Ana' }, gerar);
  const beto = criarPerfil(modelo, { nome: 'Beto', papel: 'membro' }, gerar);
  modelo.formas_pagamento.push({
    id: 'conta',
    grupo_id: modelo.grupo[0].id,
    tipo: 'conta_corrente',
    nome: 'Conta',
    usos: ['pagamento', 'recebimento'],
    ativo: true,
    arquivado: false,
  });

  await criarArmazem({ github: falso, chave }).preparar(modelo);

  const categoria = modelo.categorias.find((c) => c.tipo === 'despesa');

  /** Abre um "aparelho" de alguem. */
  async function aparelho(perfil, { fila = filaEmMemoria(), copia = null, falha = null } = {}) {
    const { github, controle } = githubInstavel(falso);
    controle.falha = falha;
    const agendados = [];

    const motor = criarMotor({
      armazem: criarArmazem({ github, chave, copia }),
      perfilId: perfil.id,
      fila,
      // O tempo e nosso: nada roda sozinho, so anotamos o que
      // o motor quis agendar.
      agendar: (funcao, ms) => {
        agendados.push({ funcao, ms });
        return agendados.length;
      },
      cancelar: () => {},
    });

    await motor.iniciar();
    return { motor, controle, agendados, fila };
  }

  /** Corpo de um lancamento valido. */
  function gasto(perfil, descricao, extra = {}) {
    return {
      tipo: 'despesa',
      valor: 2500,
      data: '2026-08-20',
      descricao,
      perfil_id: perfil.id,
      categoria_id: categoria.id,
      forma_pagamento_id: 'conta',
      ...extra,
    };
  }

  /** O que o GitHub tem de verdade, lido por um aparelho novo. */
  async function noGitHub() {
    const { modelo: atual } = await criarArmazem({ github: falso, chave }).carregar();
    // Colecao vazia nao vira arquivo; a normalizacao a devolve como [].
    return normalizarModelo(atual);
  }

  return { falso, admin, beto, categoria, aparelho, gasto, noGitHub };
}

const descricoes = (dados) => dados.lancamentos.map((l) => l.descricao);

describe('salvar na hora', () => {
  it('o lançamento aparece na tela antes de chegar ao GitHub', async () => {
    const { admin, aparelho, gasto, noGitHub } = await cenario();
    const { motor } = await aparelho(admin);

    await motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, 'Padaria') });

    expect(descricoes(await motor.pedir('/api/dados'))).toEqual(['Padaria']);
    expect(motor.estado().pendentes).toBe(1);
    // O GitHub ainda nao sabe de nada.
    expect((await noGitHub()).lancamentos).toEqual([]);
  });

  it('dado inválido é recusado na hora, e nada entra na fila', async () => {
    const { admin, aparelho, gasto } = await cenario();
    const { motor } = await aparelho(admin);

    await expect(
      motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, 'Errado', { valor: 25.5 }) }),
    ).rejects.toMatchObject({ status: 400 });

    expect(motor.estado().pendentes).toBe(0);
  });

  it('a resposta traz o item criado, com o id que ele terá para sempre', async () => {
    const { admin, aparelho, gasto, noGitHub } = await cenario();
    const { motor } = await aparelho(admin);

    const { item } = await motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, 'Feira') });
    await motor.enviar();

    expect((await noGitHub()).lancamentos[0].id).toBe(item.id);
  });

  it('dois salvamentos seguidos, sem esperar: os dois ficam', async () => {
    const { admin, aparelho, gasto } = await cenario();
    const { motor } = await aparelho(admin);

    await Promise.all([
      motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, 'Um') }),
      motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, 'Dois') }),
    ]);

    expect(descricoes(await motor.pedir('/api/dados'))).toEqual(['Um', 'Dois']);
  });

  it('o que a tela recebe é cópia: mexer nela não altera os dados', async () => {
    const { admin, aparelho, gasto } = await cenario();
    const { motor } = await aparelho(admin);
    await motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, 'Original') });

    const dados = await motor.pedir('/api/dados');
    dados.lancamentos[0].descricao = 'Mexido';

    expect(descricoes(await motor.pedir('/api/dados'))).toEqual(['Original']);
  });

  it('avisa quem está ouvindo, para a tela se atualizar', async () => {
    const { admin, aparelho, gasto } = await cenario();
    const { motor } = await aparelho(admin);
    const avisos = [];
    motor.assinar((tipo) => avisos.push(tipo));

    await motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, 'X') });

    expect(avisos).toContain('dados');
    expect(avisos).toContain('envio');
  });
});

describe('enviar em segundo plano', () => {
  it('salvar agenda um envio imediato', async () => {
    const { admin, aparelho, gasto } = await cenario();
    const { motor, agendados } = await aparelho(admin);

    await motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, 'X') });

    expect(agendados.at(-1).ms).toBe(0);
  });

  it('a fila inteira vai num commit só', async () => {
    const { falso, admin, aparelho, gasto, noGitHub } = await cenario();
    const { motor } = await aparelho(admin);

    for (const nome of ['A', 'B', 'C']) {
      await motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, nome) });
    }

    const commitsAntes = falso.totalDeCommits;
    await motor.enviar();

    expect(falso.totalDeCommits).toBe(commitsAntes + 1);
    expect(descricoes(await noGitHub())).toEqual(['A', 'B', 'C']);
    expect(motor.estado().pendentes).toBe(0);
  });

  it('a mensagem do commit diz o que foi feito e por quem', async () => {
    const { falso, admin, aparelho, gasto } = await cenario();
    const { motor } = await aparelho(admin);

    await motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, 'X') });
    await motor.enviar();

    expect(falso.ultimaMensagem).toBe('Novo registro em lançamento (Ana)');
  });
});

describe('sem internet', () => {
  it('a fila espera e o erro aparece, sem perder nada', async () => {
    const { admin, aparelho, gasto } = await cenario();
    const { motor, controle } = await aparelho(admin);

    controle.falha = 'sem_internet';
    await motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, 'No elevador') });
    await motor.enviar();

    const estado = motor.estado();
    expect(estado.pendentes).toBe(1);
    expect(estado.erro).toMatchObject({ codigo: 'sem_conexao', definitivo: false });
    // E continua aparecendo na tela.
    expect(descricoes(await motor.pedir('/api/dados'))).toEqual(['No elevador']);
  });

  it('tenta de novo sozinho, esperando cada vez mais', async () => {
    const { admin, aparelho, gasto } = await cenario();
    const { motor, controle, agendados } = await aparelho(admin);

    controle.falha = 'sem_internet';
    await motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, 'X') });

    await motor.enviar();
    await motor.enviar();
    await motor.enviar();

    expect(agendados.slice(-3).map((a) => a.ms)).toEqual([2000, 5000, 15000]);
  });

  it('a internet volta e o envio agendado manda tudo', async () => {
    const { admin, aparelho, gasto, noGitHub } = await cenario();
    const { motor, controle, agendados } = await aparelho(admin);

    controle.falha = 'sem_internet';
    await motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, 'Atrasado') });
    await motor.enviar();

    controle.falha = null;
    // Roda o que o motor deixou agendado.
    agendados.at(-1).funcao();
    await motor.enviar();

    expect(motor.estado()).toMatchObject({ pendentes: 0, erro: null });
    expect(descricoes(await noGitHub())).toEqual(['Atrasado']);
  });

  it('fechar o app não perde a fila: ela sai na próxima vez que abrir', async () => {
    const { admin, aparelho, gasto, noGitHub } = await cenario();
    const guardado = new Map();
    const armazenamento = {
      getItem: (k) => guardado.get(k) ?? null,
      setItem: (k, v) => guardado.set(k, v),
      removeItem: (k) => guardado.delete(k),
    };
    const fila = filaNoAparelho('cashapp:fila:teste', armazenamento);

    const primeiraVez = await aparelho(admin, { fila });
    primeiraVez.controle.falha = 'sem_internet';
    await primeiraVez.motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, 'Guardado') });
    primeiraVez.motor.parar();

    // Abre de novo, agora com internet.
    const segundaVez = await aparelho(admin, { fila });
    expect(descricoes(await segundaVez.motor.pedir('/api/dados'))).toEqual(['Guardado']);

    await segundaVez.motor.enviar();
    expect(descricoes(await noGitHub())).toEqual(['Guardado']);
    expect(guardado.size).toBe(0);
  });

  it('o id do lançamento sobrevive a fechar e abrir o app', async () => {
    const { admin, aparelho, gasto, noGitHub } = await cenario();
    const fila = filaEmMemoria();

    const primeiraVez = await aparelho(admin, { fila });
    primeiraVez.controle.falha = 'sem_internet';
    const { item } = await primeiraVez.motor.pedir('/api/lancamentos', {
      metodo: 'POST',
      corpo: gasto(admin, 'X'),
    });

    const segundaVez = await aparelho(admin, { fila });
    await segundaVez.motor.enviar();

    expect((await noGitHub()).lancamentos[0].id).toBe(item.id);
  });
});

describe('chave recusada', () => {
  it('para de tentar sozinho e espera alguém resolver', async () => {
    const { admin, aparelho, gasto } = await cenario();
    const { motor, controle, agendados } = await aparelho(admin);

    controle.falha = 'token';
    await motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, 'X') });
    const agendadosAntes = agendados.length;
    await motor.enviar();

    expect(motor.estado().erro).toMatchObject({ codigo: 'token_invalido', definitivo: true });
    expect(agendados.length).toBe(agendadosAntes);

    // Enquanto ninguem resolver, enviar nao insiste.
    await motor.enviar();
    expect(motor.estado().pendentes).toBe(1);
  });

  it('"tentar de novo" volta a enviar depois de resolvido', async () => {
    const { admin, aparelho, gasto, noGitHub } = await cenario();
    const { motor, controle } = await aparelho(admin);

    controle.falha = 'token';
    await motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, 'X') });
    await motor.enviar();

    controle.falha = null;
    await motor.tentarDeNovo();

    expect(motor.estado()).toMatchObject({ pendentes: 0, erro: null });
    expect(descricoes(await noGitHub())).toEqual(['X']);
  });
});

describe('outra pessoa gravou antes', () => {
  it('o envio refaz a fila por cima: os dois lançamentos ficam', async () => {
    const { falso, admin, beto, aparelho, gasto, noGitHub } = await cenario();
    const celularDaAna = (await aparelho(admin)).motor;
    const celularDoBeto = (await aparelho(beto)).motor;

    await celularDaAna.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, 'Da Ana') });
    await celularDoBeto.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(beto, 'Do Beto') });

    await celularDaAna.enviar();
    await celularDoBeto.enviar();

    expect(falso.chamadas.conflitos).toBe(1);
    expect(descricoes(await noGitHub()).sort()).toEqual(['Da Ana', 'Do Beto']);
    // Ninguem perdeu nada nem foi recusado.
    expect(celularDoBeto.estado()).toMatchObject({ pendentes: 0, recusados: [] });
  });

  it('buscar novidades mostra o que os outros fizeram, mantendo o que ainda não foi enviado', async () => {
    const { admin, beto, aparelho, gasto } = await cenario();
    const ana = await aparelho(admin);
    const celularDoBeto = (await aparelho(beto)).motor;

    ana.controle.falha = 'sem_internet';
    await ana.motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, 'Da Ana, offline') });

    await celularDoBeto.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(beto, 'Do Beto') });
    await celularDoBeto.enviar();

    ana.controle.falha = null;
    await ana.motor.atualizar();

    expect(descricoes(await ana.motor.pedir('/api/dados'))).toEqual(['Do Beto', 'Da Ana, offline']);
    expect(ana.motor.estado().pendentes).toBe(1);
  });

  it('pedido que deixou de valer é recusado com o motivo, e não some calado', async () => {
    const { admin, beto, aparelho, gasto, noGitHub } = await cenario();
    const celularDaAna = (await aparelho(admin)).motor;
    const beto1 = await aparelho(beto);

    // O Beto lanca sem internet...
    beto1.controle.falha = 'sem_internet';
    await beto1.motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(beto, 'Do Beto') });

    // ...e enquanto isso a Ana tira a permissao dele de lancar.
    await celularDaAna.pedir(`/api/perfis/${beto.id}/permissoes`, {
      metodo: 'PATCH',
      corpo: { permissoes: { lancar_proprio: false } },
    });
    await celularDaAna.enviar();

    beto1.controle.falha = null;
    await beto1.motor.enviar();

    const estado = beto1.motor.estado();
    expect(estado.pendentes).toBe(0);
    expect(estado.recusados).toHaveLength(1);
    expect(estado.recusados[0].descricao).toBe('Novo registro em lançamento');
    expect(estado.recusados[0].mensagem).toMatch(/permissão/);
    expect((await noGitHub()).lancamentos).toEqual([]);

    beto1.motor.dispensarRecusados();
    expect(beto1.motor.estado().recusados).toEqual([]);
  });

  it('um pedido recusado não leva os outros do lote junto', async () => {
    const { admin, beto, aparelho, gasto, noGitHub } = await cenario();
    const celularDaAna = (await aparelho(admin)).motor;
    const beto1 = await aparelho(beto);

    const { item } = await beto1.motor.pedir('/api/lancamentos', {
      metodo: 'POST',
      corpo: gasto(beto, 'Do Beto'),
    });
    await beto1.motor.enviar();

    // Sem internet, o Beto edita o lancamento dele e cria outro.
    beto1.controle.falha = 'sem_internet';
    await beto1.motor.pedir(`/api/lancamentos/${item.id}`, {
      metodo: 'PATCH',
      corpo: gasto(beto, 'Do Beto, editado'),
    });
    await beto1.motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(beto, 'Novo do Beto') });

    // Enquanto isso, a Ana passa aquele lancamento para o nome dela.
    await celularDaAna.atualizar();
    await celularDaAna.pedir(`/api/lancamentos/${item.id}`, {
      metodo: 'PATCH',
      corpo: gasto(admin, 'Agora da Ana'),
    });
    await celularDaAna.enviar();

    // Na volta da internet, a edicao do Beto vale sobre um
    // registro que deixou de ser dele: recusada. O novo passa.
    beto1.controle.falha = null;
    await beto1.motor.enviar();

    const estado = beto1.motor.estado();
    expect(estado.recusados).toHaveLength(1);
    expect(estado.recusados[0].descricao).toBe('Edição em lançamento');
    expect(descricoes(await noGitHub())).toEqual(['Agora da Ana', 'Novo do Beto']);
  });
});

describe('importar backup espera o GitHub', () => {
  it('manda a fila antes, e só responde depois de gravado', async () => {
    const { admin, aparelho, gasto, noGitHub } = await cenario();
    const { motor } = await aparelho(admin);

    await motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, 'Antes do backup') });

    await motor.pedir('/api/backup/importar', {
      metodo: 'POST',
      corpo: {
        aplicativo: 'cashapp',
        versao: 1,
        grupo: { nome: 'Casa', moeda: 'BRL' },
        perfis: [],
        categorias: [],
        formas_pagamento: [],
        lancamentos: [{ id: 'velho', descricao: 'Do backup', data: '2025-01-01' }],
        metas: [],
        patrimonio: [],
        emprestimos: [],
      },
    });

    expect(motor.estado().pendentes).toBe(0);
    expect(descricoes(await noGitHub())).toEqual(['Do backup']);
  });

  it('sem internet, recusa na hora em vez de fingir que importou', async () => {
    const { admin, aparelho } = await cenario();
    const { motor, controle } = await aparelho(admin);

    controle.falha = 'sem_internet';
    await expect(
      motor.pedir('/api/backup/importar', { metodo: 'POST', corpo: { aplicativo: 'cashapp', versao: 1 } }),
    ).rejects.toMatchObject({ codigo: 'sem_conexao' });
  });
});

describe('abrir o app', () => {
  it('repositório não preparado dá erro claro', async () => {
    const falso = criarGitHubFalso();
    const motor = criarMotor({
      armazem: criarArmazem({ github: falso, chave: await importarChave(gerarChave()) }),
      perfilId: 'alguem',
    });

    await expect(motor.iniciar()).rejects.toMatchObject({ codigo: 'nao_preparado' });
  });

  it('perfil desativado por outra pessoa perde o acesso quando a novidade chega', async () => {
    const { admin, beto, aparelho } = await cenario();
    const celularDoBeto = (await aparelho(beto)).motor;
    const celularDaAna = (await aparelho(admin)).motor;

    await celularDaAna.pedir(`/api/perfis/${beto.id}`, { metodo: 'DELETE' });
    await celularDaAna.enviar();

    await celularDoBeto.atualizar();
    await expect(celularDoBeto.pedir('/api/dados')).rejects.toMatchObject({ status: 401 });
  });
});

describe('o GitHub gravou, mas a resposta se perdeu', () => {
  it('o lançamento não é gravado duas vezes, e a fila não trava', async () => {
    const { admin, aparelho, gasto, noGitHub } = await cenario();
    const { motor, controle } = await aparelho(admin);

    await motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, 'Padaria') });
    controle.falha = 'resposta_perdida';
    await motor.enviar();

    // Para o aparelho, nao foi: continua na fila.
    expect(motor.estado().pendentes).toBe(1);

    await motor.tentarDeNovo();

    expect(motor.estado()).toMatchObject({ pendentes: 0, erro: null, recusados: [] });
    expect(descricoes(await noGitHub())).toEqual(['Padaria']);
    expect(descricoes(await motor.pedir('/api/dados'))).toEqual(['Padaria']);
  });

  it('o aporte não soma em dobro', async () => {
    const { admin, aparelho, noGitHub } = await cenario();
    const { motor, controle } = await aparelho(admin);

    const { item: meta } = await motor.pedir('/api/metas', {
      metodo: 'POST',
      corpo: { nome: 'Viagem', valor_alvo: 500000, perfis_participantes: 'todos' },
    });
    await motor.enviar();

    await motor.pedir(`/api/metas/${meta.id}/aportes`, {
      metodo: 'POST',
      corpo: { data: '2026-08-25', valor: 50000, perfil_id: admin.id },
    });
    controle.falha = 'resposta_perdida';
    await motor.enviar();
    await motor.tentarDeNovo();

    const noRepositorio = (await noGitHub()).metas.find((m) => m.id === meta.id);
    expect(noRepositorio.valor_acumulado).toBe(50000);
    expect(noRepositorio.historico_aportes).toHaveLength(1);
    expect(motor.estado().pendentes).toBe(0);
  });
});

describe('abrir sem internet (cópia no aparelho)', () => {
  it('abre com os dados da última vez, marcados como desatualizados', async () => {
    const { admin, aparelho, gasto } = await cenario();
    const copia = copiaEmMemoria();

    // Ontem, com internet.
    const ontem = await aparelho(admin, { copia });
    await ontem.motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, 'Padaria') });
    await ontem.motor.enviar();

    // Hoje, sem internet.
    const { motor } = await aparelho(admin, { copia, falha: 'sem_internet' });

    expect(descricoes(await motor.pedir('/api/dados'))).toEqual(['Padaria']);
    await vi.waitFor(() => expect(motor.estado().desatualizado).toBe(true));
    expect(motor.estado().contato).toMatch(/^\d{4}-/);
    // Sem internet nao e erro que pede acao.
    expect(motor.estado().erro).toBeNull();
  });

  it('lança offline; quando a internet volta, chega ao GitHub e deixa de estar desatualizado', async () => {
    const { admin, aparelho, gasto, noGitHub } = await cenario();
    const copia = copiaEmMemoria();
    await aparelho(admin, { copia });

    const { motor, controle } = await aparelho(admin, { copia, falha: 'sem_internet' });
    await motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(admin, 'Feira offline') });
    await motor.enviar();
    expect(motor.estado().pendentes).toBe(1);

    controle.falha = null;
    await motor.tentarDeNovo();

    expect(motor.estado()).toMatchObject({ pendentes: 0, desatualizado: false, erro: null });
    expect(descricoes(await noGitHub())).toEqual(['Feira offline']);
  });

  it('com internet, a cópia abre na hora e as novidades chegam logo depois', async () => {
    const { admin, beto, aparelho, gasto } = await cenario();
    const copia = copiaEmMemoria();
    await aparelho(admin, { copia });

    // Beto lança enquanto o app da Ana esta fechado.
    const doBeto = await aparelho(beto);
    await doBeto.motor.pedir('/api/lancamentos', { metodo: 'POST', corpo: gasto(beto, 'Do Beto') });
    await doBeto.motor.enviar();

    const { motor } = await aparelho(admin, { copia });

    await vi.waitFor(async () => {
      expect(descricoes(await motor.pedir('/api/dados'))).toEqual(['Do Beto']);
      expect(motor.estado().desatualizado).toBe(false);
    });
  });

  it('chave de acesso recusada com a cópia aberta: aviso que pede ação, e "tentar de novo" relê', async () => {
    const { admin, aparelho } = await cenario();
    const copia = copiaEmMemoria();
    await aparelho(admin, { copia });

    const { motor, controle } = await aparelho(admin, { copia, falha: 'token' });
    await vi.waitFor(() => expect(motor.estado().erro).toMatchObject({ codigo: 'token_invalido', definitivo: true }));

    controle.falha = null;
    await motor.tentarDeNovo();
    expect(motor.estado()).toMatchObject({ erro: null, desatualizado: false });
  });
});

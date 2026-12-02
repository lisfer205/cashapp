// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from 'vitest';

import { gerarChave } from '../nuvem/cifra.js';
import {
  criarGrupo,
  espiarGrupo,
  interpretarRepositorio,
  lerConvite,
  montarConvite,
} from './acesso.js';
import { zerarGitHubSimulado } from './conectar.js';

// Os testes rodam em modo de desenvolvimento: GitHub simulado.
beforeEach(() => {
  localStorage.clear();
  zerarGitHubSimulado();
});

describe('entender o repositório colado', () => {
  it.each([
    ['luis/cashapp-dados'],
    ['https://github.com/luis/cashapp-dados'],
    ['github.com/luis/cashapp-dados'],
    ['https://github.com/luis/cashapp-dados.git'],
    ['  https://www.github.com/luis/cashapp-dados/  '],
  ])('%s', (entrada) => {
    expect(interpretarRepositorio(entrada)).toEqual({ dono: 'luis', repositorio: 'cashapp-dados' });
  });

  it.each([[''], ['cashapp-dados'], ['luis/cashapp/dados'], ['luis/cash app']])(
    'recusa "%s" com mensagem que diz o que fazer',
    (entrada) => {
      expect(() => interpretarRepositorio(entrada)).toThrow(/Cole o endereço/);
    },
  );
});

describe('o link do convite', () => {
  const configuracao = {
    modo: 'github',
    dono: 'luis',
    repositorio: 'cashapp-dados',
    token: 'github_pat_ABC123',
    chave: gerarChave(),
  };

  it('ida e volta: o que entra no link é o que sai', () => {
    const link = montarConvite(configuracao, 'perfil-1', 'https://exemplo.github.io/cashapp/');

    expect(lerConvite(link)).toEqual({
      credenciais: { ...configuracao },
      perfilId: 'perfil-1',
    });
  });

  it('as credenciais vão depois do "#", que o navegador não envia a servidor nenhum', () => {
    const link = montarConvite(configuracao, 'perfil-1', 'https://exemplo.github.io/cashapp/');
    const [antes, depois] = link.split('#');

    expect(antes).toBe('https://exemplo.github.io/cashapp/');
    expect(depois.startsWith('convite=')).toBe(true);
    // Nem o token aparece legivel no link.
    expect(link).not.toContain('github_pat_');
  });

  it('aceita o link inteiro, só a parte do "#", ou o código sozinho', () => {
    const link = montarConvite(configuracao, 'p', 'https://exemplo.github.io/');
    const codigo = link.split('convite=')[1];

    expect(lerConvite(`#convite=${codigo}`)?.perfilId).toBe('p');
    expect(lerConvite(codigo)?.perfilId).toBe('p');
    expect(lerConvite(`  ${link}\n`)?.perfilId).toBe('p');
  });

  it('lixo não vira convite', () => {
    expect(lerConvite('')).toBeNull();
    expect(lerConvite('olá, tudo bem?')).toBeNull();
    expect(lerConvite('https://exemplo.github.io/#convite=quebrado')).toBeNull();
  });
});

describe('criar o grupo e entrar nele', () => {
  const FORMULARIO = {
    repositorio: 'luis/cashapp-dados',
    token: 'github_pat_qualquer',
    nomeGrupo: 'Casa dos Barbosa',
    moeda: 'BRL',
    nomePerfil: 'Luis',
  };

  it('cria o grupo, devolve a chave para guardar, e quem tem as credenciais vê o grupo', async () => {
    const { configuracao, chave } = await criarGrupo(FORMULARIO);

    expect(chave).toBe(configuracao.chave);
    expect(configuracao.perfilId).toBeTruthy();

    const { grupo, perfis } = await espiarGrupo(configuracao);
    expect(grupo.nome).toBe('Casa dos Barbosa');
    expect(perfis).toEqual([
      expect.objectContaining({ id: configuracao.perfilId, nome: 'Luis', papel: 'admin' }),
    ]);
  });

  it('não cria por cima de um grupo que já existe', async () => {
    await criarGrupo(FORMULARIO);
    await expect(criarGrupo(FORMULARIO)).rejects.toMatchObject({ codigo: 'ja_preparado' });
  });

  it('valida os nomes antes de tocar no repositório', async () => {
    await expect(criarGrupo({ ...FORMULARIO, nomePerfil: 'L' })).rejects.toMatchObject({ status: 400 });
    // Nada foi criado: da para tentar de novo com o nome certo.
    await expect(criarGrupo(FORMULARIO)).resolves.toBeTruthy();
  });

  it('chave errada: erro claro, sem mostrar nada do grupo', async () => {
    const { configuracao } = await criarGrupo(FORMULARIO);

    await expect(espiarGrupo({ ...configuracao, chave: gerarChave() })).rejects.toMatchObject({
      codigo: 'chave_errada',
    });
  });

  it('chave com pedaço faltando: diz para conferir se copiou inteira', async () => {
    const { configuracao } = await criarGrupo(FORMULARIO);

    await expect(
      espiarGrupo({ ...configuracao, chave: configuracao.chave.slice(0, 20) }),
    ).rejects.toMatchObject({ codigo: 'chave_invalida' });
  });

  it('convite de um grupo de verdade não abre no modo de teste', async () => {
    await expect(
      espiarGrupo({ modo: 'github', dono: 'a', repositorio: 'b', token: 't', chave: gerarChave() }),
    ).rejects.toMatchObject({ codigo: 'convite_de_outro_modo' });
  });
});

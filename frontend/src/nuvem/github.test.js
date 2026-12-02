import { describe, expect, it } from 'vitest';

import { ErroDaApi } from '../lib/erro.js';
import { ErroDeConflito, criarClienteGitHub, shaDoBlob } from './github.js';

/**
 * Rede de mentira: responde conforme uma tabela "METODO caminho",
 * e anota tudo o que foi pedido.
 */
function redeFalsa(respostas) {
  const pedidos = [];

  async function buscar(url, opcoes) {
    const caminho = url.replace('https://api.github.com/repos/familia/dados', '');
    const chave = `${opcoes.method} ${caminho}`;
    pedidos.push({ chave, opcoes, corpo: opcoes.body ? JSON.parse(opcoes.body) : undefined });

    const resposta = respostas[chave];
    if (resposta === undefined) throw new Error(`Pedido inesperado: ${chave}`);
    if (resposta instanceof Error) throw resposta;

    const { status = 200, dados = {}, cabecalhos = {} } = resposta;
    return new Response(JSON.stringify(dados), { status, headers: cabecalhos });
  }

  return { buscar, pedidos };
}

function cliente(respostas) {
  const rede = redeFalsa(respostas);
  const github = criarClienteGitHub({
    dono: 'familia',
    repositorio: 'dados',
    token: 'token-de-teste',
    buscar: rede.buscar,
  });
  return { github, pedidos: rede.pedidos };
}

const REPO = { 'GET ': { dados: { default_branch: 'main' } } };

describe('impressão digital de arquivo', () => {
  it('bate com a do Git (git hash-object)', async () => {
    // echo hello | git hash-object --stdin
    expect(await shaDoBlob('hello\n')).toBe('ce013625030ba8dba906f756967f9e9ca394464a');
  });
});

describe('cliente do GitHub', () => {
  it('lê a ponta do histórico: commit e árvore', async () => {
    const { github, pedidos } = cliente({
      ...REPO,
      'GET /git/ref/heads/main': { dados: { object: { sha: 'c1' } } },
      'GET /git/commits/c1': { dados: { tree: { sha: 't1' } } },
    });

    expect(await github.lerPonta()).toEqual({ commit: 'c1', arvore: 't1' });

    // Manda o token e não usa o cache do navegador.
    expect(pedidos[1].opcoes.headers.Authorization).toBe('Bearer token-de-teste');
    expect(pedidos[1].opcoes.cache).toBe('no-store');
  });

  it('repositório vazio devolve null em vez de erro', async () => {
    const { github } = cliente({
      ...REPO,
      'GET /git/ref/heads/main': { status: 409, dados: { message: 'Git Repository is empty.' } },
    });

    expect(await github.lerPonta()).toBeNull();
  });

  it('lista só arquivos, não pastas', async () => {
    const { github } = cliente({
      'GET /git/trees/t1?recursive=1': {
        dados: {
          truncated: false,
          tree: [
            { path: 'dados', type: 'tree', sha: 'x' },
            { path: 'dados/perfis.json', type: 'blob', sha: 'b1' },
          ],
        },
      },
    });

    expect([...(await github.listarArquivos('t1'))]).toEqual([['dados/perfis.json', 'b1']]);
  });

  it('decodifica o conteúdo em base64 respeitando acentos', async () => {
    const base64 = btoa(String.fromCharCode(...new TextEncoder().encode('Conceição')));
    const { github } = cliente({
      'GET /git/blobs/b1': { dados: { encoding: 'base64', content: base64 } },
    });

    expect(await github.lerArquivo('b1')).toBe('Conceição');
  });

  it('grava: árvore, commit e avanço da ponta SEM forçar', async () => {
    const { github, pedidos } = cliente({
      ...REPO,
      'POST /git/trees': { status: 201, dados: { sha: 't2' } },
      'POST /git/commits': { status: 201, dados: { sha: 'c2' } },
      'PATCH /git/refs/heads/main': { dados: { object: { sha: 'c2' } } },
    });

    const resultado = await github.gravar({
      base: { commit: 'c1', arvore: 't1' },
      arquivos: new Map([
        ['dados/novo.json', '{}'],
        ['dados/velho.json', null],
      ]),
      mensagem: 'teste',
    });

    expect(resultado).toEqual({ commit: 'c2', arvore: 't2' });

    const arvore = pedidos.find((p) => p.chave === 'POST /git/trees').corpo;
    expect(arvore.base_tree).toBe('t1');
    expect(arvore.tree).toContainEqual({ path: 'dados/novo.json', mode: '100644', type: 'blob', content: '{}' });
    // null apaga o arquivo.
    expect(arvore.tree).toContainEqual({ path: 'dados/velho.json', mode: '100644', type: 'blob', sha: null });

    const commit = pedidos.find((p) => p.chave === 'POST /git/commits').corpo;
    expect(commit.parents).toEqual(['c1']);

    const ref = pedidos.find((p) => p.chave === 'PATCH /git/refs/heads/main').corpo;
    expect(ref).toEqual({ sha: 'c2', force: false });
  });

  it('ponta que andou no meio vira ErroDeConflito', async () => {
    const { github } = cliente({
      ...REPO,
      'POST /git/trees': { status: 201, dados: { sha: 't2' } },
      'POST /git/commits': { status: 201, dados: { sha: 'c2' } },
      'PATCH /git/refs/heads/main': { status: 422, dados: { message: 'Update is not a fast forward' } },
    });

    await expect(
      github.gravar({ base: { commit: 'c1', arvore: 't1' }, arquivos: new Map([['a', 'b']]), mensagem: 'x' }),
    ).rejects.toBeInstanceOf(ErroDeConflito);
  });

  it('primeiro commit de repositório vazio usa a API de criar arquivo', async () => {
    const { github, pedidos } = cliente({
      'PUT /contents/LEIAME.md': { status: 201, dados: {} },
    });

    await github.iniciar('LEIAME.md', 'Olá');
    const corpo = pedidos[0].corpo;
    expect(new TextDecoder().decode(Uint8Array.from(atob(corpo.content), (c) => c.charCodeAt(0)))).toBe('Olá');
  });
});

describe('erros do GitHub viram mensagens que a pessoa entende', () => {
  async function erroDe(resposta) {
    const { github } = cliente({ 'GET /git/blobs/b1': resposta });
    try {
      await github.lerArquivo('b1');
    } catch (erro) {
      return erro;
    }
    throw new Error('deveria ter falhado');
  }

  it('401: chave expirada ou revogada', async () => {
    const erro = await erroDe({ status: 401 });
    expect(erro).toBeInstanceOf(ErroDaApi);
    expect(erro.codigo).toBe('token_invalido');
  });

  it('404: sem acesso ao repositório', async () => {
    const erro = await erroDe({ status: 404 });
    expect(erro.codigo).toBe('sem_acesso_ao_repositorio');
  });

  it('403 com limite zerado: limite de acessos', async () => {
    const erro = await erroDe({ status: 403, cabecalhos: { 'x-ratelimit-remaining': '0' } });
    expect(erro.codigo).toBe('limite_github');
  });

  it('sem internet: sem_conexao', async () => {
    const erro = await erroDe(new TypeError('Failed to fetch'));
    expect(erro.codigo).toBe('sem_conexao');
  });

  it('outro erro leva o status na mensagem', async () => {
    const erro = await erroDe({ status: 500, dados: { message: 'Server Error' } });
    expect(erro.codigo).toBe('erro_github');
    expect(erro.message).toContain('500');
  });
});

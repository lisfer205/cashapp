/**
 * ===============================================================
 * Cliente do GitHub
 *
 * O "servidor" do Cashapp e um repositorio privado no GitHub.
 * Este arquivo e o unico que conversa com ele, e usa so quatro
 * operacoes do Git: ler a ponta do historico, listar os arquivos,
 * baixar um arquivo e gravar um commit.
 *
 * Por que a API de baixo nivel do Git (blobs, arvores, commits)
 * e nao a API simples de "editar arquivo":
 *
 *   1. VARIOS ARQUIVOS NUM COMMIT SO. Editar um lancamento de
 *      dezembro para janeiro mexe em dois arquivos (um por ano).
 *      Com a API simples seriam dois commits, e uma falha no meio
 *      deixaria o lancamento duplicado ou sumido.
 *
 *   2. TRAVA CONTRA GRAVACAO SIMULTANEA. Ao mover a ponta do
 *      historico pedimos "sem forcar": se outra pessoa gravou
 *      depois da versao que lemos, o GitHub recusa. Nada e
 *      sobrescrito sem querer -- quem chamou relê e tenta de novo.
 *
 *   3. CACHE PERFEITO. Todo arquivo no Git tem uma impressao
 *      digital (sha) do conteudo. Se o sha nao mudou, o arquivo
 *      nao mudou, e nao precisa baixar de novo.
 *
 * Todo erro sai como ErroDaApi, com mensagem em portugues pronta
 * para a tela -- o mesmo tipo que o app ja sabia mostrar.
 * ===============================================================
 */

import { ErroDaApi } from '../lib/erro.js';

const API = 'https://api.github.com';

/** A gravacao foi recusada porque outra pessoa gravou antes. */
export class ErroDeConflito extends Error {
  constructor() {
    super('Outra gravação aconteceu ao mesmo tempo.');
    this.name = 'ErroDeConflito';
  }
}

const codificador = new TextEncoder();
const decodificador = new TextDecoder();

/**
 * Impressao digital de um arquivo, calculada do mesmo jeito que o
 * Git calcula.
 *
 * Saber calcular aqui evita perguntar ao GitHub o sha de um
 * arquivo que acabamos de gravar -- e permite que o GitHub falso
 * dos testes produza exatamente os mesmos valores.
 *
 * @param {string} conteudo
 * @returns {Promise<string>}
 */
export async function shaDoBlob(conteudo) {
  const corpo = codificador.encode(conteudo);
  const cabecalho = codificador.encode(`blob ${corpo.length}\0`);

  const tudo = new Uint8Array(cabecalho.length + corpo.length);
  tudo.set(cabecalho, 0);
  tudo.set(corpo, cabecalho.length);

  const resumo = new Uint8Array(await crypto.subtle.digest('SHA-1', tudo));
  return [...resumo].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Base64 comum (o que a API do GitHub devolve) -> texto UTF-8. */
function base64ParaTexto(base64) {
  const binario = atob(base64.replace(/\s/g, ''));
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i += 1) bytes[i] = binario.charCodeAt(i);
  return decodificador.decode(bytes);
}

/** Texto UTF-8 -> base64 comum (o que a API do GitHub aceita). */
function textoParaBase64(texto) {
  const bytes = codificador.encode(texto);
  let binario = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binario);
}

/**
 * Cria o cliente de um repositorio.
 *
 * @param {{
 *   dono: string,
 *   repositorio: string,
 *   token: string,
 *   buscar?: typeof fetch,
 * }} opcoes
 *   "buscar" existe para os testes trocarem a rede por uma
 *   resposta programada.
 */
export function criarClienteGitHub({ dono, repositorio, token, buscar = globalThis.fetch.bind(globalThis) }) {
  const base = `${API}/repos/${encodeURIComponent(dono)}/${encodeURIComponent(repositorio)}`;

  /** O ramo principal. Descoberto na primeira chamada. */
  let ramo = null;

  /**
   * Uma chamada a API, com o tratamento de erro num lugar so.
   *
   * @param {string} caminho
   * @param {{metodo?: string, corpo?: unknown, aceitar?: number[]}} [opcoes]
   *   "aceitar" lista status de erro que quem chamou quer tratar
   *   por conta propria, em vez de virar excecao aqui.
   */
  async function chamar(caminho, { metodo = 'GET', corpo, aceitar = [] } = {}) {
    let resposta;

    try {
      resposta = await buscar(`${base}${caminho}`, {
        method: metodo,
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          ...(corpo === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
        // O GitHub manda algumas respostas com cache de 60s. Para
        // a ponta do historico isso seria desastroso: leriamos uma
        // versao velha e toda gravacao daria conflito por um
        // minuto. Nada de cache do navegador aqui -- o cache que
        // vale e o nosso, por sha.
        cache: 'no-store',
      });
    } catch {
      throw new ErroDaApi(
        'Sem conexão com o GitHub. Verifique a internet e tente de novo.',
        { codigo: 'sem_conexao' },
      );
    }

    if (aceitar.includes(resposta.status)) {
      return { status: resposta.status, dados: await resposta.json().catch(() => null) };
    }

    if (!resposta.ok) {
      throw await erroDaResposta(resposta);
    }

    return { status: resposta.status, dados: await resposta.json().catch(() => null) };
  }

  /** Descobre o nome do ramo principal (main, master...). */
  async function obterRamo() {
    if (ramo) return ramo;
    const { dados } = await chamar('');
    ramo = dados.default_branch ?? 'main';
    return ramo;
  }

  return {
    /**
     * O que o app precisa saber do repositorio antes de usa-lo.
     *
     * @returns {Promise<{privado: boolean}>}
     */
    async lerInformacoes() {
      const { dados } = await chamar('');
      ramo = dados.default_branch ?? 'main';
      return { privado: dados.private === true };
    },

    /**
     * A ponta do historico: o commit mais recente e a arvore de
     * arquivos dele.
     *
     * @returns {Promise<{commit: string, arvore: string} | null>}
     *   null quando o repositorio ainda esta vazio, sem nenhum
     *   commit -- ai e preciso chamar iniciar() antes.
     */
    async lerPonta() {
      const nome = await obterRamo();

      // 409 = repositorio vazio; 404 = o ramo ainda nao existe.
      const ref = await chamar(`/git/ref/heads/${encodeURIComponent(nome)}`, {
        aceitar: [404, 409],
      });
      if (ref.status === 404 || ref.status === 409) return null;

      const commit = ref.dados.object.sha;
      const { dados } = await chamar(`/git/commits/${commit}`);

      return { commit, arvore: dados.tree.sha };
    },

    /**
     * Todos os arquivos de uma arvore, com o sha de cada um.
     *
     * @param {string} arvore
     * @returns {Promise<Map<string, string>>}  caminho -> sha
     */
    async listarArquivos(arvore) {
      const { dados } = await chamar(`/git/trees/${arvore}?recursive=1`);

      // Acima de ~100 mil arquivos o GitHub corta a lista. Uma
      // familia nunca chega perto disso, mas se chegar, melhor um
      // erro claro do que dados faltando em silencio.
      if (dados.truncated) {
        throw new ErroDaApi('O repositório de dados ficou grande demais para ler.', {
          codigo: 'arvore_truncada',
        });
      }

      const arquivos = new Map();
      for (const item of dados.tree ?? []) {
        if (item.type === 'blob') arquivos.set(item.path, item.sha);
      }
      return arquivos;
    },

    /**
     * Baixa o conteudo de um arquivo pelo sha dele.
     *
     * @param {string} sha
     * @returns {Promise<string>}
     */
    async lerArquivo(sha) {
      const { dados } = await chamar(`/git/blobs/${sha}`);
      return dados.encoding === 'base64' ? base64ParaTexto(dados.content) : dados.content;
    },

    /**
     * Grava um commit com os arquivos alterados.
     *
     * @param {{
     *   base: {commit: string, arvore: string},
     *   arquivos: Map<string, string|null>,
     *   mensagem: string,
     * }} pedido
     *   null num arquivo quer dizer "apagar este arquivo".
     * @returns {Promise<{commit: string, arvore: string}>}
     * @throws {ErroDeConflito} se outra pessoa gravou depois de "base"
     */
    async gravar({ base, arquivos, mensagem }) {
      const nome = await obterRamo();

      const entradas = [...arquivos].map(([caminho, conteudo]) =>
        conteudo === null
          ? { path: caminho, mode: '100644', type: 'blob', sha: null }
          : { path: caminho, mode: '100644', type: 'blob', content: conteudo },
      );

      const { dados: arvore } = await chamar('/git/trees', {
        metodo: 'POST',
        corpo: { base_tree: base.arvore, tree: entradas },
      });

      const { dados: commit } = await chamar('/git/commits', {
        metodo: 'POST',
        corpo: { message: mensagem, tree: arvore.sha, parents: [base.commit] },
      });

      /**
       * O momento da verdade. "force: false" e a trava: so avanca
       * se a ponta ainda for "base". Se alguem gravou no meio, o
       * GitHub responde 422 e nada muda.
       *
       * O commit e a arvore criados acima ficam orfaos no GitHub,
       * sem fazer mal a ninguem -- o proprio Git os recolhe depois.
       */
      const ref = await chamar(`/git/refs/heads/${encodeURIComponent(nome)}`, {
        metodo: 'PATCH',
        corpo: { sha: commit.sha, force: false },
        aceitar: [409, 422],
      });

      if (ref.status === 409 || ref.status === 422) throw new ErroDeConflito();

      return { commit: commit.sha, arvore: arvore.sha };
    },

    /**
     * Cria o primeiro commit de um repositorio vazio.
     *
     * A API de baixo nivel do Git nao funciona num repositorio sem
     * nenhum commit; a de "criar arquivo" funciona. Entao o
     * primeiro arquivo entra por ela, e dali em diante e tudo pela
     * outra.
     *
     * @param {string} caminho
     * @param {string} conteudo
     */
    async iniciar(caminho, conteudo) {
      await chamar(`/contents/${caminho.split('/').map(encodeURIComponent).join('/')}`, {
        metodo: 'PUT',
        corpo: { message: 'Cashapp: início do repositório de dados', content: textoParaBase64(conteudo) },
      });
      // O ramo principal so passa a existir agora.
      ramo = null;
    },
  };
}

/**
 * Traduz um erro do GitHub para algo que a pessoa entenda e saiba
 * resolver.
 *
 * @param {Response} resposta
 */
async function erroDaResposta(resposta) {
  const dados = await resposta.json().catch(() => null);
  const restantes = resposta.headers.get('x-ratelimit-remaining');

  if (resposta.status === 401) {
    return new ErroDaApi(
      'O GitHub recusou a chave de acesso: ela expirou ou foi apagada. Quem administra o grupo cria uma nova e manda convites novos.',
      { codigo: 'token_invalido', status: 401 },
    );
  }

  if ((resposta.status === 403 || resposta.status === 429) && restantes === '0') {
    return new ErroDaApi(
      'Limite de acessos ao GitHub atingido por agora. Espere alguns minutos e tente de novo.',
      { codigo: 'limite_github', status: resposta.status },
    );
  }

  // O GitHub responde 404, e nao 403, quando a chave nao tem acesso
  // ao repositorio -- para nao revelar que ele existe. Para quem
  // usa o app, a causa provavel e a mesma: chave sem permissao.
  if (resposta.status === 403 || resposta.status === 404) {
    return new ErroDaApi(
      'Não foi possível acessar o repositório de dados. Confira o nome do repositório e se a chave de acesso tem permissão de leitura e escrita nele.',
      { codigo: 'sem_acesso_ao_repositorio', status: resposta.status },
    );
  }

  return new ErroDaApi(
    `O GitHub respondeu com erro ${resposta.status}${dados?.message ? `: ${dados.message}` : ''}.`,
    { codigo: 'erro_github', status: resposta.status },
  );
}

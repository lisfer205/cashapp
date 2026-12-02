/**
 * ===============================================================
 * GitHub falso, em memoria
 *
 * Tem exatamente a mesma cara do cliente de verdade (github.js),
 * mas guarda tudo numa variavel. Serve para duas coisas:
 *
 *   - TESTES: rodam em milissegundos, sem rede e sem token, e
 *     conseguem provocar de proposito o que no mundo real e raro
 *     -- como duas pessoas gravando no mesmo instante.
 *
 *   - DESENVOLVIMENTO: "npm run dev" pode usar este GitHub em vez
 *     do verdadeiro, e mexer no app nao suja o repositorio da
 *     familia.
 *
 * Imita tambem a regra que mais importa: gravar a partir de uma
 * versao que ja nao e a ponta do historico da conflito.
 * ===============================================================
 */

import { ErroDeConflito, shaDoBlob } from './github.js';

/**
 * @param {{
 *   aoGravar?: (falso: object) => void | Promise<void>,
 *   inicial?: object,
 *   aoMudar?: (falso: object) => void,
 * }} [opcoes]
 *   "aoGravar" roda no meio da gravacao, antes da trava. Os testes
 *   usam para simular outra pessoa gravando naquele instante.
 *   "inicial" e "aoMudar" servem ao modo de desenvolvimento, que
 *   guarda o repositorio no navegador (ver exportar()).
 */
export function criarGitHubFalso({ aoGravar, inicial, aoMudar } = {}) {
  /** sha -> conteudo */
  const blobs = new Map();
  /** sha da arvore -> Map(caminho -> sha do blob) */
  const arvores = new Map();
  /** sha do commit -> sha da arvore */
  const commits = new Map();

  let ponta = null;
  let numeroDoCommit = 0;

  /** Quantas vezes cada operacao foi chamada (os testes conferem). */
  const chamadas = { lerPonta: 0, listarArquivos: 0, lerArquivo: 0, gravar: 0, conflitos: 0 };

  async function guardarArvore(arquivos) {
    const listagem = [...arquivos].sort(([a], [b]) => (a < b ? -1 : 1));
    const sha = await shaDoBlob(`tree ${JSON.stringify(listagem)}`);
    arvores.set(sha, new Map(arquivos));
    return sha;
  }

  async function novoCommit(arquivos) {
    const arvore = await guardarArvore(arquivos);
    numeroDoCommit += 1;
    const commit = `commit-${numeroDoCommit}`;
    commits.set(commit, arvore);
    return { commit, arvore };
  }

  const falso = {
    chamadas,

    async lerInformacoes() {
      return { privado: true };
    },

    async lerPonta() {
      chamadas.lerPonta += 1;
      return ponta ? { ...ponta } : null;
    },

    async listarArquivos(arvore) {
      chamadas.listarArquivos += 1;
      const arquivos = arvores.get(arvore);
      if (!arquivos) throw new Error(`Árvore desconhecida: ${arvore}`);
      return new Map(arquivos);
    },

    async lerArquivo(sha) {
      chamadas.lerArquivo += 1;
      if (!blobs.has(sha)) throw new Error(`Arquivo desconhecido: ${sha}`);
      return blobs.get(sha);
    },

    async gravar({ base, arquivos, mensagem }) {
      chamadas.gravar += 1;

      // Monta a arvore nova a partir da base, como o GitHub faz.
      const conteudo = new Map(arvores.get(base.arvore));
      for (const [caminho, texto] of arquivos) {
        if (texto === null) {
          conteudo.delete(caminho);
        } else {
          const sha = await shaDoBlob(texto);
          blobs.set(sha, texto);
          conteudo.set(caminho, sha);
        }
      }

      if (aoGravar) await aoGravar(falso);

      // A trava: so avanca se ninguem gravou depois de "base".
      if (!ponta || ponta.commit !== base.commit) {
        chamadas.conflitos += 1;
        throw new ErroDeConflito();
      }

      ponta = await novoCommit(conteudo);
      falso.ultimaMensagem = mensagem;
      aoMudar?.(falso);
      return { ...ponta };
    },

    async iniciar(caminho, texto) {
      if (ponta) throw new Error('O repositório já tem commits.');
      const sha = await shaDoBlob(texto);
      blobs.set(sha, texto);
      ponta = await novoCommit(new Map([[caminho, sha]]));
      aoMudar?.(falso);
    },

    /**
     * O estado atual, pronto para JSON. Guarda so a ponta: o
     * historico de versoes nao interessa ao modo de
     * desenvolvimento, e sem ele cabe no armazenamento do navegador.
     */
    exportar() {
      if (!ponta) return null;
      const arquivos = arvores.get(ponta.arvore);
      return {
        numeroDoCommit,
        arquivos: Object.fromEntries([...arquivos].map(([caminho, sha]) => [caminho, blobs.get(sha)])),
      };
    },

    // -----------------------------------------------------------
    // So para testes
    // -----------------------------------------------------------

    /** O conteudo atual de um arquivo, ou undefined. */
    arquivoAtual(caminho) {
      if (!ponta) return undefined;
      const sha = arvores.get(ponta.arvore).get(caminho);
      return sha ? blobs.get(sha) : undefined;
    },

    /** Os caminhos de todos os arquivos na ponta. */
    caminhosAtuais() {
      if (!ponta) return [];
      return [...arvores.get(ponta.arvore).keys()].sort();
    },

    /** Grava "por fora", como se fosse outro aparelho. */
    async gravarPorFora(arquivos) {
      const conteudo = new Map(arvores.get(ponta.arvore));
      for (const [caminho, texto] of Object.entries(arquivos)) {
        const sha = await shaDoBlob(texto);
        blobs.set(sha, texto);
        conteudo.set(caminho, sha);
      }
      ponta = await novoCommit(conteudo);
    },

    /** Quantos commits existem no historico. */
    get totalDeCommits() {
      return numeroDoCommit;
    },
  };

  /** Restaura o que exportar() devolveu. */
  async function restaurar(salvo) {
    const conteudo = new Map();
    for (const [caminho, texto] of Object.entries(salvo.arquivos)) {
      const sha = await shaDoBlob(texto);
      blobs.set(sha, texto);
      conteudo.set(caminho, sha);
    }
    numeroDoCommit = salvo.numeroDoCommit;
    ponta = await novoCommit(conteudo);
  }

  if (inicial) {
    // O restauro e assincrono; toda operacao espera por ele antes.
    const pronto = restaurar(inicial);
    for (const nome of ['lerPonta', 'listarArquivos', 'lerArquivo', 'gravar', 'iniciar']) {
      const original = falso[nome];
      falso[nome] = async (...args) => {
        await pronto;
        return original(...args);
      };
    }
  }

  return falso;
}

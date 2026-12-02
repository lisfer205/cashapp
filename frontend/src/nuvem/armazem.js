/**
 * ===============================================================
 * Armazem: os dados da familia dentro do repositorio
 *
 * Para quem esta acima desta camada, os dados sao um objeto comum
 * em memoria -- o "modelo":
 *
 *     { lancamentos: [...], categorias: [...], perfis: [...], ... }
 *
 * Ler e pedir o modelo. Gravar e passar uma funcao que altera o
 * modelo; o armazem descobre sozinho o que mudou, cifra so isso,
 * e grava num commit.
 *
 * ---------------------------------------------------------------
 * COMO FICA NO REPOSITORIO
 *
 *   dados/cofre.json              prova de que a chave e a certa
 *   dados/perfis.json             uma colecao por arquivo...
 *   dados/categorias.json
 *   dados/lancamentos/2026.json   ...menos lancamentos: um por ano
 *
 * Lancamento e a unica colecao que cresce sem parar. Separar por
 * ano mantem cada gravacao pequena: salvar um gasto de hoje
 * reenvia o arquivo deste ano, nao o historico inteiro.
 *
 * Cada arquivo tem um registro por linha, cada registro cifrado
 * em separado (ver cifra.js para o porque).
 *
 * ---------------------------------------------------------------
 * DUAS PESSOAS SALVANDO AO MESMO TEMPO
 *
 * O GitHub recusa a gravacao de quem chegou depois. Quando isso
 * acontece, o armazem baixa o que mudou e RODA A FUNCAO DE NOVO
 * sobre os dados novos. Nao tenta fundir dois arquivos -- refaz a
 * operacao ("acrescentar este lancamento") em cima da versao mais
 * nova. E por isso que gravar recebe uma funcao, e nao o modelo
 * pronto: so assim da para refazer.
 *
 * Consequencia que vale lembrar: a funcao pode rodar mais de uma
 * vez. Ela deve so mexer no modelo, sem efeito fora dele.
 * ===============================================================
 */

import { ErroDaApi } from '../lib/erro.js';
import { ErroDeCifra, cifrar, decifrar } from './cifra.js';
import { ErroDeConflito, shaDoBlob } from './github.js';

const PASTA = 'dados/';
const ARQUIVO_DO_COFRE = 'dados/cofre.json';
const FORMATO = 1;

/** Texto que o cofre guarda cifrado, para conferir a chave. */
const PROVA = 'cashapp';

/** Quantas vezes refazer uma gravacao que deu conflito. */
const TENTATIVAS = 6;

const LEIAME = `# Dados do Cashapp

Este repositório guarda os dados do Cashapp, **criptografados**.
Não edite os arquivos à mão: um registro alterado por fora deixa
de abrir no app.

Sem a chave de criptografia (que fica só nos aparelhos da família)
o conteúdo daqui é ilegível — inclusive para o GitHub.
`;

/**
 * Em que arquivo mora cada registro.
 *
 * @param {string} colecao
 * @param {object} registro
 */
export function caminhoDoRegistro(colecao, registro) {
  if (colecao === 'lancamentos') {
    const ano = /^\d{4}-\d{2}-\d{2}$/.test(registro.data ?? '') ? registro.data.slice(0, 4) : 'sem-data';
    return `${PASTA}lancamentos/${ano}.json`;
  }
  return `${PASTA}${colecao}.json`;
}

/**
 * Monta o texto de um arquivo de dados.
 *
 * Um registro por linha, na ordem do modelo. Assim um lancamento
 * novo e uma linha acrescentada no fim, e o Git guarda so ela.
 */
function montarArquivo(colecao, linhas) {
  const corpo = linhas.map(([id, cifra]) => JSON.stringify([id, cifra])).join(',\n');
  return `{"formato":${FORMATO},"colecao":${JSON.stringify(colecao)},"registros":[\n${corpo}\n]}\n`;
}

function lerArquivoDeDados(caminho, texto) {
  let conteudo;
  try {
    conteudo = JSON.parse(texto);
  } catch {
    throw new ErroDaApi(
      `O arquivo ${caminho} do repositório está danificado (não é um JSON válido).`,
      { codigo: 'dado_corrompido' },
    );
  }

  if (conteudo.formato !== FORMATO) {
    throw new ErroDaApi(
      `O arquivo ${caminho} foi gravado por uma versão diferente do app. Atualize o app.`,
      { codigo: 'formato_desconhecido' },
    );
  }

  return conteudo;
}

/** Fila de uma operacao por vez, como no servidor antigo. */
function criarFila() {
  let ultima = Promise.resolve();
  return (tarefa) => {
    const resultado = ultima.then(tarefa, tarefa);
    // Guarda uma versao que nunca rejeita, senao um erro travaria
    // todas as operacoes seguintes.
    ultima = resultado.then(
      () => {},
      () => {},
    );
    return resultado;
  };
}

/**
 * Cria o armazem.
 *
 * @param {{
 *   github: ReturnType<import('./github.js').criarClienteGitHub>,
 *   chave: CryptoKey,
 * }} opcoes
 */
export function criarArmazem({ github, chave }) {
  const emFila = criarFila();

  /**
   * O que sabemos do repositorio na ultima leitura ou gravacao.
   *
   *   ponta     commit e arvore de onde o modelo saiu
   *   arquivos  caminho -> {sha, texto}, so os de dados/
   *   cifras    "colecao:id" -> {json, cifra}: o texto claro e o
   *             cifrado de cada registro. E o que permite gravar
   *             de volta um registro intocado com EXATAMENTE os
   *             mesmos bytes -- sem isso, toda gravacao recifraria
   *             tudo (IV novo, bytes novos) e o Git guardaria o
   *             arquivo inteiro outra vez.
   *   modelo    os dados abertos
   */
  let ponta = null;
  let arquivos = new Map();
  let cifras = new Map();
  let modelo = null;
  let textoDoCofre = null;

  /** Arquivos ja baixados, por sha. Sha igual = conteudo igual. */
  const cacheDeArquivos = new Map();
  /** Registros ja decifrados, pelo proprio texto cifrado. */
  const cacheDeDecifrados = new Map();

  /** O cofre ja foi conferido com esta chave? */
  let chaveConferida = false;

  async function conferirChave(texto) {
    if (chaveConferida && texto === textoDoCofre) return;

    const cofre = lerArquivoDeDados(ARQUIVO_DO_COFRE, texto);
    let prova;
    try {
      prova = await decifrar(chave, cofre.verificador, 'cofre');
    } catch {
      prova = null;
    }

    if (prova !== PROVA) {
      throw new ErroDaApi(
        'A chave de criptografia não abre estes dados. Confira se o convite usado é deste grupo.',
        { codigo: 'chave_errada' },
      );
    }

    chaveConferida = true;
  }

  /**
   * Traz o modelo em dia com a ponta do repositorio.
   *
   * Barata quando nada mudou: uma consulta a ponta e mais nada.
   * Quando mudou, baixa so os arquivos cujo sha mudou.
   *
   * @returns {Promise<boolean>} se o repositorio ja foi preparado
   */
  async function sincronizar() {
    const novaPonta = await github.lerPonta();

    if (!novaPonta) {
      ponta = null;
      arquivos = new Map();
      cifras = new Map();
      modelo = null;
      return false;
    }

    if (ponta && novaPonta.commit === ponta.commit && modelo) return true;

    const lista = await github.listarArquivos(novaPonta.arvore);
    const novosArquivos = new Map();

    await Promise.all(
      [...lista]
        .filter(([caminho]) => caminho.startsWith(PASTA))
        .map(async ([caminho, sha]) => {
          let texto = cacheDeArquivos.get(sha);
          if (texto === undefined) {
            texto = await github.lerArquivo(sha);
            cacheDeArquivos.set(sha, texto);
          }
          novosArquivos.set(caminho, { sha, texto });
        }),
    );

    const cofre = novosArquivos.get(ARQUIVO_DO_COFRE);

    if (!cofre) {
      // Repositorio com commits mas sem dados: ainda nao passou
      // pelo primeiro acesso. Se tiver dados SEM cofre, algo foi
      // apagado por fora -- melhor parar do que adivinhar.
      if (novosArquivos.size > 0) {
        throw new ErroDaApi(
          'O repositório tem dados, mas falta o arquivo dados/cofre.json. Restaure-o pelo histórico do GitHub.',
          { codigo: 'cofre_ausente' },
        );
      }
      ponta = novaPonta;
      arquivos = novosArquivos;
      cifras = new Map();
      modelo = null;
      return false;
    }

    await conferirChave(cofre.texto);

    const novoModelo = {};
    const novasCifras = new Map();

    // Ordem estavel: arquivos por caminho (os anos em ordem), e
    // registros na ordem em que estao no arquivo.
    const caminhos = [...novosArquivos.keys()].filter((c) => c !== ARQUIVO_DO_COFRE).sort();

    for (const caminho of caminhos) {
      const conteudo = lerArquivoDeDados(caminho, novosArquivos.get(caminho).texto);
      const { colecao } = conteudo;

      const abertos = await Promise.all(
        (conteudo.registros ?? []).map(async ([id, cifra]) => {
          let json = cacheDeDecifrados.get(cifra);
          if (json === undefined) {
            try {
              json = await decifrar(chave, cifra, `${colecao}:${id}`);
            } catch (erro) {
              if (erro instanceof ErroDeCifra) {
                throw new ErroDaApi(erro.message, { codigo: 'dado_corrompido' });
              }
              throw erro;
            }
            cacheDeDecifrados.set(cifra, json);
          }
          novasCifras.set(`${colecao}:${id}`, { json, cifra });
          return JSON.parse(json);
        }),
      );

      if (!novoModelo[colecao]) novoModelo[colecao] = [];
      novoModelo[colecao].push(...abertos);
    }

    ponta = novaPonta;
    arquivos = novosArquivos;
    cifras = novasCifras;
    modelo = novoModelo;
    textoDoCofre = cofre.texto;
    return true;
  }

  /**
   * Transforma o modelo em arquivos, cifrando so o que mudou.
   *
   * @returns {Promise<{textos: Map<string,string>, novasCifras: Map}>}
   */
  async function serializar(novoModelo) {
    /** caminho -> {colecao, linhas: [id, cifra][]} */
    const porArquivo = new Map();
    const novasCifras = new Map();

    for (const [colecao, registros] of Object.entries(novoModelo)) {
      if (!/^[a-z_]+$/.test(colecao)) {
        throw new Error(`Nome de coleção inválido: ${colecao}`);
      }
      if (!Array.isArray(registros)) {
        throw new Error(`A coleção ${colecao} precisa ser uma lista.`);
      }

      const vistos = new Set();

      for (const registro of registros) {
        const id = registro?.id;
        if (typeof id !== 'string' || id.length === 0) {
          throw new Error(`Registro sem id na coleção ${colecao}.`);
        }
        if (vistos.has(id)) {
          throw new Error(`Id repetido na coleção ${colecao}: ${id}`);
        }
        vistos.add(id);

        const chaveDoRegistro = `${colecao}:${id}`;
        const json = JSON.stringify(registro);
        const anterior = cifras.get(chaveDoRegistro);

        // Intocado? Mesmos bytes de antes.
        const cifra =
          anterior && anterior.json === json ? anterior.cifra : await cifrar(chave, json, chaveDoRegistro);

        novasCifras.set(chaveDoRegistro, { json, cifra });

        const caminho = caminhoDoRegistro(colecao, registro);
        if (!porArquivo.has(caminho)) porArquivo.set(caminho, { colecao, linhas: [] });
        porArquivo.get(caminho).linhas.push([id, cifra]);
      }
    }

    const textos = new Map();
    for (const [caminho, { colecao, linhas }] of porArquivo) {
      textos.set(caminho, montarArquivo(colecao, linhas));
    }

    return { textos, novasCifras };
  }

  /**
   * Grava um modelo novo, mandando so os arquivos que mudaram.
   *
   * @returns {Promise<boolean>} se havia algo para gravar
   * @throws {ErroDeConflito}
   */
  async function gravarModelo(novoModelo, mensagem, { comCofre } = {}) {
    const { textos, novasCifras } = await serializar(novoModelo);
    if (comCofre) textos.set(ARQUIVO_DO_COFRE, comCofre);

    const mudados = new Map();

    for (const [caminho, texto] of textos) {
      if (arquivos.get(caminho)?.texto !== texto) mudados.set(caminho, texto);
    }

    // Arquivo que ficou sem nenhum registro (o ultimo lancamento
    // de um ano mudou de ano, por exemplo) sai do repositorio.
    for (const caminho of arquivos.keys()) {
      if (caminho !== ARQUIVO_DO_COFRE && !textos.has(caminho)) mudados.set(caminho, null);
    }

    if (mudados.size === 0) {
      modelo = novoModelo;
      return false;
    }

    const novaPonta = await github.gravar({ base: ponta, arquivos: mudados, mensagem });

    // Deu certo: o que gravamos passa a ser o que sabemos.
    const novosArquivos = new Map(arquivos);
    for (const [caminho, texto] of mudados) {
      if (texto === null) {
        novosArquivos.delete(caminho);
      } else {
        const sha = await shaDoBlob(texto);
        cacheDeArquivos.set(sha, texto);
        novosArquivos.set(caminho, { sha, texto });
      }
    }

    for (const { json, cifra } of novasCifras.values()) cacheDeDecifrados.set(cifra, json);

    ponta = novaPonta;
    arquivos = novosArquivos;
    cifras = novasCifras;
    modelo = novoModelo;
    if (comCofre) textoDoCofre = comCofre;
    return true;
  }

  return {
    /**
     * Uma copia do que o armazem sabe agora, sem ir ao GitHub.
     * Logo depois de uma gravacao, e exatamente o que foi gravado.
     *
     * @returns {object|null}
     */
    instantaneo() {
      return modelo ? structuredClone(modelo) : null;
    },

    /**
     * Le os dados mais recentes.
     *
     * @returns {Promise<{preparado: boolean, modelo: object|null}>}
     *   preparado = false quando o repositorio ainda nao passou
     *   pelo primeiro acesso.
     */
    carregar() {
      return emFila(async () => {
        const preparado = await sincronizar();
        return { preparado, modelo: preparado ? structuredClone(modelo) : null };
      });
    },

    /**
     * Altera os dados e grava.
     *
     * @template T
     * @param {(modelo: object) => T | Promise<T>} alterar
     *   Recebe uma COPIA do modelo e a altera no lugar. Pode rodar
     *   mais de uma vez (ver o topo do arquivo).
     * @param {string} mensagem  vira a mensagem do commit
     * @returns {Promise<T>} o que a funcao devolveu
     */
    alterar(alterar, mensagem) {
      return emFila(async () => {
        // Primeira tentativa sem consultar o GitHub antes: se
        // estivermos desatualizados, a gravacao da conflito e ai
        // sim sincronizamos. Economiza duas chamadas no caso comum.
        if (!modelo) await sincronizar();

        if (!modelo) {
          throw new ErroDaApi('O repositório de dados ainda não foi preparado.', {
            codigo: 'nao_preparado',
          });
        }

        for (let tentativa = 1; tentativa <= TENTATIVAS; tentativa += 1) {
          const copia = structuredClone(modelo);
          const resultado = await alterar(copia);

          try {
            await gravarModelo(copia, mensagem);
            return resultado;
          } catch (erro) {
            if (!(erro instanceof ErroDeConflito)) throw erro;

            if (!(await sincronizar())) {
              throw new ErroDaApi('Os dados do repositório foram apagados por fora do app.', {
                codigo: 'nao_preparado',
              });
            }
          }
        }

        throw new ErroDaApi(
          'Muitas gravações ao mesmo tempo. Espere um instante e tente de novo.',
          { codigo: 'conflito_persistente' },
        );
      });
    },

    /**
     * Prepara um repositorio novo: cria o cofre e grava os dados
     * iniciais. Funciona com o repositorio totalmente vazio (sem
     * nenhum commit) ou ja com um LEIAME.
     *
     * Recusa se ja houver dados -- preparar de novo apagaria tudo.
     *
     * @param {object} modeloInicial
     */
    preparar(modeloInicial) {
      return emFila(async () => {
        if (!(await github.lerPonta())) {
          await github.iniciar('LEIAME.md', LEIAME);
        }

        for (let tentativa = 1; tentativa <= TENTATIVAS; tentativa += 1) {
          if (await sincronizar()) {
            throw new ErroDaApi('Este repositório já tem dados do Cashapp.', {
              codigo: 'ja_preparado',
            });
          }

          const cofre = `${JSON.stringify({
            formato: FORMATO,
            aplicativo: 'cashapp',
            verificador: await cifrar(chave, PROVA, 'cofre'),
          })}\n`;

          try {
            await gravarModelo(structuredClone(modeloInicial), 'Cashapp: primeiro acesso', {
              comCofre: cofre,
            });
            chaveConferida = true;
            return structuredClone(modelo);
          } catch (erro) {
            if (!(erro instanceof ErroDeConflito)) throw erro;
          }
        }

        throw new ErroDaApi('Não foi possível preparar o repositório. Tente de novo.', {
          codigo: 'conflito_persistente',
        });
      });
    },
  };
}

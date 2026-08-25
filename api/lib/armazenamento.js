/**
 * ===============================================================
 * Armazenamento em arquivo
 *
 * Camada que grava e le os arquivos de ./data, cuidando de tres
 * problemas que destroem dados financeiros silenciosamente:
 *
 *   1. GRAVACAO PELA METADE
 *      Se a energia cair no meio de um writeFile, o arquivo fica
 *      truncado e o mes inteiro se perde. Aqui gravamos num
 *      arquivo temporario e so entao renomeamos por cima — e uma
 *      operacao atomica: ou o arquivo antigo continua inteiro, ou
 *      o novo esta completo. Nunca um meio-termo.
 *
 *   2. ESCRITAS SIMULTANEAS
 *      Dois lancamentos salvos no mesmo instante fariam "ler,
 *      alterar, gravar" em paralelo, e o segundo apagaria o
 *      primeiro. Cada arquivo tem uma fila: uma operacao por vez.
 *
 *   3. LEITURA DE ARQUIVO ADULTERADO
 *      Todo conteudo e cifrado com AES-GCM, entao alteracao por
 *      fora e detectada na leitura em vez de virar dado errado.
 * ===============================================================
 */

import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { config } from './config.js';
import { criptografar, descriptografar } from './cripto.js';

/** Fila de operacoes por arquivo: garante uma de cada vez. */
const filas = new Map();

/**
 * Enfileira uma operacao para um arquivo, serializando o acesso.
 *
 * @template T
 * @param {string} nome
 * @param {() => Promise<T>} tarefa
 * @returns {Promise<T>}
 */
function emFila(nome, tarefa) {
  const anterior = filas.get(nome) ?? Promise.resolve();
  const resultado = anterior.then(tarefa, tarefa);

  // A fila guarda uma versao que nunca rejeita, senao um erro numa
  // operacao travaria todas as seguintes.
  filas.set(
    nome,
    resultado.then(
      () => {},
      () => {},
    ),
  );

  return resultado;
}

/** Caminho completo de um arquivo de dados. */
function caminhoDe(nome) {
  // Barreira contra travessia de diretorio: mesmo que um nome
  // chegue de fora um dia, nao consegue escapar de ./data.
  const seguro = path.basename(nome);
  return path.join(config.diretorioDados, seguro);
}

/** Garante que a pasta ./data existe. */
export async function prepararPasta() {
  await mkdir(config.diretorioDados, { recursive: true });
}

/**
 * Le e descriptografa um arquivo.
 *
 * @param {string} nome  ex.: "db.json"
 * @param {string} [finalidade]
 * @returns {Promise<unknown|null>}  null quando o arquivo ainda nao existe
 */
export async function ler(nome, finalidade = 'dados') {
  return emFila(nome, async () => {
    let bruto;
    try {
      bruto = await readFile(caminhoDe(nome), 'utf8');
    } catch (erro) {
      if (erro.code === 'ENOENT') return null;
      throw erro;
    }

    let envelope;
    try {
      envelope = JSON.parse(bruto);
    } catch {
      throw new Error(`O arquivo ${nome} nao e um JSON valido. Restaure a partir do backup.`);
    }

    return descriptografar(envelope, finalidade);
  });
}

/**
 * Criptografa e grava um arquivo, de forma atomica.
 *
 * @param {string} nome
 * @param {unknown} dados
 * @param {string} [finalidade]
 */
export async function escrever(nome, dados, finalidade = 'dados') {
  return emFila(nome, () => gravarAtomico(nome, dados, finalidade));
}

/**
 * Le, deixa a funcao alterar e grava de volta — tudo dentro da
 * mesma fila, sem janela para outra escrita se meter no meio.
 *
 * @template T
 * @param {string} nome
 * @param {(atual: T|null) => T | Promise<T>} alterar
 * @param {string} [finalidade]
 * @returns {Promise<T>} o valor gravado
 */
export async function atualizar(nome, alterar, finalidade = 'dados') {
  return emFila(nome, async () => {
    let atual = null;

    try {
      const bruto = await readFile(caminhoDe(nome), 'utf8');
      atual = descriptografar(JSON.parse(bruto), finalidade);
    } catch (erro) {
      if (erro.code !== 'ENOENT') throw erro;
    }

    const novo = await alterar(atual);
    await gravarAtomico(nome, novo, finalidade);
    return novo;
  });
}

/**
 * Gravacao atomica: escreve num temporario e renomeia por cima.
 *
 * O rename e atomico tanto no Linux quanto no Windows, entao o
 * arquivo final nunca e visto pela metade.
 */
async function gravarAtomico(nome, dados, finalidade) {
  const destino = caminhoDe(nome);
  const temporario = `${destino}.tmp-${randomBytes(6).toString('hex')}`;

  const envelope = criptografar(dados, finalidade);
  const conteudo = JSON.stringify(envelope);

  try {
    await writeFile(temporario, conteudo, { encoding: 'utf8', mode: 0o600 });
    await rename(temporario, destino);
  } catch (erro) {
    // Nao deixa lixo para tras se algo falhar no meio.
    await unlink(temporario).catch(() => {});
    throw erro;
  }
}

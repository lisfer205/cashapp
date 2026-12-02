/**
 * ===============================================================
 * Criptografia por registro
 *
 * Os dados moram num repositorio do GitHub. Quem tiver acesso ao
 * repositorio -- o proprio GitHub, um token vazado -- encontra
 * apenas texto cifrado. A chave fica nos aparelhos da familia e
 * nunca vai para o GitHub.
 *
 * Por que cifrar REGISTRO A REGISTRO, e nao o arquivo inteiro:
 *
 *   O Git guarda o historico de tudo. Se o arquivo fosse cifrado
 *   de uma vez, cada lancamento novo produziria um arquivo 100%
 *   diferente do anterior (texto cifrado nao tem trechos iguais),
 *   e o repositorio guardaria uma copia inteira a cada gravacao.
 *   Em um ano, gigabytes.
 *
 *   Cifrando cada registro separado, um lancamento novo muda UMA
 *   linha do arquivo. O resto continua byte a byte igual, e o Git
 *   guarda so a diferenca.
 *
 * O que fica visivel para quem ve o repositorio: quantos registros
 * existem, de que tipo (pelo nome do arquivo), o tamanho de cada
 * um e quando mudaram. Valores, nomes e descricoes, nao.
 *
 * Algoritmo: AES-GCM de 256 bits, da propria WebCrypto do
 * navegador. O GCM tambem detecta adulteracao -- um registro
 * alterado por fora falha ao abrir, em vez de virar numero errado.
 * ===============================================================
 */

import { base64urlParaBytes, bytesParaBase64url } from '../lib/base64url.js';

const ALGORITMO = 'AES-GCM';
const BYTES_DA_CHAVE = 32;
const BYTES_DO_IV = 12;

const codificador = new TextEncoder();
const decodificador = new TextDecoder();

/** Erro de chave errada ou registro adulterado. */
export class ErroDeCifra extends Error {
  constructor(mensagem) {
    super(mensagem);
    this.name = 'ErroDeCifra';
  }
}

/**
 * Gera uma chave nova, em texto, pronta para guardar e enviar no
 * convite.
 *
 * E a chave da familia inteira: perdeu, perdeu os dados. Nao
 * existe recuperacao, porque o GitHub nunca a viu.
 */
export function gerarChave() {
  const bytes = crypto.getRandomValues(new Uint8Array(BYTES_DA_CHAVE));
  return bytesParaBase64url(bytes);
}

/**
 * Transforma a chave em texto num objeto da WebCrypto.
 *
 * A chave importada e marcada como nao-exportavel: mesmo um
 * script malicioso rodando na pagina nao consegue extrai-la do
 * objeto (so usa-la enquanto a pagina estiver aberta).
 *
 * @param {string} texto  a chave em base64url
 * @returns {Promise<CryptoKey>}
 */
export async function importarChave(texto) {
  let bytes;
  try {
    bytes = base64urlParaBytes(String(texto ?? '').trim());
  } catch {
    throw new ErroDeCifra('A chave de criptografia não está num formato válido.');
  }

  if (bytes.length !== BYTES_DA_CHAVE) {
    throw new ErroDeCifra('A chave de criptografia não está num formato válido.');
  }

  return crypto.subtle.importKey('raw', bytes, { name: ALGORITMO }, false, [
    'encrypt',
    'decrypt',
  ]);
}

/**
 * Cifra um texto.
 *
 * O "contexto" e amarrado ao texto cifrado sem ser cifrado junto
 * (o que o GCM chama de dados adicionais). Usamos "colecao:id":
 * assim nao da para pegar o registro cifrado de um lancamento e
 * colar no lugar de outro -- ele so abre no lugar de onde veio.
 *
 * @param {CryptoKey} chave
 * @param {string} texto
 * @param {string} contexto
 * @returns {Promise<string>}  "iv.cifrado", ambos em base64url
 */
export async function cifrar(chave, texto, contexto) {
  // IV novo a cada cifragem. Repetir IV com a mesma chave no GCM
  // quebra a criptografia, entao ele e sempre aleatorio.
  const iv = crypto.getRandomValues(new Uint8Array(BYTES_DO_IV));

  const cifrado = await crypto.subtle.encrypt(
    { name: ALGORITMO, iv, additionalData: codificador.encode(contexto) },
    chave,
    codificador.encode(texto),
  );

  return `${bytesParaBase64url(iv)}.${bytesParaBase64url(new Uint8Array(cifrado))}`;
}

/**
 * Decifra o que cifrar() produziu.
 *
 * @param {CryptoKey} chave
 * @param {string} pacote
 * @param {string} contexto  o mesmo usado para cifrar
 * @returns {Promise<string>}
 */
export async function decifrar(chave, pacote, contexto) {
  const [ivTexto, cifradoTexto] = String(pacote).split('.');

  try {
    const claro = await crypto.subtle.decrypt(
      {
        name: ALGORITMO,
        iv: base64urlParaBytes(ivTexto),
        additionalData: codificador.encode(contexto),
      },
      chave,
      base64urlParaBytes(cifradoTexto),
    );
    return decodificador.decode(claro);
  } catch {
    // A WebCrypto nao diferencia "chave errada" de "registro
    // adulterado" -- e de proposito, para nao dar pista a quem
    // estiver tentando adivinhar. Para nos, as duas coisas querem
    // dizer o mesmo: nao da para confiar neste dado.
    throw new ErroDeCifra(
      `Não foi possível abrir um registro (${contexto}). A chave está errada ou o dado foi alterado fora do app.`,
    );
  }
}

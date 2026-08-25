/**
 * ===============================================================
 * Conversao base64url
 *
 * O WebAuthn conversa em dois formatos ao mesmo tempo: o servidor
 * manda e recebe texto em base64url, enquanto o navegador so
 * aceita e devolve bytes crus (ArrayBuffer). Traduzir entre os
 * dois e praticamente todo o trabalho do lado do navegador.
 *
 * Por que base64url e nao base64 comum: o base64 normal usa "+",
 * "/" e "=", que tem significado especial em URL e em JSON de
 * formulario. O base64url troca por "-" e "_" e dispensa o "=".
 *
 * Sao funcoes puras — entra valor, sai valor, sem tocar em nada
 * de fora. Por isso da para testar de verdade (base64url.test.js).
 * ===============================================================
 */

/**
 * Texto em base64url -> bytes.
 *
 * @param {string} texto
 * @returns {Uint8Array}
 */
export function base64urlParaBytes(texto) {
  if (typeof texto !== 'string') {
    throw new TypeError('base64urlParaBytes espera um texto.');
  }

  // Desfaz a troca de caracteres do base64url.
  const base64 = texto.replace(/-/g, '+').replace(/_/g, '/');

  // Recoloca o preenchimento "=" que o base64url omite. O base64
  // exige que o comprimento seja multiplo de 4.
  const faltando = (4 - (base64.length % 4)) % 4;
  const completo = base64 + '='.repeat(faltando);

  const binario = atob(completo);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i += 1) {
    bytes[i] = binario.charCodeAt(i);
  }

  return bytes;
}

/**
 * Bytes -> texto em base64url.
 *
 * @param {ArrayBuffer|Uint8Array} entrada
 * @returns {string}
 */
export function bytesParaBase64url(entrada) {
  const bytes = entrada instanceof Uint8Array ? entrada : new Uint8Array(entrada);

  // Montamos em blocos porque String.fromCharCode(...bytes) com
  // um array grande estoura a pilha de chamadas do navegador.
  let binario = '';
  const BLOCO = 0x8000;
  for (let i = 0; i < bytes.length; i += BLOCO) {
    binario += String.fromCharCode(...bytes.subarray(i, i + BLOCO));
  }

  return btoa(binario).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * ===============================================================
 * Criptografia dos dados em repouso
 *
 * Todo arquivo gravado em ./data passa por aqui. Se alguem copiar
 * o disco, o HD externo do backup ou a pasta inteira, o que
 * encontra e ruido — a menos que tenha tambem a CHAVE_MESTRA.
 *
 * Escolhas e por que:
 *
 *   AES-256-GCM  — cifra autenticada. Alem de esconder o conteudo,
 *                  detecta adulteracao: se alguem trocar um byte
 *                  do arquivo para mudar um valor, a leitura falha
 *                  em vez de devolver dado corrompido.
 *
 *   HKDF         — a CHAVE_MESTRA nunca e usada diretamente. Dela
 *                  derivamos chaves separadas por finalidade, de
 *                  forma que a chave dos dados e a de sessao sejam
 *                  matematicamente independentes.
 *
 *   IV aleatorio — um vetor de inicializacao novo por gravacao.
 *                  Reaproveitar IV em GCM quebra a cifra por
 *                  completo, entao ele nunca e reutilizado.
 * ===============================================================
 */

import crypto from 'node:crypto';

import { config } from './config.js';

const ALGORITMO = 'aes-256-gcm';
const TAMANHO_IV = 12;   // 96 bits: tamanho recomendado para GCM
const TAMANHO_TAG = 16;  // 128 bits
const VERSAO_ENVELOPE = 1;

/**
 * Sal fixo da derivacao.
 *
 * Sal fixo seria fraco se a entrada fosse uma senha humana. Aqui a
 * entrada e a CHAVE_MESTRA, 32 bytes aleatorios, que ja tem
 * entropia de sobra — o papel do HKDF neste caso e separar as
 * chaves por finalidade, nao dificultar forca bruta.
 */
const SAL = Buffer.from('cashapp:derivacao:v1', 'utf8');

/** Cache das chaves derivadas: a derivacao roda uma vez por processo. */
const chavesDerivadas = new Map();

/**
 * Deriva uma chave de 32 bytes para uma finalidade especifica.
 *
 * @param {string} finalidade  ex.: "dados", "sessao"
 * @returns {Buffer}
 */
export function derivarChave(finalidade) {
  const emCache = chavesDerivadas.get(finalidade);
  if (emCache) return emCache;

  if (!config.chaveMestra) {
    throw new Error(
      'CHAVE_MESTRA nao configurada. Sem ela os dados nao podem ser criptografados. ' +
      'Copie .env.example para .env e gere uma chave (as instrucoes estao no arquivo).',
    );
  }

  // 32 bytes em base64 viram 44 caracteres. Aceitamos um pouco
  // menos para nao travar quem gerou a chave de outro jeito, mas
  // recusamos qualquer coisa curta demais para ser segura.
  if (config.chaveMestra.length < 32) {
    throw new Error(
      'CHAVE_MESTRA curta demais (minimo 32 caracteres). ' +
      'Gere uma com: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'base64\'))"',
    );
  }

  const material = Buffer.from(config.chaveMestra, 'utf8');
  const info = Buffer.from(`cashapp:${finalidade}:v1`, 'utf8');
  const chave = Buffer.from(crypto.hkdfSync('sha256', material, SAL, info, 32));

  chavesDerivadas.set(finalidade, chave);
  return chave;
}

/**
 * Criptografa um objeto JavaScript.
 *
 * O resultado continua sendo um JSON legivel (com o conteudo em
 * base64), o que ajuda no diagnostico e faz o arquivo sobreviver a
 * ferramentas de backup que mexem em texto.
 *
 * @param {unknown} objeto
 * @param {string} finalidade
 * @returns {object} envelope pronto para gravar
 */
export function criptografar(objeto, finalidade = 'dados') {
  const chave = derivarChave(finalidade);
  const iv = crypto.randomBytes(TAMANHO_IV);
  const cifrador = crypto.createCipheriv(ALGORITMO, chave, iv);

  const texto = Buffer.from(JSON.stringify(objeto), 'utf8');
  const cifrado = Buffer.concat([cifrador.update(texto), cifrador.final()]);
  const tag = cifrador.getAuthTag();

  return {
    cashapp: VERSAO_ENVELOPE,
    algoritmo: ALGORITMO,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    dados: cifrado.toString('base64'),
  };
}

/**
 * Descriptografa um envelope produzido por criptografar().
 *
 * Lanca erro se a chave estiver errada OU se o arquivo tiver sido
 * adulterado — os dois casos sao indistinguiveis de proposito.
 *
 * @param {object} envelope
 * @param {string} finalidade
 * @returns {unknown}
 */
export function descriptografar(envelope, finalidade = 'dados') {
  if (!envelope || typeof envelope !== 'object' || envelope.cashapp !== VERSAO_ENVELOPE) {
    throw new Error('Arquivo de dados em formato desconhecido.');
  }
  if (envelope.algoritmo !== ALGORITMO) {
    throw new Error(`Algoritmo nao suportado: ${envelope.algoritmo}`);
  }

  const chave = derivarChave(finalidade);
  const iv = Buffer.from(envelope.iv, 'base64');
  const tag = Buffer.from(envelope.tag, 'base64');
  const cifrado = Buffer.from(envelope.dados, 'base64');

  if (iv.length !== TAMANHO_IV || tag.length !== TAMANHO_TAG) {
    throw new Error('Arquivo de dados corrompido (IV ou tag em tamanho invalido).');
  }

  const decifrador = crypto.createDecipheriv(ALGORITMO, chave, iv);
  decifrador.setAuthTag(tag);

  let aberto;
  try {
    aberto = Buffer.concat([decifrador.update(cifrado), decifrador.final()]);
  } catch {
    // Mensagem deliberadamente unica para os dois casos: dizer
    // "chave errada" versus "arquivo adulterado" seria informacao
    // util para quem esta atacando.
    throw new Error(
      'Nao foi possivel ler o arquivo de dados. A CHAVE_MESTRA nao confere com a que ' +
      'criptografou estes dados, ou o arquivo foi alterado por fora.',
    );
  }

  return JSON.parse(aberto.toString('utf8'));
}

/**
 * Compara dois textos em tempo constante.
 *
 * Comparacao normal com === retorna mais rapido quando os
 * primeiros caracteres diferem, e essa diferenca de tempo permite
 * descobrir um segredo tentativa por tentativa. Usada em toda
 * verificacao de assinatura.
 */
export function iguaisEmTempoConstante(a, b) {
  const bufferA = Buffer.from(String(a), 'utf8');
  const bufferB = Buffer.from(String(b), 'utf8');
  if (bufferA.length !== bufferB.length) return false;
  return crypto.timingSafeEqual(bufferA, bufferB);
}

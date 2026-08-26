/**
 * ===============================================================
 * Sessoes e cookies assinados
 *
 * A sessao nao fica guardada no servidor. O cookie carrega quem
 * voce e, junto com uma assinatura HMAC que so o servidor sabe
 * produzir. Se alguem mexer num byte do cookie, a assinatura para
 * de bater e o cookie e descartado.
 *
 * Vantagem pratica: reiniciar a API nao desloga ninguem, e nao
 * existe uma tabela de sessoes crescendo em disco.
 *
 * E se eu precisar expulsar alguem? Cada perfil tem um numero
 * "versao_sessao". Aumentar esse numero invalida na hora todos os
 * cookies antigos daquele perfil — usado ao desativar um perfil
 * ou ao remover uma passkey que se perdeu junto com o celular.
 * ===============================================================
 */

import crypto from 'node:crypto';

import { atualizar } from './armazenamento.js';
import { grupoPorId, lerBanco, perfilPorId } from './bd.js';
import { iguaisEmTempoConstante } from './cripto.js';
import { config } from './config.js';
import { ErroHttp } from './http.js';
import { PERMISSOES, pode } from './permissoes.js';

const ARQUIVO_SEGREDO = 'secret';

const COOKIE_SESSAO = 'cashapp_sessao';
const COOKIE_DESAFIO = 'cashapp_desafio';

const SEGUNDOS_DE_SESSAO = 30 * 24 * 60 * 60; // 30 dias
const SEGUNDOS_DE_DESAFIO = 5 * 60; // 5 minutos

/**
 * O atributo "Secure" faz o navegador so mandar o cookie por
 * HTTPS. Em http://localhost isso impediria o login, e localhost
 * ja e tratado como contexto seguro pelos navegadores — por isso
 * ele acompanha o protocolo configurado.
 */
const COOKIE_SEGURO = config.passkey.origemEsperada.startsWith('https://');

let segredoEmMemoria = null;

// ---------------------------------------------------------------
// Segredo de assinatura
// ---------------------------------------------------------------

/**
 * Carrega (ou cria, no primeiro boot) o segredo que assina os
 * cookies. Fica em ./data/secret, criptografado como o resto.
 *
 * Chamado uma vez na subida da API.
 */
export async function prepararSegredo() {
  const registro = await atualizar(
    ARQUIVO_SEGREDO,
    (atual) =>
      atual ?? {
        chave: crypto.randomBytes(32).toString('base64'),
        criado_em: new Date().toISOString(),
      },
    'sessao',
  );

  segredoEmMemoria = Buffer.from(registro.chave, 'base64');
  return segredoEmMemoria;
}

function segredo() {
  if (!segredoEmMemoria) {
    throw new Error('prepararSegredo() precisa ser chamado antes de usar sessoes.');
  }
  return segredoEmMemoria;
}

// ---------------------------------------------------------------
// Assinatura
// ---------------------------------------------------------------

/** Empacota um objeto num token assinado: "<carga>.<assinatura>". */
function assinar(carga) {
  const corpo = Buffer.from(JSON.stringify(carga), 'utf8').toString('base64url');
  const assinatura = crypto.createHmac('sha256', segredo()).update(corpo).digest('base64url');
  return `${corpo}.${assinatura}`;
}

/**
 * Abre um token assinado. Devolve null se a assinatura nao bater,
 * se o formato estiver errado ou se ja tiver vencido.
 */
function abrir(token) {
  if (typeof token !== 'string' || token.length > 4096) return null;

  const separador = token.lastIndexOf('.');
  if (separador <= 0) return null;

  const corpo = token.slice(0, separador);
  const assinatura = token.slice(separador + 1);
  const esperada = crypto.createHmac('sha256', segredo()).update(corpo).digest('base64url');

  if (!iguaisEmTempoConstante(assinatura, esperada)) return null;

  try {
    const carga = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8'));
    if (typeof carga?.exp !== 'number' || carga.exp * 1000 <= Date.now()) return null;
    return carga;
  } catch {
    return null;
  }
}

function daquiASegundos(segundos) {
  return Math.floor(Date.now() / 1000) + segundos;
}

// ---------------------------------------------------------------
// Cookies
// ---------------------------------------------------------------

/** Le os cookies da requisicao num objeto simples. */
export function cookiesDe(req) {
  const mapa = {};
  const cabecalho = req.headers?.cookie;
  if (!cabecalho) return mapa;

  for (const parte of cabecalho.split(';')) {
    const igual = parte.indexOf('=');
    if (igual === -1) continue;
    const nome = parte.slice(0, igual).trim();
    if (!nome) continue;
    try {
      mapa[nome] = decodeURIComponent(parte.slice(igual + 1).trim());
    } catch {
      // Cookie com codificacao invalida: ignora em vez de derrubar.
    }
  }

  return mapa;
}

/**
 * Agenda um cookie para sair na resposta.
 *
 * Todos saem com HttpOnly (JavaScript da pagina nao consegue ler,
 * o que neutraliza roubo de sessao por XSS) e SameSite=Strict
 * (o navegador nao manda o cookie quando a requisicao parte de
 * outro site, o que neutraliza CSRF).
 */
export function definirCookie(res, nome, valor, { maxAgeSegundos } = {}) {
  const partes = [
    `${nome}=${encodeURIComponent(valor)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
  ];

  if (COOKIE_SEGURO) partes.push('Secure');
  if (maxAgeSegundos !== undefined) partes.push(`Max-Age=${maxAgeSegundos}`);

  if (!res.cookiesPendentes) res.cookiesPendentes = [];
  res.cookiesPendentes.push(partes.join('; '));
}

/** Apaga um cookie no navegador. */
export function limparCookie(res, nome) {
  definirCookie(res, nome, '', { maxAgeSegundos: 0 });
}

// ---------------------------------------------------------------
// Sessao do usuario
// ---------------------------------------------------------------

/** Entrega o cookie de sessao para um perfil recem-autenticado. */
export function abrirSessao(res, perfil) {
  const token = assinar({
    p: perfil.id,
    g: perfil.grupo_id,
    v: perfil.versao_sessao,
    exp: daquiASegundos(SEGUNDOS_DE_SESSAO),
  });

  definirCookie(res, COOKIE_SESSAO, token, { maxAgeSegundos: SEGUNDOS_DE_SESSAO });
}

export function fecharSessao(res) {
  limparCookie(res, COOKIE_SESSAO);
}

/**
 * Descobre quem esta falando com a API.
 *
 * Nao basta a assinatura bater: conferimos tambem se o perfil
 * ainda existe, se continua ativo e se a versao da sessao e a
 * atual. Um cookie valido de um perfil desativado nao entra.
 *
 * @returns {Promise<{perfil: object, grupo: object}|null>}
 */
export async function lerSessao(req) {
  const carga = abrir(cookiesDe(req)[COOKIE_SESSAO]);
  if (!carga) return null;

  const banco = await lerBanco();
  const perfil = perfilPorId(banco, carga.p);

  if (!perfil || !perfil.ativo) return null;
  if (perfil.versao_sessao !== carga.v) return null;
  if (perfil.grupo_id !== carga.g) return null;

  const grupo = grupoPorId(banco, perfil.grupo_id);
  if (!grupo) return null;

  return { perfil, grupo, banco };
}

/** Igual a lerSessao, mas recusa a requisicao em vez de devolver null. */
export async function exigirSessao(req) {
  const sessao = await lerSessao(req);
  if (!sessao) {
    throw new ErroHttp(401, 'Voce precisa entrar para continuar.', 'nao_autenticado');
  }
  return sessao;
}

/** Igual a exigirSessao, mas tambem exige que o perfil seja admin. */
export async function exigirAdmin(req) {
  const sessao = await exigirSessao(req);
  if (sessao.perfil.papel !== 'admin') {
    throw new ErroHttp(403, 'Só quem é administrador do grupo pode fazer isso.', 'sem_permissao');
  }
  return sessao;
}

/**
 * Exige uma permissao especifica.
 *
 * Este e o portao de verdade. Esconder um item do menu resolve a
 * experiencia, mas quem digitar o endereco na barra chega la do
 * mesmo jeito — quem barra e esta funcao, no servidor.
 *
 * @param {import('node:http').IncomingMessage} req
 * @param {string} chave  uma chave de lib/permissoes.js
 */
export async function exigirPermissao(req, chave) {
  const sessao = await exigirSessao(req);

  if (!pode(sessao.perfil, chave)) {
    const info = PERMISSOES[chave];
    throw new ErroHttp(
      403,
      info
        ? `Você não tem permissão para: ${info.rotulo.toLowerCase()}.`
        : 'Você não tem permissão para fazer isso.',
      'sem_permissao',
    );
  }

  return sessao;
}

// ---------------------------------------------------------------
// Desafio do WebAuthn
//
// Entre "pedir as opcoes" e "conferir a resposta" existe um
// desafio aleatorio que precisa ser lembrado. Guardamos ele num
// cookie assinado de 5 minutos em vez de uma tabela em memoria:
// nao vaza memoria, sobrevive a reinicio e nao da para forjar.
// ---------------------------------------------------------------

export function guardarDesafio(res, { desafio, tipo, perfilId = null, viaConvite = false }) {
  const token = assinar({
    d: desafio,
    t: tipo,
    pid: perfilId,
    // Marca que este cadastro veio de um convite. E o que permite
    // uma pessoa nova cadastrar a passkey dela sem ter sessao —
    // e SO ela, porque o servidor assinou este cookie depois de
    // conferir o codigo.
    conv: viaConvite,
    exp: daquiASegundos(SEGUNDOS_DE_DESAFIO),
  });

  definirCookie(res, COOKIE_DESAFIO, token, { maxAgeSegundos: SEGUNDOS_DE_DESAFIO });
}

/**
 * Recupera o desafio guardado, conferindo se e do tipo esperado.
 *
 * @param {import('node:http').IncomingMessage} req
 * @param {'registro'|'login'|'reautenticacao'} tipoEsperado
 */
export function lerDesafio(req, tipoEsperado) {
  const carga = abrir(cookiesDe(req)[COOKIE_DESAFIO]);

  if (!carga || carga.t !== tipoEsperado) {
    throw new ErroHttp(
      400,
      'O pedido expirou ou não foi iniciado corretamente. Tente de novo.',
      'desafio_invalido',
    );
  }

  return { desafio: carga.d, perfilId: carga.pid, viaConvite: carga.conv === true };
}

export function limparDesafio(res) {
  limparCookie(res, COOKIE_DESAFIO);
}

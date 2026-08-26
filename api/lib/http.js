/**
 * ===============================================================
 * Utilitarios de HTTP
 *
 * Pequenas funcoes para responder JSON, ler corpo de requisicao e
 * padronizar erros. Substituem o que um framework faria, em ~100
 * linhas e sem dependencia nenhuma.
 * ===============================================================
 */

import { emProducao } from './config.js';

/**
 * Tamanho maximo aceito no corpo de uma requisicao.
 *
 * 1 MB cobre com folga qualquer formulario do app. A importacao
 * de backup pede um limite proprio, bem maior, porque carrega
 * anos de lancamentos de uma vez.
 */
const LIMITE_CORPO_BYTES = 1024 * 1024;

/**
 * Cabecalhos de seguranca aplicados em toda resposta da API.
 * O nginx aplica os dele para o site; estes protegem a API mesmo
 * quando acessada direto.
 */
const CABECALHOS_SEGURANCA = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};

/**
 * Junta os cookies agendados durante a requisicao.
 *
 * lib/sessao.js empilha cookies em res.cookiesPendentes ao longo
 * do processamento; e aqui, no momento de responder, que eles
 * viram cabecalhos Set-Cookie de verdade.
 */
function cabecalhosDeCookie(res) {
  const pendentes = res.cookiesPendentes;
  return pendentes && pendentes.length > 0 ? { 'Set-Cookie': pendentes } : {};
}

/**
 * Responde com JSON.
 *
 * @param {import('node:http').ServerResponse} res
 * @param {number} status
 * @param {unknown} corpo
 */
export function responderJson(res, status, corpo) {
  const texto = JSON.stringify(corpo);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(texto),
    ...CABECALHOS_SEGURANCA,
    ...cabecalhosDeCookie(res),
  });
  res.end(texto);
}

/** Responde 204 (sucesso sem conteudo). */
export function responderVazio(res) {
  res.writeHead(204, { ...CABECALHOS_SEGURANCA, ...cabecalhosDeCookie(res) });
  res.end();
}

/**
 * Erro da aplicacao com status HTTP associado.
 * Lance isto de dentro de qualquer rota; o servidor traduz para
 * uma resposta JSON padronizada.
 */
export class ErroHttp extends Error {
  /**
   * @param {number} status  codigo HTTP (400, 401, 404, ...)
   * @param {string} mensagem  texto em portugues, mostravel ao usuario
   * @param {string} [codigo]  identificador estavel para o frontend tratar
   */
  constructor(status, mensagem, codigo) {
    super(mensagem);
    this.name = 'ErroHttp';
    this.status = status;
    this.codigo = codigo ?? 'erro_generico';
  }
}

/**
 * Converte qualquer erro numa resposta JSON.
 * Em producao, erros inesperados nao revelam detalhes internos.
 */
export function responderErro(res, erro) {
  if (erro instanceof ErroHttp) {
    return responderJson(res, erro.status, {
      erro: { codigo: erro.codigo, mensagem: erro.message },
    });
  }

  // Erro nao previsto: registra completo no log do servidor, mas
  // devolve mensagem generica para nao vazar caminho de arquivo,
  // versao de biblioteca, etc.
  console.error('[erro nao tratado]', erro);
  return responderJson(res, 500, {
    erro: {
      codigo: 'erro_interno',
      mensagem: 'Algo deu errado no servidor.',
      ...(emProducao ? {} : { detalhe: String(erro?.message ?? erro) }),
    },
  });
}

/**
 * Le e interpreta o corpo JSON da requisicao.
 * Recusa corpos grandes demais e JSON malformado.
 *
 * @param {import('node:http').IncomingMessage} req
 * @param {{limiteBytes?: number}} [opcoes]
 * @returns {Promise<unknown>}
 */
export async function lerCorpoJson(req, { limiteBytes = LIMITE_CORPO_BYTES } = {}) {
  const tipo = req.headers['content-type'] ?? '';
  if (!tipo.includes('application/json')) {
    throw new ErroHttp(415, 'O corpo da requisicao precisa ser JSON.', 'tipo_nao_suportado');
  }

  const pedacos = [];
  let total = 0;

  for await (const pedaco of req) {
    total += pedaco.length;
    if (total > limiteBytes) {
      throw new ErroHttp(413, 'Corpo da requisicao grande demais.', 'corpo_muito_grande');
    }
    pedacos.push(pedaco);
  }

  if (total === 0) return null;

  try {
    return JSON.parse(Buffer.concat(pedacos).toString('utf8'));
  } catch {
    throw new ErroHttp(400, 'O corpo da requisicao nao e um JSON valido.', 'json_invalido');
  }
}

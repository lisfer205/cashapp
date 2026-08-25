/**
 * ===============================================================
 * Validacao de entrada
 *
 * Regra que vale para o app inteiro: nada que chega do navegador
 * e confiavel. O frontend valida para dar boa experiencia; o
 * backend valida porque e o unico lugar que realmente conta.
 *
 * Qualquer coisa fora do esperado vira um erro 400 com mensagem
 * em portugues, pronta para aparecer na tela.
 * ===============================================================
 */

import { ErroHttp } from './http.js';

/**
 * Diz se o texto tem algum caractere de controle.
 *
 * Sao os codigos de 0 a 31 e o 127. Nao aparecem em nome de
 * pessoa nenhum, mas servem para baguncar log, quebrar linha no
 * meio de um campo e esconder texto na tela.
 *
 * Feito com comparacao numerica de proposito: uma expressao
 * regular aqui precisaria de caracteres invisiveis no codigo-fonte,
 * que somem em copia e cola e quebram sem ninguem perceber.
 */
function temCaractereDeControle(valor) {
  for (let i = 0; i < valor.length; i += 1) {
    const codigo = valor.charCodeAt(i);
    if (codigo < 32 || codigo === 127) return true;
  }
  return false;
}

/** Garante que o corpo recebido e um objeto. */
export function corpoObjeto(valor) {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) {
    throw new ErroHttp(400, 'Envie um objeto JSON no corpo da requisicao.', 'corpo_invalido');
  }
  return valor;
}

/**
 * Texto curto (nome de perfil, nome de grupo, descricao).
 *
 * @param {unknown} valor
 * @param {string} campo  nome amigavel, usado na mensagem de erro
 * @param {{min?: number, max?: number, obrigatorio?: boolean}} [opcoes]
 * @returns {string|null}
 */
export function texto(valor, campo, opcoes = {}) {
  const { min = 1, max = 120, obrigatorio = true } = opcoes;

  if (valor === undefined || valor === null || valor === '') {
    if (obrigatorio) throw new ErroHttp(400, `Informe ${campo}.`, 'campo_obrigatorio');
    return null;
  }

  if (typeof valor !== 'string') {
    throw new ErroHttp(400, `${maiuscula(campo)} precisa ser um texto.`, 'tipo_invalido');
  }

  // Normaliza acentos para uma forma unica: um nome com acento
  // digitado de dois jeitos diferentes vira a mesma coisa.
  const limpo = valor.normalize('NFC').trim();

  if (temCaractereDeControle(limpo)) {
    throw new ErroHttp(400, `${maiuscula(campo)} tem caracteres invalidos.`, 'texto_invalido');
  }
  if (limpo.length < min) {
    throw new ErroHttp(
      400,
      `${maiuscula(campo)} precisa ter pelo menos ${min} caractere${min > 1 ? 's' : ''}.`,
      'texto_curto',
    );
  }
  if (limpo.length > max) {
    throw new ErroHttp(
      400,
      `${maiuscula(campo)} pode ter no maximo ${max} caracteres.`,
      'texto_longo',
    );
  }

  return limpo;
}

/** Valor que precisa estar numa lista fechada. */
export function opcao(valor, campo, permitidos, padrao) {
  if ((valor === undefined || valor === null || valor === '') && padrao !== undefined) {
    return padrao;
  }
  if (!permitidos.includes(valor)) {
    throw new ErroHttp(
      400,
      `${maiuscula(campo)} precisa ser um destes: ${permitidos.join(', ')}.`,
      'opcao_invalida',
    );
  }
  return valor;
}

/** Cor em hexadecimal, no formato #rrggbb. */
export function corHex(valor, campo, padrao) {
  if (valor === undefined || valor === null || valor === '') {
    if (padrao !== undefined) return padrao;
    throw new ErroHttp(400, `Informe ${campo}.`, 'campo_obrigatorio');
  }
  if (typeof valor !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(valor)) {
    throw new ErroHttp(
      400,
      `${maiuscula(campo)} precisa ser uma cor no formato #rrggbb.`,
      'cor_invalida',
    );
  }
  return valor.toLowerCase();
}

/** Codigo de moeda no padrao internacional: tres letras (BRL, USD, EUR). */
export function codigoMoeda(valor, padrao = 'BRL') {
  if (valor === undefined || valor === null || valor === '') return padrao;
  if (typeof valor !== 'string' || !/^[A-Za-z]{3}$/.test(valor)) {
    throw new ErroHttp(400, 'A moeda precisa ter tres letras (BRL, USD, EUR...).', 'moeda_invalida');
  }
  return valor.toUpperCase();
}

/** Deixa a primeira letra maiuscula, para a mensagem de erro ficar apresentavel. */
function maiuscula(texto) {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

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

import { ErroHttp } from './erros.js';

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

/**
 * Numero inteiro dentro de uma faixa.
 *
 * Todo valor em dinheiro passa por aqui: eles trafegam em
 * centavos inteiros, e um decimal chegando do navegador e sinal
 * de que alguem esta mandando reais por engano.
 */
export function inteiro(valor, campo, opcoes = {}) {
  const { min = Number.MIN_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER, obrigatorio = true, padrao } = opcoes;

  if (valor === undefined || valor === null || valor === '') {
    if (padrao !== undefined) return padrao;
    if (obrigatorio) throw new ErroHttp(400, `Informe ${campo}.`, 'campo_obrigatorio');
    return null;
  }

  if (typeof valor !== 'number' || !Number.isInteger(valor)) {
    throw new ErroHttp(400, `${maiuscula(campo)} precisa ser um número inteiro.`, 'tipo_invalido');
  }
  if (valor < min) {
    throw new ErroHttp(400, `${maiuscula(campo)} não pode ser menor que ${min}.`, 'fora_da_faixa');
  }
  if (valor > max) {
    throw new ErroHttp(400, `${maiuscula(campo)} não pode ser maior que ${max}.`, 'fora_da_faixa');
  }

  return valor;
}

/** Numero com casas decimais (usado so em percentuais e taxas). */
export function numero(valor, campo, opcoes = {}) {
  const { min = -1e12, max = 1e12, obrigatorio = true, padrao } = opcoes;

  if (valor === undefined || valor === null || valor === '') {
    if (padrao !== undefined) return padrao;
    if (obrigatorio) throw new ErroHttp(400, `Informe ${campo}.`, 'campo_obrigatorio');
    return null;
  }

  if (typeof valor !== 'number' || !Number.isFinite(valor)) {
    throw new ErroHttp(400, `${maiuscula(campo)} precisa ser um número.`, 'tipo_invalido');
  }
  if (valor < min || valor > max) {
    throw new ErroHttp(400, `${maiuscula(campo)} está fora da faixa permitida.`, 'fora_da_faixa');
  }

  return valor;
}

/**
 * Data no formato AAAA-MM-DD.
 *
 * Confere que a data existe de verdade: 31 de fevereiro tem o
 * formato certo e mesmo assim nao e uma data.
 */
export function dataIso(valor, campo, opcoes = {}) {
  const { obrigatorio = true, padrao } = opcoes;

  if (valor === undefined || valor === null || valor === '') {
    if (padrao !== undefined) return padrao;
    if (obrigatorio) throw new ErroHttp(400, `Informe ${campo}.`, 'campo_obrigatorio');
    return null;
  }

  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    throw new ErroHttp(
      400,
      `${maiuscula(campo)} precisa estar no formato AAAA-MM-DD.`,
      'data_invalida',
    );
  }

  const [ano, mes, dia] = valor.split('-').map(Number);
  const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();

  if (ano < 1900 || ano > 2200 || mes < 1 || mes > 12 || dia < 1 || dia > ultimoDia) {
    throw new ErroHttp(400, `${maiuscula(campo)} não é uma data que existe.`, 'data_invalida');
  }

  return valor;
}

/** Verdadeiro ou falso, com padrao. */
export function booleano(valor, padrao = false) {
  if (valor === undefined || valor === null) return padrao;
  return valor === true;
}

/**
 * Identificador que precisa existir numa lista.
 *
 * E o que impede o navegador de mandar um lancamento apontando
 * para uma categoria de outro grupo — ou para uma que nao existe.
 */
export function referencia(valor, campo, idsValidos, opcoes = {}) {
  const { obrigatorio = true } = opcoes;

  if (valor === undefined || valor === null || valor === '') {
    if (obrigatorio) throw new ErroHttp(400, `Informe ${campo}.`, 'campo_obrigatorio');
    return null;
  }

  if (typeof valor !== 'string' || !idsValidos.includes(valor)) {
    throw new ErroHttp(400, `${maiuscula(campo)} não foi encontrado.`, 'referencia_invalida');
  }

  return valor;
}

/** Lista, com limite de tamanho para nao aceitar payload gigante. */
export function lista(valor, campo, opcoes = {}) {
  const { max = 500, obrigatorio = false } = opcoes;

  if (valor === undefined || valor === null) {
    if (obrigatorio) throw new ErroHttp(400, `Informe ${campo}.`, 'campo_obrigatorio');
    return [];
  }

  if (!Array.isArray(valor)) {
    throw new ErroHttp(400, `${maiuscula(campo)} precisa ser uma lista.`, 'tipo_invalido');
  }
  if (valor.length > max) {
    throw new ErroHttp(400, `${maiuscula(campo)} tem itens demais (máximo ${max}).`, 'lista_grande');
  }

  return valor;
}

/** Deixa a primeira letra maiuscula, para a mensagem de erro ficar apresentavel. */
function maiuscula(texto) {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

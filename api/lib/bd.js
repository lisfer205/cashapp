/**
 * ===============================================================
 * Banco de dados
 *
 * Sao dois tipos de arquivo, separados de proposito:
 *
 *   db.json            quem pode entrar: grupos, perfis e as
 *                      chaves PUBLICAS das passkeys
 *
 *   state-<grupo>.json o dinheiro: lancamentos, cartoes, metas,
 *                      patrimonio, emprestimos
 *
 * A separacao importa porque os dois tem ciclos de vida
 * diferentes. O db.json e pequeno e muda pouco; o state cresce o
 * ano inteiro. Alem disso, um dia da para restaurar so os dados
 * financeiros sem mexer em quem tem acesso a eles.
 *
 * Os dois sao criptografados em repouso (ver lib/cripto.js).
 * ===============================================================
 */

import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { atualizar, ler } from './armazenamento.js';
import {
  CATEGORIAS_DE_RECEITA,
  CATEGORIAS_PADRAO,
  CORES_DE_AVATAR,
} from './categorias-padrao.js';
import { usosPadrao } from './formas.js';
import { permissoesPadrao } from './permissoes.js';

const ARQUIVO_BD = 'db.json';
const VERSAO_BD = 1;
const VERSAO_ESTADO = 1;

// ---------------------------------------------------------------
// db.json — acesso
// ---------------------------------------------------------------

function bancoVazio() {
  return {
    versao: VERSAO_BD,
    criado_em: new Date().toISOString(),
    grupos: [],
    perfis: [],
    passkeys: [],
  };
}

/**
 * Ajusta dados gravados por versoes anteriores do app.
 *
 * Roda na LEITURA, e nao num script de migracao separado. Duas
 * razoes: nao existe uma janela de manutencao num app que roda no
 * servidor de casa de alguem, e assim um arquivo restaurado de um
 * backup antigo tambem se ajusta sozinho.
 *
 * Precisa ser idempotente: roda em toda leitura.
 */
function normalizarBanco(banco) {
  for (const perfil of banco.perfis ?? []) {
    // Perfis criados antes das permissoes granulares.
    if (perfil.papel !== 'admin' && !perfil.permissoes) {
      perfil.permissoes = permissoesPadrao();
    }
  }
  return banco;
}

/** Le o banco inteiro. Devolve a estrutura vazia se ainda nao existe. */
export async function lerBanco() {
  const conteudo = await ler(ARQUIVO_BD);
  return normalizarBanco(conteudo ?? bancoVazio());
}

/**
 * Le, altera e grava o banco sem janela para outra escrita entrar
 * no meio. A funcao recebe o banco e o altera no lugar.
 *
 * @param {(banco: object) => unknown | Promise<unknown>} alterar
 * @returns {Promise<object>} o banco ja gravado
 */
export async function atualizarBanco(alterar) {
  return atualizar(ARQUIVO_BD, async (atual) => {
    const banco = normalizarBanco(atual ?? bancoVazio());
    await alterar(banco);
    return banco;
  });
}

// ---------------------------------------------------------------
// state-<grupo>.json — acesso
// ---------------------------------------------------------------

function nomeDoEstado(grupoId) {
  return `state-${grupoId}.json`;
}

function estadoVazio(grupoId) {
  return {
    versao: VERSAO_ESTADO,
    grupo_id: grupoId,
    criado_em: new Date().toISOString(),
    categorias: [],
    formas_pagamento: [],
    lancamentos: [],
    metas: [],
    patrimonio: [],
    emprestimos: [],
  };
}

/**
 * Ajusta dados financeiros gravados por versoes anteriores.
 * Idempotente, pelo mesmo motivo de normalizarBanco().
 */
function normalizarEstado(estado) {
  /**
   * Antes existia um "bolso comum": a despesa marcada como
   * compartilhada saia do que sobrava depois das fatias pessoais,
   * sem pertencer a ninguem. Hoje toda despesa tem dono, e o que
   * era compartilhado vira divisao explicita entre pessoas.
   *
   * Um backup antigo restaurado cai aqui. Nao da para adivinhar
   * entre quem rachar -- os perfis nem moram neste arquivo --,
   * entao a despesa fica inteira com quem a registrou. E o
   * palpite menos errado: preserva o total do mes, que e o numero
   * que a pessoa ja leu, e deixa a correcao a um clique de editar.
   */
  for (const lancamento of estado.lancamentos ?? []) {
    if ('compartilhado' in lancamento) delete lancamento.compartilhado;
    if (lancamento.divisao === undefined) lancamento.divisao = null;
  }

  /**
   * O bem tinha um dono so, e "compartilhado" no lugar de dizer
   * de quem era. Vira uma lista de responsaveis -- vazia quando
   * era compartilhado, porque aqui nao da para saber quem sao os
   * perfis do grupo (eles moram no outro arquivo). Quem le
   * resolve a lista vazia como "todo mundo".
   */
  for (const bem of estado.patrimonio ?? []) {
    if (Array.isArray(bem.responsaveis)) continue;

    bem.responsaveis =
      bem.perfil_id && bem.perfil_id !== 'compartilhado' ? [bem.perfil_id] : [];
    delete bem.perfil_id;
  }

  for (const categoria of estado.categorias ?? []) {
    // Antes de existir categoria de receita, tudo era despesa.
    if (!categoria.tipo) categoria.tipo = 'despesa';
    if (categoria.tipo === 'receita') categoria.natureza = null;
  }

  /**
   * Grupos criados antes das categorias de receita ficariam sem
   * nenhuma, e a pessoa teria que cadastrar as catorze na mao
   * antes de lancar o primeiro salario.
   *
   * A marca "receitas_semeadas" garante que isso aconteca uma vez
   * so: quem arquivar todas depois nao vai ve-las voltando.
   */
  if (!estado.receitas_semeadas && (estado.categorias ?? []).length > 0) {
    const ordemInicial = estado.categorias.length;

    estado.categorias.push(
      ...CATEGORIAS_DE_RECEITA.map((categoria, indice) => ({
        id: randomUUID(),
        grupo_id: estado.grupo_id,
        ...categoria,
        tipo: 'receita',
        natureza: null,
        ordem: ordemInicial + indice,
        arquivado: false,
      })),
    );

    estado.receitas_semeadas = true;
  }

  for (const forma of estado.formas_pagamento ?? []) {
    // Antes, toda forma servia so para pagar.
    if (!Array.isArray(forma.usos) || forma.usos.length === 0) {
      forma.usos = usosPadrao(forma.tipo);
    }
  }

  return estado;
}

export async function lerEstado(grupoId) {
  const conteudo = await ler(nomeDoEstado(grupoId));
  return normalizarEstado(conteudo ?? estadoVazio(grupoId));
}

export async function atualizarEstado(grupoId, alterar) {
  return atualizar(nomeDoEstado(grupoId), async (atual) => {
    const estado = normalizarEstado(atual ?? estadoVazio(grupoId));
    await alterar(estado);
    return estado;
  });
}

// ---------------------------------------------------------------
// Consultas
// ---------------------------------------------------------------

/** O app ja passou pelo primeiro acesso? */
export function estaConfigurado(banco) {
  return banco.grupos.length > 0;
}

/** Existe pelo menos uma passkey cadastrada no sistema inteiro? */
export function temAlgumaPasskey(banco) {
  return banco.passkeys.length > 0;
}

export function grupoPorId(banco, id) {
  return banco.grupos.find((g) => g.id === id) ?? null;
}

export function perfilPorId(banco, id) {
  return banco.perfis.find((p) => p.id === id) ?? null;
}

export function passkeyPorId(banco, credencialId) {
  return banco.passkeys.find((k) => k.id === credencialId) ?? null;
}

export function passkeysDoPerfil(banco, perfilId) {
  return banco.passkeys.filter((k) => k.perfil_id === perfilId);
}

export function perfisDoGrupo(banco, grupoId, { incluirInativos = false } = {}) {
  return banco.perfis.filter(
    (p) => p.grupo_id === grupoId && (incluirInativos || p.ativo),
  );
}

// ---------------------------------------------------------------
// Criacao
// ---------------------------------------------------------------

/**
 * Cria um grupo novo (a unidade familiar).
 * Precisa ser chamado dentro de atualizarBanco().
 */
export function criarGrupo(banco, { nome, moeda }) {
  const grupo = {
    id: randomUUID(),
    nome,
    moeda,
    criado_em: new Date().toISOString(),
    // A Fase 3 preenche isto. Toda configuracao que muda com o
    // tempo vira uma versao com data de vigencia, nunca uma
    // sobrescrita — e o que mantem os resumos antigos corretos.
    configuracoes_versionadas: [],
  };

  banco.grupos.push(grupo);
  return grupo;
}

/**
 * Cria um perfil (uma pessoa dentro do grupo).
 * Precisa ser chamado dentro de atualizarBanco().
 */
export function criarPerfil(banco, { grupoId, nome, avatarCor, papel, permissoes }) {
  const usadas = banco.perfis.filter((p) => p.grupo_id === grupoId).length;

  const perfil = {
    id: randomUUID(),
    grupo_id: grupoId,
    nome,
    avatar_cor: avatarCor ?? CORES_DE_AVATAR[usadas % CORES_DE_AVATAR.length],
    papel,
    // Administrador nao guarda permissoes: ele pode tudo por
    // definicao (ver lib/permissoes.js).
    permissoes: papel === 'admin' ? null : (permissoes ?? permissoesPadrao()),
    // Preenchido quando o admin gera um convite para esta pessoa.
    convite: null,
    // Perfil nunca e apagado, so desativado. Apagar corromperia
    // todo resumo antigo em que ele aparece.
    ativo: true,
    criado_em: new Date().toISOString(),
    // Incrementar este numero invalida todas as sessoes abertas
    // do perfil de uma vez (util ao desativar alguem ou ao
    // remover uma passkey perdida).
    versao_sessao: 1,
  };

  banco.perfis.push(perfil);
  return perfil;
}

/**
 * Guarda a chave PUBLICA de uma passkey.
 *
 * A chave privada fica no aparelho e nunca chega ao servidor —
 * e justamente isso que torna a passkey mais segura que senha:
 * nao existe nada aqui para vazar.
 *
 * Precisa ser chamado dentro de atualizarBanco().
 */
export function criarPasskey(banco, { credencialId, perfilId, chavePublica, contador, transportes, tipoDispositivo, comBackup, apelido }) {
  const passkey = {
    id: credencialId,
    perfil_id: perfilId,
    chave_publica: chavePublica,
    // Alguns autenticadores incrementam um contador a cada uso.
    // Se ele voltar atras, e sinal de credencial clonada.
    contador,
    transportes: transportes ?? [],
    tipo_dispositivo: tipoDispositivo,
    com_backup: comBackup,
    apelido: apelido ?? 'Este dispositivo',
    criado_em: new Date().toISOString(),
    // Cadastrar ja e um uso: o aparelho acabou de assinar o
    // desafio. Comecar com "nunca usado" seria mentira.
    ultimo_uso_em: new Date().toISOString(),
  };

  banco.passkeys.push(passkey);
  return passkey;
}

/** Cria o estado financeiro inicial do grupo, com as categorias padrao. */
export async function prepararEstadoInicial(grupoId) {
  return atualizarEstado(grupoId, (estado) => {
    if (estado.categorias.length > 0) return;

    estado.categorias = CATEGORIAS_PADRAO.map((categoria, ordem) => ({
      id: randomUUID(),
      grupo_id: grupoId,
      ...categoria,
      ordem,
      arquivado: false,
    }));

    // Grupo novo ja nasce com as de receita. Sem esta marca, a
    // normalizacao da proxima leitura acharia que faltavam e
    // acrescentaria catorze duplicadas.
    estado.receitas_semeadas = true;
  });
}

// ---------------------------------------------------------------
// Convites
//
// Uma pessoa nova precisa de um caminho para cadastrar a propria
// passkey. Sem convite, ela abre o app e nao tem como se
// identificar — o perfil existe, mas ninguem consegue entrar
// nele.
//
// O codigo e guardado como HASH. Se alguem ler o arquivo de
// dados, encontra a impressao digital do convite, e nao o convite.
// ---------------------------------------------------------------

/** Quanto tempo um convite vale. */
const HORAS_DE_CONVITE = 72;

/** Alfabeto sem caracteres que se confundem lidos em voz alta. */
const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Gera um codigo curto, do tipo que da para ditar por telefone. */
export function gerarCodigoDeConvite() {
  const bytes = randomBytes(12);
  const letras = [...bytes].map((b) => ALFABETO[b % ALFABETO.length]);
  // Formato XXXX-XXXX-XXXX
  return `${letras.slice(0, 4).join('')}-${letras.slice(4, 8).join('')}-${letras.slice(8, 12).join('')}`;
}

export function hashDoConvite(codigo) {
  return createHash('sha256').update(codigo.trim().toUpperCase()).digest('base64');
}

/** Monta o registro que fica gravado no perfil. */
export function montarConvite(codigo, criadoPorPerfilId) {
  return {
    hash: hashDoConvite(codigo),
    criado_em: new Date().toISOString(),
    expira_em: new Date(Date.now() + HORAS_DE_CONVITE * 3600_000).toISOString(),
    criado_por_perfil_id: criadoPorPerfilId,
  };
}

/** Acha o perfil de um codigo, se ele ainda valer. */
export function perfilPorConvite(banco, codigo) {
  if (typeof codigo !== 'string' || codigo.trim().length < 8) return null;

  const hash = hashDoConvite(codigo);
  const agora = new Date().toISOString();

  return (
    banco.perfis.find(
      (perfil) =>
        perfil.convite?.hash === hash &&
        perfil.convite.expira_em > agora &&
        perfil.ativo &&
        // Convite serve para o primeiro acesso. Quem ja tem
        // passkey entra pela porta normal.
        !banco.passkeys.some((k) => k.perfil_id === perfil.id),
    ) ?? null
  );
}

export { CORES_DE_AVATAR, HORAS_DE_CONVITE };

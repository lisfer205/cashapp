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

import { randomUUID } from 'node:crypto';

import { atualizar, ler } from './armazenamento.js';
import { CATEGORIAS_PADRAO, CORES_DE_AVATAR } from './categorias-padrao.js';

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

/** Le o banco inteiro. Devolve a estrutura vazia se ainda nao existe. */
export async function lerBanco() {
  const conteudo = await ler(ARQUIVO_BD);
  return conteudo ?? bancoVazio();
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
    const banco = atual ?? bancoVazio();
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

export async function lerEstado(grupoId) {
  const conteudo = await ler(nomeDoEstado(grupoId));
  return conteudo ?? estadoVazio(grupoId);
}

export async function atualizarEstado(grupoId, alterar) {
  return atualizar(nomeDoEstado(grupoId), async (atual) => {
    const estado = atual ?? estadoVazio(grupoId);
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
export function criarPerfil(banco, { grupoId, nome, avatarCor, papel }) {
  const usadas = banco.perfis.filter((p) => p.grupo_id === grupoId).length;

  const perfil = {
    id: randomUUID(),
    grupo_id: grupoId,
    nome,
    avatar_cor: avatarCor ?? CORES_DE_AVATAR[usadas % CORES_DE_AVATAR.length],
    papel,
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
      arquivada: false,
    }));
  });
}

export { CORES_DE_AVATAR };

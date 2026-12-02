/**
 * ===============================================================
 * O modelo de dados
 *
 * No servidor antigo eram dois arquivos (db.json com quem entra,
 * state-<grupo>.json com o dinheiro). Agora um repositorio e um
 * grupo, e tudo vira uma colecao de registros com id -- o formato
 * que o armazem (src/nuvem/armazem.js) sabe guardar:
 *
 *   grupo              uma lista com UM registro so
 *   perfis
 *   categorias
 *   formas_pagamento
 *   lancamentos
 *   metas
 *   patrimonio
 *   emprestimos
 *
 * Sumiram as passkeys: sem servidor, nao ha quem confira a
 * assinatura delas. Quem tem a chave do grupo entra.
 * ===============================================================
 */

import { CATEGORIAS_PADRAO, CORES_DE_AVATAR } from './regras/categorias-padrao.js';
import { usosPadrao } from './regras/formas.js';
import { permissoesPadrao } from './regras/permissoes.js';

export const COLECOES = [
  'grupo',
  'perfis',
  'categorias',
  'formas_pagamento',
  'lancamentos',
  'metas',
  'patrimonio',
  'emprestimos',
];

/** As colecoes que vao e voltam no backup. */
export const COLECOES_FINANCEIRAS = [
  'categorias',
  'formas_pagamento',
  'lancamentos',
  'metas',
  'patrimonio',
  'emprestimos',
];

/**
 * Ajusta dados gravados por versoes anteriores do app.
 *
 * Roda a cada leitura e precisa ser idempotente e DETERMINISTICA
 * (nada de id aleatorio aqui dentro): a leitura acontece em todo
 * aparelho, a toda hora, e dois aparelhos normalizando o mesmo
 * dado precisam chegar ao mesmo resultado.
 *
 * O caso que importa e o backup antigo restaurado, que chega com
 * os formatos de antes.
 */
export function normalizarModelo(modelo) {
  for (const colecao of COLECOES) {
    if (!Array.isArray(modelo[colecao])) modelo[colecao] = [];
  }

  for (const perfil of modelo.perfis) {
    // Perfis criados antes das permissoes granulares.
    if (perfil.papel !== 'admin' && !perfil.permissoes) {
      perfil.permissoes = permissoesPadrao();
    }
  }

  for (const lancamento of modelo.lancamentos) {
    // O antigo "bolso comum": a despesa fica inteira com quem a
    // registrou (ver o porque em docs/ONDE-PARAMOS.md).
    if ('compartilhado' in lancamento) delete lancamento.compartilhado;
    if (lancamento.divisao === undefined) lancamento.divisao = null;
  }

  for (const bem of modelo.patrimonio) {
    if (Array.isArray(bem.responsaveis)) continue;
    bem.responsaveis = bem.perfil_id && bem.perfil_id !== 'compartilhado' ? [bem.perfil_id] : [];
    delete bem.perfil_id;
  }

  for (const categoria of modelo.categorias) {
    if (!categoria.tipo) categoria.tipo = 'despesa';
    if (categoria.tipo === 'receita') categoria.natureza = null;
  }

  for (const forma of modelo.formas_pagamento) {
    if (!Array.isArray(forma.usos) || forma.usos.length === 0) {
      forma.usos = usosPadrao(forma.tipo);
    }
  }

  return modelo;
}

/** O grupo do repositorio (existe um so). */
export function grupoDo(modelo) {
  return modelo.grupo[0] ?? null;
}

export function perfilPorId(modelo, id) {
  return modelo.perfis.find((p) => p.id === id) ?? null;
}

/**
 * Cria um perfil (uma pessoa dentro do grupo).
 *
 * @param {object} modelo  alterado no lugar
 * @param {{nome: string, avatarCor?: string, papel: string, permissoes?: object}} dados
 * @param {{id: () => string, agora: () => string}} gerar
 */
export function criarPerfil(modelo, { nome, avatarCor, papel, permissoes }, gerar) {
  const grupo = grupoDo(modelo);
  const usadas = modelo.perfis.length;

  const perfil = {
    id: gerar.id(),
    grupo_id: grupo.id,
    nome,
    avatar_cor: avatarCor ?? CORES_DE_AVATAR[usadas % CORES_DE_AVATAR.length],
    papel,
    // Administrador nao guarda permissoes: pode tudo por definicao.
    permissoes: papel === 'admin' ? null : (permissoes ?? permissoesPadrao()),
    convite: null,
    // Perfil nunca e apagado, so desativado. Apagar corromperia
    // todo resumo antigo em que ele aparece.
    ativo: true,
    criado_em: gerar.agora(),
  };

  modelo.perfis.push(perfil);
  return perfil;
}

/**
 * Os dados de um grupo que acabou de nascer: o grupo, quem o
 * criou (como administrador) e as categorias padrao.
 *
 * @param {{nomeGrupo: string, moeda: string, nomePerfil: string, cor?: string}} dados
 * @param {{id: () => string, agora: () => string}} gerar
 */
export function modeloInicial({ nomeGrupo, moeda, nomePerfil, cor }, gerar) {
  const modelo = normalizarModelo({});

  const grupo = {
    id: gerar.id(),
    nome: nomeGrupo,
    moeda,
    criado_em: gerar.agora(),
    // Toda configuracao que muda com o tempo vira uma versao com
    // data de vigencia, nunca uma sobrescrita.
    configuracoes_versionadas: [],
  };
  modelo.grupo.push(grupo);

  const admin = criarPerfil(modelo, { nome: nomePerfil, avatarCor: cor, papel: 'admin' }, gerar);

  modelo.categorias = CATEGORIAS_PADRAO.map((categoria, ordem) => ({
    id: gerar.id(),
    grupo_id: grupo.id,
    ...categoria,
    ordem,
    arquivado: false,
  }));

  return { modelo, grupo, admin };
}

/**
 * Gerador de ids e datas comum, para quando nao ha nada a refazer
 * (criar o grupo, por exemplo).
 */
export function geradorSimples() {
  return {
    id: () => crypto.randomUUID(),
    agora: () => new Date().toISOString(),
  };
}

export { CORES_DE_AVATAR };

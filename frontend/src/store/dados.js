/**
 * ===============================================================
 * Estado dos dados financeiros
 *
 * Carrega tudo do grupo numa chamada e mantem em memoria. As
 * telas leem daqui e chamam as acoes; nenhuma delas fala com a
 * API diretamente.
 *
 * Depois de cada escrita, recarregamos tudo.
 *
 * Sim, seria possivel atualizar so o item que mudou. Mas um
 * lancamento parcelado cria 12 registros, um aporte muda a meta
 * inteira, e desativar um perfil mexe em varias coisas ao mesmo
 * tempo. Recarregar e algumas dezenas de kilobytes numa rede
 * local, e elimina de vez a classe de bug em que a tela mostra
 * uma coisa e o arquivo tem outra.
 * ===============================================================
 */

import { create } from 'zustand';

import { pedir } from '../lib/api.js';
import { usarPasskey } from '../lib/passkey.js';

/** Caminho da API para cada colecao. */
const CAMINHOS = {
  lancamentos: '/api/lancamentos',
  categorias: '/api/categorias',
  formas_pagamento: '/api/formas-pagamento',
  metas: '/api/metas',
  patrimonio: '/api/patrimonio',
  emprestimos: '/api/emprestimos',
};

const VAZIO = {
  grupo: null,
  perfil: null,
  perfis: [],
  /** As permissoes de quem esta logado, ja resolvidas pelo servidor. */
  permissoes: {},
  /** O catalogo vem do servidor, para nao existir copia divergente aqui. */
  catalogoDePermissoes: null,
  catalogoDeFormas: [],
  categorias: [],
  formas_pagamento: [],
  lancamentos: [],
  metas: [],
  patrimonio: [],
  emprestimos: [],
};

export const useDados = create((definir, obter) => ({
  ...VAZIO,

  carregado: false,
  carregando: false,
  salvando: false,
  erro: null,

  limparErro() {
    definir({ erro: null });
  },

  /** Busca tudo do servidor. */
  async carregar({ silencioso = false } = {}) {
    if (!silencioso) definir({ carregando: true, erro: null });

    try {
      const dados = await pedir('/api/dados');
      definir({ ...dados, carregado: true, carregando: false, erro: null });
      return dados;
    } catch (erro) {
      definir({ carregando: false, erro: erro.message });
      throw erro;
    }
  },

  /** Zera tudo (usado ao sair). */
  esquecer() {
    definir({ ...VAZIO, carregado: false });
  },

  /**
   * Executa uma escrita e recarrega.
   *
   * Concentrar isto num lugar so garante que nenhuma acao esqueça
   * de recarregar nem de tratar o erro.
   */
  async _escrever(executar) {
    definir({ salvando: true, erro: null });

    try {
      const resultado = await executar();
      await obter().carregar({ silencioso: true });
      return resultado;
    } catch (erro) {
      definir({ erro: erro.message });
      throw erro;
    } finally {
      definir({ salvando: false });
    }
  },

  // -------------------------------------------------------------
  // Colecoes
  // -------------------------------------------------------------

  async criar(colecao, dados) {
    return obter()._escrever(() =>
      pedir(CAMINHOS[colecao], { metodo: 'POST', corpo: dados }),
    );
  },

  async atualizar(colecao, id, dados) {
    return obter()._escrever(() =>
      pedir(`${CAMINHOS[colecao]}/${id}`, { metodo: 'PATCH', corpo: dados }),
    );
  },

  async arquivar(colecao, id) {
    return obter()._escrever(() =>
      pedir(`${CAMINHOS[colecao]}/${id}`, { metodo: 'DELETE' }),
    );
  },

  /** Compra parcelada: varios lancamentos de uma vez. */
  async criarLote(lancamentos) {
    return obter()._escrever(() =>
      pedir('/api/lancamentos/lote', { metodo: 'POST', corpo: { lancamentos } }),
    );
  },

  // -------------------------------------------------------------
  // Historicos
  // -------------------------------------------------------------

  async aportar(metaId, aporte) {
    return obter()._escrever(() =>
      pedir(`/api/metas/${metaId}/aportes`, { metodo: 'POST', corpo: aporte }),
    );
  },

  async avaliar(bemId, avaliacao) {
    return obter()._escrever(() =>
      pedir(`/api/patrimonio/${bemId}/avaliacoes`, { metodo: 'POST', corpo: avaliacao }),
    );
  },

  async pagarEmprestimo(emprestimoId, pagamento) {
    return obter()._escrever(() =>
      pedir(`/api/emprestimos/${emprestimoId}/pagamentos`, { metodo: 'POST', corpo: pagamento }),
    );
  },

  // -------------------------------------------------------------
  // Configuracao, grupo e perfis
  // -------------------------------------------------------------

  /**
   * Cria uma VERSAO nova da configuracao.
   *
   * Nunca substitui a anterior: e assim que o resumo do mes
   * passado continua batendo depois de mudar as regras hoje.
   */
  async salvarConfiguracao(versao) {
    return obter()._escrever(() =>
      pedir('/api/configuracoes', { metodo: 'POST', corpo: versao }),
    );
  },

  async salvarGrupo(dados) {
    return obter()._escrever(() => pedir('/api/grupo', { metodo: 'PATCH', corpo: dados }));
  },

  /**
   * Cria o perfil e devolve o codigo de convite.
   *
   * O codigo aparece uma vez só: depois disso o servidor guarda
   * apenas o hash. Se a pessoa perder, gera-se outro.
   */
  async criarPerfil(dados) {
    return obter()._escrever(() => pedir('/api/perfis', { metodo: 'POST', corpo: dados }));
  },

  async gerarConvite(perfilId) {
    return obter()._escrever(() =>
      pedir(`/api/perfis/${perfilId}/convite`, { metodo: 'POST' }),
    );
  },

  async definirPermissoes(perfilId, permissoes) {
    return obter()._escrever(() =>
      pedir(`/api/perfis/${perfilId}/permissoes`, { metodo: 'PATCH', corpo: { permissoes } }),
    );
  },

  /**
   * Transfere a administracao.
   *
   * Pede a passkey de novo antes de mandar: estar logado prova
   * que voce entrou algum dia, isto prova que e voce, agora.
   */
  async transferirAdmin(perfilId) {
    return obter()._escrever(async () => {
      const { opcoes } = await pedir('/api/auth/reautenticar/opcoes', { metodo: 'POST' });
      const resposta = await usarPasskey(opcoes);

      return pedir(`/api/perfis/${perfilId}/transferir-admin`, {
        metodo: 'POST',
        corpo: { resposta },
      });
    });
  },

  /**
   * Busca o backup no servidor.
   *
   * Vem de la, e nao montado com o que a tela tem em memoria:
   * quem nao pode ver o patrimonio recebe a lista vazia, e um
   * backup montado aqui sairia incompleto sem ninguem perceber.
   */
  async buscarBackup() {
    return pedir('/api/backup');
  },

  async atualizarPerfil(id, dados) {
    return obter()._escrever(() =>
      pedir(`/api/perfis/${id}`, { metodo: 'PATCH', corpo: dados }),
    );
  },

  async desativarPerfil(id) {
    return obter()._escrever(() => pedir(`/api/perfis/${id}`, { metodo: 'DELETE' }));
  },
}));

// ---------------------------------------------------------------
// Seletores
//
// Funcoes pequenas que respondem perguntas frequentes sobre o
// estado. Ficam aqui, e nao espalhadas pelas telas.
// ---------------------------------------------------------------

/**
 * Esta pessoa pode fazer isto?
 *
 * Serve para esconder o que ela não pode usar. Quem realmente
 * barra é o servidor — esconder aqui é cortesia, não tranca.
 */
export function podeFazer(estado, chave) {
  if (estado.perfil?.papel === 'admin') return true;
  return estado.permissoes?.[chave] === true;
}

/** Só as categorias que ainda estão em uso. */
export function categoriasAtivas(estado) {
  return estado.categorias.filter((c) => !c.arquivado);
}

/**
 * As categorias de um tipo de lançamento.
 *
 * Categoria de receita não aparece num lançamento de despesa e
 * vice-versa: misturar deixaria a lista com o dobro do tamanho,
 * metade dela sem sentido para o que a pessoa está registrando.
 */
export function categoriasDe(estado, tipo) {
  return categoriasAtivas(estado).filter((c) => (c.tipo ?? 'despesa') === tipo);
}

/** Só as formas de pagamento ativas. */
export function formasAtivas(estado) {
  return estado.formas_pagamento.filter((f) => !f.arquivado && f.ativo !== false);
}

/**
 * As formas que servem para um uso.
 *
 * @param {object} estado
 * @param {'pagamento'|'recebimento'} uso
 */
export function formasDeUso(estado, uso) {
  return formasAtivas(estado).filter((f) => (f.usos ?? ['pagamento']).includes(uso));
}

/** Só os cartões de crédito ativos. */
export function cartoesDeCredito(estado) {
  return formasAtivas(estado).filter((f) => f.tipo === 'cartao_credito');
}

/** Só os perfis que ainda participam. */
export function perfisAtivos(estado) {
  return estado.perfis.filter((p) => p.ativo);
}

/** Só o que não foi arquivado, para qualquer coleção. */
export function ativos(lista) {
  return (lista ?? []).filter((item) => !item.arquivado);
}

/** Mapa id -> item, para consultas rápidas nas listas. */
export function porId(lista) {
  return new Map((lista ?? []).map((item) => [item.id, item]));
}

/** O histórico de configuração do grupo. */
export function configuracoes(estado) {
  return estado.grupo?.configuracoes_versionadas ?? [];
}

/** A pessoa logada é administradora do grupo? */
export function ehAdmin(estado) {
  return estado.perfil?.papel === 'admin';
}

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
 * tempo. Recarregar agora nem passa pela rede -- o servidor roda
 * no proprio navegador --, e elimina de vez a classe de bug em que
 * a tela mostra uma coisa e os dados tem outra.
 *
 * Escrever tambem nao espera a rede: o servidor local aceita na
 * hora e envia ao GitHub em segundo plano. "envio" conta como
 * esse envio esta, para a tela mostrar (ver IndicadorDeEnvio).
 * ===============================================================
 */

import { create } from 'zustand';

import { pedir } from '../lib/api.js';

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

  /** Como esta o envio ao GitHub: o que falta, se deu erro. */
  envio: { pendentes: 0, enviando: false, erro: null, recusados: [], desatualizado: false, contato: null },

  /** O motor em uso, para as acoes sobre o envio. */
  _motor: null,
  _desligar: null,

  /**
   * Liga o store ao servidor local: a cada novidade (de outra
   * pessoa, ou de um envio que terminou), a tela se atualiza
   * sozinha.
   */
  ligar(motor) {
    obter()._desligar?.();

    const desligar = motor.assinar((tipo) => {
      if (tipo === 'envio') definir({ envio: motor.estado() });
      if (tipo === 'dados' && obter().carregado) {
        obter()
          .carregar({ silencioso: true })
          .catch(() => {});
      }
    });

    definir({ _motor: motor, _desligar: desligar, envio: motor.estado() });
  },

  /** Envia de novo agora (depois de a pessoa resolver o problema). */
  tentarEnviarDeNovo() {
    return obter()._motor?.tentarDeNovo();
  },

  /** A pessoa leu os avisos de alteracao recusada. */
  dispensarRecusados() {
    obter()._motor?.dispensarRecusados();
  },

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
    obter()._desligar?.();
    definir({
      ...VAZIO,
      carregado: false,
      _motor: null,
      _desligar: null,
      envio: { pendentes: 0, enviando: false, erro: null, recusados: [], desatualizado: false, contato: null },
    });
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
  /**
   * Cria ou edita uma meta e, se pedido, grava o percentual da renda
   * dela numa versão nova do orçamento — tudo numa escrita só, para
   * a tela recarregar uma vez com os dois prontos.
   *
   * @param {{id?: string, dados: object, versao?: (metaId: string) => object}} pedido
   *   versao recebe o id da meta (que na criação só existe depois)
   */
  async salvarMeta({ id, dados, versao }) {
    return obter()._escrever(async () => {
      const resposta = id
        ? await pedir(`/api/metas/${id}`, { metodo: 'PATCH', corpo: dados })
        : await pedir('/api/metas', { metodo: 'POST', corpo: dados });

      const metaId = id ?? resposta?.item?.id;
      if (versao && metaId) {
        await pedir('/api/configuracoes', { metodo: 'POST', corpo: versao(metaId) });
      }
      return resposta;
    });
  },

  /** Paga (toda ou parte de) uma fatura de cartão. */
  async pagarFatura(cartaoId, pagamento) {
    return obter()._escrever(() =>
      pedir(`/api/formas-pagamento/${cartaoId}/pagamentos`, { metodo: 'POST', corpo: pagamento }),
    );
  },

  /** Desfaz um pagamento de fatura lançado errado. */
  async desfazerPagamentoDeFatura(cartaoId, pagamentoId) {
    return obter()._escrever(() =>
      pedir(`/api/formas-pagamento/${cartaoId}/pagamentos/${pagamentoId}`, { metodo: 'DELETE' }),
    );
  },

  /**
   * Fecha a conferência: lança os ajustes e, se for a do mês,
   * registra que o mês foi conferido — numa escrita só.
   *
   * @param {{ajustes: object[], conferencia: object|null}} pedido
   */
  async concluirConferencia({ ajustes, conferencia }) {
    return obter()._escrever(async () => {
      for (const ajuste of ajustes) {
        await pedir('/api/lancamentos', { metodo: 'POST', corpo: ajuste });
      }
      if (conferencia) {
        await pedir('/api/conferencias', { metodo: 'POST', corpo: conferencia });
      }
    });
  },

  async salvarConfiguracao(versao) {
    return obter()._escrever(() =>
      pedir('/api/configuracoes', { metodo: 'POST', corpo: versao }),
    );
  },

  /** Foto de perfil desta pessoa (data URL já reduzida, ou null). */
  async salvarFoto(foto) {
    return obter()._escrever(() => pedir('/api/eu/foto', { metodo: 'PATCH', corpo: { foto } }));
  },

  /** Modo e cor de destaque desta pessoa (ver store/aparencia.js). */
  async salvarAparencia(aparencia) {
    return obter()._escrever(() =>
      pedir('/api/eu/aparencia', { metodo: 'PATCH', corpo: aparencia }),
    );
  },

  async salvarGrupo(dados) {
    return obter()._escrever(() => pedir('/api/grupo', { metodo: 'PATCH', corpo: dados }));
  },

  /**
   * Cria o perfil, ja marcado com "convite pendente". O link do
   * convite e montado na tela (servidor/acesso.js).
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
   * Antes pedia a passkey de novo. Sem servidor para conferir a
   * assinatura, isso nao protegeria nada; a confirmacao e a da
   * propria tela.
   */
  async transferirAdmin(perfilId) {
    return obter()._escrever(() =>
      pedir(`/api/perfis/${perfilId}/transferir-admin`, { metodo: 'POST' }),
    );
  },

  /**
   * Busca o backup no servidor local.
   *
   * Vem de la, e nao montado com o que a tela tem em memoria:
   * quem nao pode ver o patrimonio recebe a lista vazia na tela, e
   * um backup montado com ela sairia incompleto sem ninguem
   * perceber.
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

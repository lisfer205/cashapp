/**
 * ===============================================================
 * Estado da sessao
 *
 * Uma unica fonte de verdade sobre a que grupo este aparelho
 * pertence e em que tela ele deve estar. Os estados:
 *
 *   carregando     abrindo os dados no GitHub
 *   boas-vindas    aparelho sem grupo: criar, convite ou recuperar
 *   guardar-chave  grupo recem-criado; mostra a chave para guardar
 *   convite        mostra o grupo de um convite e pede confirmacao
 *   logado         tudo certo
 *   falha          nao deu para abrir os dados (internet, chave...)
 *
 * Nao existe mais "entrar" e "sair" a cada uso: sem servidor, nao
 * ha sessao que expire. O aparelho entra no grupo uma vez, e fica.
 * ===============================================================
 */

import { create } from 'zustand';

import { definirServidor, pedir, servidorAtual } from '../lib/api.js';
import {
  conviteNoEndereco,
  criarGrupo as criarGrupoNoGitHub,
  espiarGrupo,
  limparEndereco,
  testarTokenNovo,
} from '../servidor/acesso.js';
import {
  abrirServidor,
  esquecerAparelho,
  fecharServidor,
  guardarAparelho,
  lerAparelho,
} from '../servidor/conectar.js';
import { CORES_DE_AVATAR } from '../servidor/modelo.js';
import { useDados } from './dados.js';

const FORA = { perfil: null, grupo: null, perfis: [] };

export const useSessao = create((definir, obter) => ({
  estado: 'carregando',
  ...FORA,
  coresDisponiveis: CORES_DE_AVATAR,

  /** A chave recem-criada, enquanto a tela de guardar estiver aberta. */
  chaveNova: null,

  /**
   * O convite em analise: credenciais, de quem e, e o que o grupo
   * tem (nome e pessoas), para a tela pedir confirmacao.
   */
  convite: null,

  /** Alguma acao esta em andamento (trava os botoes). */
  ocupado: false,
  /** Mensagem de erro da ultima acao, para mostrar na tela. */
  erro: null,

  limparErro() {
    definir({ erro: null });
  },

  /**
   * Descobre em que pe estamos. Chamado assim que o app abre.
   *
   * Um convite no endereco tem prioridade: quem tocou num link de
   * convite quer entrar naquele grupo, mesmo que o aparelho ja
   * esteja em outro.
   */
  async iniciar() {
    const doEndereco = conviteNoEndereco();
    limparEndereco();

    if (doEndereco) {
      await obter().analisarConvite(doEndereco);
      return;
    }

    definir({ estado: 'carregando', erro: null });

    let motor;
    try {
      motor = await abrirServidor();
    } catch (erro) {
      definir({ estado: 'falha', erro: erro.message });
      return;
    }

    definirServidor(motor);

    if (!motor) {
      definir({ estado: 'boas-vindas', ...FORA, erro: null });
      return;
    }

    useDados.getState().ligar(motor);

    try {
      await obter().recarregar();
    } catch (erro) {
      // 401: o perfil deste aparelho foi desativado por alguem.
      definir({ estado: 'falha', erro: erro.message });
    }
  },

  /** Recarrega quem esta usando o aparelho. */
  async recarregar() {
    const eu = await pedir('/api/eu');
    definir({
      estado: 'logado',
      perfil: eu.perfil,
      grupo: eu.grupo,
      perfis: eu.perfis,
      erro: null,
    });
  },

  // -------------------------------------------------------------
  // Criar o grupo
  // -------------------------------------------------------------

  /**
   * Prepara o repositorio e liga este aparelho a ele, como
   * administrador. Em seguida mostra a chave para guardar.
   */
  async criarGrupo(dados) {
    definir({ ocupado: true, erro: null });

    try {
      const { configuracao, chave } = await criarGrupoNoGitHub(dados);
      // Guarda ja: se o app fechar na tela da chave, o aparelho
      // continua ligado ao grupo.
      guardarAparelho(configuracao);
      definir({ estado: 'guardar-chave', chaveNova: chave });
    } catch (erro) {
      definir({ erro: erro.message });
    } finally {
      definir({ ocupado: false });
    }
  },

  /** A pessoa guardou a chave. Segue para o app. */
  async concluirCriacao() {
    definir({ chaveNova: null });
    await obter().iniciar();
  },

  // -------------------------------------------------------------
  // Convite e recuperacao
  // -------------------------------------------------------------

  /**
   * Abre o grupo de um convite (ou da recuperacao) para mostrar
   * o nome e as pessoas, ANTES de ligar o aparelho a ele.
   *
   * @param {{credenciais: object, perfilId?: string}} convite
   *   Sem perfilId (recuperacao), a pessoa escolhe quem e.
   * @returns {Promise<boolean>} se deu certo
   */
  async analisarConvite({ credenciais, perfilId = null }) {
    definir({ ocupado: true, erro: null });

    try {
      const { grupo, perfis } = await espiarGrupo(credenciais);

      if (perfilId && !perfis.some((p) => p.id === perfilId)) {
        throw new Error(
          'Este convite é de um perfil que não está mais ativo no grupo. Peça um convite novo.',
        );
      }

      definir({ estado: 'convite', convite: { credenciais, perfilId, grupo, perfis } });
      return true;
    } catch (erro) {
      // Volta para onde da para tentar de novo, com o motivo.
      await voltar(definir, obter, erro.message);
      return false;
    } finally {
      definir({ ocupado: false });
    }
  },

  /**
   * Confirma: este aparelho passa a ser de "perfilId" neste grupo.
   * Se ja estava em outro grupo, sai dele.
   */
  async aceitarConvite(perfilId) {
    const { convite } = obter();
    if (!convite) return;

    definir({ ocupado: true, erro: null });

    desligarAtual();
    guardarAparelho({ ...convite.credenciais, perfilId });
    definir({ convite: null });

    await obter().iniciar();

    if (obter().estado === 'logado') {
      // Tira a marca de "convite pendente" da lista de pessoas.
      // Sem internet, vai na fila e sai depois.
      await pedir('/api/eu/entrou', { metodo: 'POST' }).catch(() => {});
    }

    definir({ ocupado: false });
  },

  async cancelarConvite() {
    definir({ convite: null });
    await voltar(definir, obter, null);
  },

  /**
   * Troca a chave de acesso do GitHub deste aparelho. So grava
   * depois de conferir que a nova abre o grupo.
   *
   * @throws {Error} com a mensagem pronta, se a chave nova nao abrir
   */
  async trocarToken(token) {
    const atual = lerAparelho();
    const nova = await testarTokenNovo(atual, token);

    desligarAtual();
    guardarAparelho(nova);
    await obter().iniciar();
  },

  // -------------------------------------------------------------
  // Sair do grupo neste aparelho
  // -------------------------------------------------------------

  /**
   * Desliga este aparelho do grupo. Para voltar, so com um convite
   * novo ou com a chave. A tela avisa antes -- e avisa mais alto se
   * houver alteracao que ainda nao chegou ao GitHub.
   */
  desconectar() {
    desligarAtual();
    esquecerAparelho();
    definir({ estado: 'boas-vindas', ...FORA, convite: null, erro: null });
  },
}));

/**
 * Volta de um convite que falhou ou foi cancelado.
 *
 * Se o aparelho ja tinha grupo, volta para ele -- abrindo-o, se o
 * convite chegou pelo link antes de o grupo ter sido aberto.
 */
async function voltar(definir, obter, erro) {
  if (servidorAtual()) {
    definir({ estado: 'logado', erro });
  } else if (lerAparelho()) {
    await obter().iniciar();
    if (erro) definir({ erro });
  } else {
    definir({ estado: 'boas-vindas', erro });
  }
}

/** Para o motor atual e limpa os dados da memoria. */
function desligarAtual() {
  fecharServidor(servidorAtual());
  definirServidor(null);
  // Sem isto, trocar de grupo mostraria por um instante os numeros
  // do grupo anterior.
  useDados.getState().esquecer();
}

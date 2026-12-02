/**
 * ===============================================================
 * Estado da sessao
 *
 * Uma unica fonte de verdade sobre quem esta usando o app e em
 * que tela ele deve estar. Os componentes so leem daqui e chamam
 * as acoes; nenhum deles fala direto com a API de autenticacao.
 *
 * Os quatro estados possiveis:
 *
 *   carregando       ainda perguntando ao servidor
 *   primeiro-acesso  servidor vazio, precisa criar o grupo
 *   deslogado        ja configurado, falta entrar
 *   logado           tudo certo
 *   falha            nao deu para falar com o servidor
 * ===============================================================
 */

import { create } from 'zustand';

import { ErroDaApi, definirServidor, pedir } from '../lib/api.js';
import { criarPasskey, usarPasskey } from '../lib/passkey.js';
import { abrirServidor } from '../servidor/conectar.js';
import { CORES_DE_AVATAR } from '../servidor/modelo.js';
import { useDados } from './dados.js';

export const useSessao = create((definir, obter) => ({
  estado: 'carregando',
  perfil: null,
  grupo: null,
  perfis: [],
  passkeys: [],
  coresDisponiveis: [],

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
   * Perguntar "quem sou eu" antes de qualquer outra coisa e o que
   * faz a sessao sobreviver a um F5.
   */
  async iniciar() {
    definir({ estado: 'carregando', erro: null });

    /**
     * Primeiro, abrir os dados deste aparelho no GitHub. E aqui que
     * aparecem os problemas de verdade: sem internet, chave de
     * acesso vencida, chave de criptografia errada.
     */
    let motor;
    try {
      motor = await abrirServidor();
    } catch (erro) {
      definir({ estado: 'falha', erro: erro.message });
      return;
    }

    definirServidor(motor);

    if (!motor) {
      // Aparelho ainda nao ligado a nenhum grupo.
      definir({ estado: 'primeiro-acesso', coresDisponiveis: CORES_DE_AVATAR, erro: null });
      return;
    }

    useDados.getState().ligar(motor);

    try {
      const eu = await pedir('/api/eu');
      definir({
        estado: 'logado',
        perfil: eu.perfil,
        grupo: eu.grupo,
        perfis: eu.perfis,
        passkeys: eu.passkeys,
        erro: null,
      });
      return;
    } catch (erro) {
      // 401 nao e problema: so quer dizer que ninguem entrou ainda.
      if (!(erro instanceof ErroDaApi) || erro.status !== 401) {
        definir({ estado: 'falha', erro: erro.message });
        return;
      }
    }

    try {
      const configuracao = await pedir('/api/configuracao/estado');
      definir({
        estado: configuracao.configurado ? 'deslogado' : 'primeiro-acesso',
        coresDisponiveis: configuracao.coresDisponiveis ?? [],
        erro: null,
      });
    } catch (erro) {
      definir({ estado: 'falha', erro: erro.message });
    }
  },

  /** Recarrega os dados de quem esta logado. */
  async recarregar() {
    const eu = await pedir('/api/eu');
    definir({
      estado: 'logado',
      perfil: eu.perfil,
      grupo: eu.grupo,
      perfis: eu.perfis,
      passkeys: eu.passkeys,
      erro: null,
    });
  },

  /**
   * Primeiro acesso: cria o grupo, o perfil admin e cadastra a
   * passkey. Os tres passos sao um so do ponto de vista de quem
   * usa — se qualquer um falhar, da para tentar de novo sem
   * duplicar nada.
   */
  async cadastrar({ nomeGrupo, moeda, nomePerfil, cor }) {
    definir({ ocupado: true, erro: null });

    try {
      const { opcoes } = await pedir('/api/configuracao/inicial', {
        metodo: 'POST',
        corpo: {
          grupo: { nome: nomeGrupo, moeda },
          perfil: { nome: nomePerfil, cor },
        },
      });

      // Aqui o navegador assume: aparece a janela do Windows Hello,
      // do Face ID ou do gerenciador de senhas.
      const resposta = await criarPasskey(opcoes);

      await pedir('/api/auth/registro/verificar', {
        metodo: 'POST',
        corpo: { resposta },
      });

      await obter().recarregar();
    } catch (erro) {
      definir({ erro: erro.message });
    } finally {
      definir({ ocupado: false });
    }
  },

  /** Entrar com uma passkey ja cadastrada. */
  async entrar() {
    definir({ ocupado: true, erro: null });

    try {
      const { opcoes } = await pedir('/api/auth/login/opcoes', { metodo: 'POST' });
      const resposta = await usarPasskey(opcoes);

      await pedir('/api/auth/login/verificar', {
        metodo: 'POST',
        corpo: { resposta },
      });

      await obter().recarregar();
    } catch (erro) {
      definir({ erro: erro.message });
    } finally {
      definir({ ocupado: false });
    }
  },

  /**
   * Primeiro acesso de quem foi convidado.
   *
   * O código prova quem a pessoa é; a passkey passa a provar dali
   * em diante. Sem este caminho, um perfil criado pelo admin
   * ficaria existindo sem que ninguém conseguisse entrar nele.
   */
  async entrarComConvite(codigo) {
    definir({ ocupado: true, erro: null });

    try {
      const { opcoes } = await pedir('/api/auth/convite', {
        metodo: 'POST',
        corpo: { codigo: codigo.trim().toUpperCase() },
      });

      const resposta = await criarPasskey(opcoes);

      await pedir('/api/auth/registro/verificar', {
        metodo: 'POST',
        corpo: { resposta },
      });

      await obter().recarregar();
    } catch (erro) {
      definir({ erro: erro.message });
    } finally {
      definir({ ocupado: false });
    }
  },

  /** Cadastrar mais um aparelho no perfil de quem ja esta logado. */
  async adicionarDispositivo(apelido) {
    definir({ ocupado: true, erro: null });

    try {
      const { opcoes } = await pedir('/api/auth/registro/opcoes', { metodo: 'POST' });
      const resposta = await criarPasskey(opcoes);

      await pedir('/api/auth/registro/verificar', {
        metodo: 'POST',
        corpo: { resposta, apelido },
      });

      await obter().recarregar();
    } catch (erro) {
      definir({ erro: erro.message });
    } finally {
      definir({ ocupado: false });
    }
  },

  async sair() {
    definir({ ocupado: true, erro: null });

    try {
      await pedir('/api/auth/sair', { metodo: 'POST' });
    } catch {
      // Mesmo se a chamada falhar, limpamos o estado local: do
      // ponto de vista de quem clicou, "sair" tem que sair.
    } finally {
      definir({
        estado: 'deslogado',
        perfil: null,
        grupo: null,
        perfis: [],
        passkeys: [],
        ocupado: false,
      });

      // Limpa os dados financeiros da memória junto. Sem isto,
      // trocar de perfil no mesmo navegador mostraria por um
      // instante os números de quem saiu.
      useDados.getState().esquecer();
    }
  },
}));

/**
 * ===============================================================
 * A aparência escolhida, ligada ao perfil
 *
 * Duas direções:
 *
 *   escolher()      a pessoa mudou aqui: pinta na hora, guarda no
 *                   aparelho e, se ela já está no grupo, grava no
 *                   perfil (vai ao GitHub em segundo plano, como
 *                   qualquer outra alteração — funciona offline).
 *
 *   sincronizar()   chegou o perfil (ao abrir, ou porque ela mudou
 *                   no outro aparelho): se lá tem uma escolha e ela
 *                   é diferente da daqui, a daqui passa a ser a dela.
 *
 * Perfil sem escolha (null) nunca apaga a escolha do aparelho:
 * quem já usava escuro antes desta versão continua no escuro.
 * ===============================================================
 */

import { create } from 'zustand';

import {
  aplicarAparencia,
  lerAparenciaLocal,
  mesmaAparencia,
  normalizarAparencia,
  salvarAparenciaLocal,
} from '../lib/aparencia.js';
import { useDados } from './dados.js';

/**
 * Quantas gravações desta pessoa ainda estão a caminho. Enquanto
 * houver alguma, o perfil que chega pode estar um passo atrás (a
 * pessoa tocou em duas cores seguidas) e não deve desfazer a tela.
 */
let gravando = 0;

export const useAparencia = create((definir, obter) => ({
  aparencia: lerAparenciaLocal(),

  /** Aplica a cópia local (na abertura do app). */
  iniciar() {
    definir({ aparencia: aplicarAparencia(lerAparenciaLocal()) });
  },

  async escolher(mudanca) {
    const nova = normalizarAparencia({ ...obter().aparencia, ...mudanca });
    if (mesmaAparencia(nova, obter().aparencia)) return;

    definir({ aparencia: aplicarAparencia(nova) });
    salvarAparenciaLocal(nova);

    // Antes de entrar no grupo não há perfil: fica só no aparelho.
    const dados = useDados.getState();
    if (!dados.perfil) return;

    gravando += 1;
    try {
      await dados.salvarAparencia(nova);
    } catch {
      // O erro já aparece no topo da tela (useDados.erro). A cor
      // continua aplicada aqui; só não chegou aos outros aparelhos.
    } finally {
      gravando -= 1;
    }
  },

  sincronizar(doPerfil) {
    if (!doPerfil || gravando > 0) return;
    const nova = normalizarAparencia(doPerfil);
    if (mesmaAparencia(nova, obter().aparencia)) return;

    definir({ aparencia: aplicarAparencia(nova) });
    salvarAparenciaLocal(nova);
  },
}));

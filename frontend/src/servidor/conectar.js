/**
 * ===============================================================
 * Ligar o app aos dados
 *
 * Quando o app abre, este arquivo descobre a que grupo este
 * aparelho pertence, abre o repositorio e liga o motor.
 *
 * O que o aparelho guarda (em localStorage, so neste navegador):
 *
 *   modo                "github", ou "simulado" no desenvolvimento
 *   dono, repositorio   onde estao os dados no GitHub
 *   token               a chave de acesso ao repositorio
 *   chave               a chave de criptografia do grupo
 *   perfilId            quem usa este aparelho
 *
 * Isso chega pelo primeiro acesso, por um convite ou pela
 * recuperacao com a chave (ver acesso.js).
 *
 * Em desenvolvimento ("npm run dev") o GitHub e simulado e mora no
 * proprio navegador: da para criar grupo, convidar e testar tudo
 * sem tocar em repositorio nenhum de verdade.
 * ===============================================================
 */

import { criarArmazem } from '../nuvem/armazem.js';
import { importarChave } from '../nuvem/cifra.js';
import { copiaNoAparelho } from '../nuvem/copia.js';
import { criarClienteGitHub } from '../nuvem/github.js';
import { criarGitHubFalso } from '../nuvem/github-falso.js';
import { criarMotor, filaNoAparelho } from './motor.js';

const CHAVE_DO_APARELHO = 'cashapp:aparelho';
const CHAVE_DO_GITHUB_SIMULADO = 'cashapp:github-falso';

/** De quanto em quanto tempo buscar novidades com o app aberto. */
const INTERVALO_DE_ATUALIZACAO = 60_000;

// ---------------------------------------------------------------
// O que o aparelho guarda
// ---------------------------------------------------------------

/** A configuracao deste aparelho, ou null se ainda nao tem. */
export function lerAparelho() {
  try {
    const texto = localStorage.getItem(CHAVE_DO_APARELHO);
    return texto ? JSON.parse(texto) : null;
  } catch {
    return null;
  }
}

export function guardarAparelho(configuracao) {
  localStorage.setItem(CHAVE_DO_APARELHO, JSON.stringify(configuracao));
}

/**
 * Desliga o aparelho do grupo. A copia dos dados sai junto (e
 * cifrada, mas sem motivo para ficar). A fila de envio fica: ela
 * sai quando o aparelho voltar ao mesmo grupo.
 */
export function esquecerAparelho() {
  const configuracao = lerAparelho();
  localStorage.removeItem(CHAVE_DO_APARELHO);
  if (configuracao) copiaNoAparelho(nomeDoRepositorio(configuracao))?.apagar();
}

function nomeDoRepositorio(configuracao) {
  return `${configuracao.dono}/${configuracao.repositorio}`;
}

/** A fila de envio de um repositorio (uma por repositorio). */
function chaveDaFila(configuracao) {
  return `cashapp:fila:${nomeDoRepositorio(configuracao)}`;
}

// ---------------------------------------------------------------
// O GitHub (de verdade ou simulado)
// ---------------------------------------------------------------

/** Este app esta rodando com o GitHub simulado? */
export function modoSimulado() {
  return import.meta.env.DEV && import.meta.env.VITE_GITHUB !== 'real';
}

/**
 * Um so GitHub simulado por pagina: duas copias em memoria do
 * mesmo localStorage divergiriam, e a ultima a gravar apagaria a
 * outra.
 */
let simulado = null;

function gitHubSimulado() {
  if (simulado) return simulado;

  let inicial = null;
  try {
    inicial = JSON.parse(localStorage.getItem(CHAVE_DO_GITHUB_SIMULADO) ?? 'null');
  } catch {
    inicial = null;
  }

  const este = criarGitHubFalso({
    inicial: inicial ?? undefined,
    aoMudar: (falso) => {
      // Um envio que ainda estava a caminho quando o simulado foi
      // zerado nao pode ressuscitar o repositorio apagado.
      if (simulado !== este) return;
      localStorage.setItem(CHAVE_DO_GITHUB_SIMULADO, JSON.stringify(falso.exportar()));
    },
  });
  simulado = este;
  return este;
}

/** Apaga o GitHub simulado deste navegador (so desenvolvimento). */
export function zerarGitHubSimulado() {
  localStorage.removeItem(CHAVE_DO_GITHUB_SIMULADO);
  copiaNoAparelho('local/teste')?.apagar();
  simulado = null;
}

/**
 * O cliente do GitHub para uma configuracao.
 *
 * @param {{modo?: string, dono: string, repositorio: string, token?: string}} configuracao
 */
export function clienteDoGitHub(configuracao) {
  if (configuracao.modo === 'simulado') return gitHubSimulado();
  return criarClienteGitHub({
    dono: configuracao.dono,
    repositorio: configuracao.repositorio,
    token: configuracao.token,
  });
}

// ---------------------------------------------------------------
// Abrir os dados
// ---------------------------------------------------------------

/**
 * Mantem os dados em dia enquanto o app esta aberto: ao voltar
 * para ele, a cada minuto, e quando a internet volta.
 *
 * @returns {() => void} desliga tudo
 */
function ligarGatilhos(motor) {
  const buscarNovidades = () => {
    if (document.visibilityState === 'visible') motor.atualizar();
  };
  const internetVoltou = () => {
    motor.atualizar();
    motor.tentarDeNovo();
  };

  document.addEventListener('visibilitychange', buscarNovidades);
  window.addEventListener('focus', buscarNovidades);
  window.addEventListener('online', internetVoltou);
  const intervalo = setInterval(buscarNovidades, INTERVALO_DE_ATUALIZACAO);

  return () => {
    document.removeEventListener('visibilitychange', buscarNovidades);
    window.removeEventListener('focus', buscarNovidades);
    window.removeEventListener('online', internetVoltou);
    clearInterval(intervalo);
  };
}

let desligarGatilhos = null;

/**
 * Abre os dados deste aparelho e devolve o motor ja carregado.
 *
 * @returns {Promise<ReturnType<typeof criarMotor> | null>}
 *   null quando o aparelho ainda nao foi ligado a nenhum grupo.
 * @throws {import('../lib/erro.js').ErroDaApi} sem internet, chave
 *   recusada, chave de criptografia errada...
 */
export async function abrirServidor() {
  const configuracao = lerAparelho();
  if (!configuracao) return null;

  // Uma configuracao do GitHub simulado nao serve fora do
  // desenvolvimento, e vice-versa.
  if ((configuracao.modo === 'simulado') !== modoSimulado()) return null;

  const motor = criarMotor({
    armazem: criarArmazem({
      github: clienteDoGitHub(configuracao),
      chave: await importarChave(configuracao.chave),
      // Para abrir sem internet (ver nuvem/copia.js).
      copia: copiaNoAparelho(nomeDoRepositorio(configuracao)),
    }),
    perfilId: configuracao.perfilId,
    // Uma fila por repositorio: trocar de grupo nunca manda um
    // lancamento para o grupo errado.
    fila: filaNoAparelho(chaveDaFila(configuracao)),
  });

  await motor.iniciar();

  desligarGatilhos?.();
  desligarGatilhos = ligarGatilhos(motor);

  return motor;
}

/** Desliga o motor atual. */
export function fecharServidor(motor) {
  desligarGatilhos?.();
  desligarGatilhos = null;
  motor?.parar();
}

/**
 * Quantas alteracoes deste aparelho ainda nao chegaram ao GitHub.
 * Serve para avisar antes de desconectar.
 */
export function pendentesNoAparelho() {
  const configuracao = lerAparelho();
  if (!configuracao) return 0;
  return filaNoAparelho(chaveDaFila(configuracao)).ler().length;
}

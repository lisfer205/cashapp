/**
 * ===============================================================
 * Ligar o app aos dados
 *
 * Quando o app abre, este arquivo descobre a que grupo este
 * aparelho pertence, abre o repositorio e liga o motor.
 *
 * O que o aparelho guarda (em localStorage, so neste navegador):
 *
 *   dono, repositorio   onde estao os dados no GitHub
 *   token               a chave de acesso ao repositorio
 *   chave               a chave de criptografia do grupo
 *   perfilId            quem usa este aparelho
 *
 * Isso tudo chega pelo convite (Fase C). Ate la, em
 * desenvolvimento, o app cria sozinho um grupo de teste num
 * GitHub simulado, guardado no proprio navegador -- mexer no app
 * nao toca em repositorio nenhum de verdade.
 * ===============================================================
 */

import { criarArmazem } from '../nuvem/armazem.js';
import { gerarChave, importarChave } from '../nuvem/cifra.js';
import { criarClienteGitHub } from '../nuvem/github.js';
import { criarGitHubFalso } from '../nuvem/github-falso.js';
import { geradorSimples, modeloInicial } from './modelo.js';
import { criarMotor, filaNoAparelho } from './motor.js';

const CHAVE_DO_APARELHO = 'cashapp:aparelho';
const CHAVE_DO_GITHUB_FALSO = 'cashapp:github-falso';

/** De quanto em quanto tempo buscar novidades com o app aberto. */
const INTERVALO_DE_ATUALIZACAO = 60_000;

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

export function esquecerAparelho() {
  localStorage.removeItem(CHAVE_DO_APARELHO);
}

/** O GitHub simulado do desenvolvimento, guardado no navegador. */
function gitHubDoNavegador() {
  let inicial = null;
  try {
    inicial = JSON.parse(localStorage.getItem(CHAVE_DO_GITHUB_FALSO) ?? 'null');
  } catch {
    inicial = null;
  }

  return criarGitHubFalso({
    inicial: inicial ?? undefined,
    aoMudar: (falso) => {
      localStorage.setItem(CHAVE_DO_GITHUB_FALSO, JSON.stringify(falso.exportar()));
    },
  });
}

/** Desenvolvimento usa o GitHub simulado, a menos que se peca o real. */
function usarGitHubSimulado() {
  return import.meta.env.DEV && import.meta.env.VITE_GITHUB !== 'real';
}

/**
 * Cria um grupo de teste no GitHub simulado e liga este aparelho
 * a ele. So em desenvolvimento.
 */
async function prepararGrupoDeTeste(github) {
  const textoDaChave = gerarChave();
  const { modelo, admin } = modeloInicial(
    { nomeGrupo: 'Família de teste', moeda: 'BRL', nomePerfil: 'Você' },
    geradorSimples(),
  );

  await criarArmazem({ github, chave: await importarChave(textoDaChave) }).preparar(modelo);

  const configuracao = {
    modo: 'simulado',
    dono: 'local',
    repositorio: 'teste',
    chave: textoDaChave,
    perfilId: admin.id,
  };
  guardarAparelho(configuracao);
  return configuracao;
}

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
  let configuracao = lerAparelho();
  let github;

  if (usarGitHubSimulado()) {
    github = gitHubDoNavegador();
    if (configuracao?.modo !== 'simulado') configuracao = await prepararGrupoDeTeste(github);
  } else {
    if (!configuracao || configuracao.modo === 'simulado') return null;
    github = criarClienteGitHub({
      dono: configuracao.dono,
      repositorio: configuracao.repositorio,
      token: configuracao.token,
    });
  }

  const motor = criarMotor({
    armazem: criarArmazem({ github, chave: await importarChave(configuracao.chave) }),
    perfilId: configuracao.perfilId,
    // Uma fila por repositorio: trocar de grupo nunca manda um
    // lancamento para o grupo errado.
    fila: filaNoAparelho(`cashapp:fila:${configuracao.dono}/${configuracao.repositorio}`),
  });

  await motor.iniciar();

  desligarGatilhos?.();
  desligarGatilhos = ligarGatilhos(motor);

  return motor;
}

/** Desliga o motor atual (ao sair do grupo neste aparelho). */
export function fecharServidor(motor) {
  desligarGatilhos?.();
  desligarGatilhos = null;
  motor?.parar();
}

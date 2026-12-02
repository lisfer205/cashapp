/**
 * ===============================================================
 * O motor: salvar na hora, enviar em segundo plano
 *
 * Quando a pessoa salva um lancamento:
 *
 *   1. a rota roda AQUI, na hora, sobre os dados em memoria -- e
 *      a validacao inteira acontece neste passo. Dado invalido e
 *      recusado na hora, como sempre foi;
 *   2. deu certo: a tela ja mostra o lancamento, e o pedido entra
 *      numa FILA guardada no aparelho;
 *   3. em segundo plano, a fila vai para o GitHub.
 *
 * Se a internet cair, a fila espera e tenta de novo sozinha. Se o
 * app for fechado, a fila continua guardada e sai na proxima vez.
 *
 * ---------------------------------------------------------------
 * TRES VERSOES DOS DADOS
 *
 *   confirmado  o que o GitHub ja tem
 *   pendentes   a fila: pedidos aceitos aqui, ainda nao enviados
 *   visivel     confirmado + pendentes reaplicados por cima. E o
 *               que a tela mostra.
 *
 * Quando chega novidade de outra pessoa, o confirmado muda e o
 * visivel e recalculado: os pedidos da fila sao REFEITOS por cima
 * dos dados novos. Nada de juntar arquivos -- cada pedido e uma
 * operacao ("acrescentar este gasto"), e refaze-la e sempre
 * seguro.
 *
 * ---------------------------------------------------------------
 * QUANDO UM PEDIDO DEIXA DE VALER
 *
 * Aceito aqui, recusado no envio: alguem arquivou a categoria
 * enquanto o gasto esperava na fila, por exemplo. O pedido sai da
 * fila e entra na lista de "recusados", que a tela mostra com o
 * motivo. Ele nao some calado -- num app de dinheiro, sumir calado
 * e o pior erro possivel.
 *
 * ---------------------------------------------------------------
 * IDS E DATAS
 *
 * Refazer um pedido precisa dar o MESMO resultado: se o
 * lancamento ganhou o id X na tela, precisa continuar X no
 * GitHub. Cada pedido guarda os ids e a data que gerou na primeira
 * vez, e reaproveita nas seguintes (ver geradorDoPedido).
 *
 * ---------------------------------------------------------------
 * O GITHUB GRAVOU, MAS A RESPOSTA SE PERDEU
 *
 * A internet cai no meio do envio, ou o app e fechado: o GitHub
 * gravou, mas o aparelho nunca soube. Para ele, o pedido continua
 * na fila -- e reenvia-lo daria lancamento repetido (a fila trava
 * no id duplicado) ou, pior, aporte somado duas vezes, sem erro
 * nenhum.
 *
 * Por isso cada envio anota no proprio repositorio os ids dos
 * pedidos que levou (a colecao "envios"). Pedido que ja esta
 * anotado la chegou: sai da fila sem ser refeito. As anotacoes
 * duram 30 dias, tempo de sobra para qualquer aparelho voltar.
 * ===============================================================
 */

import { ErroDaApi } from '../lib/erro.js';
import { grupoDo, normalizarModelo, perfilPorId } from './modelo.js';
import { ErroHttp } from './regras/erros.js';
import { encontrarRota } from './rotas.js';

/** Onde fica a lista de pedidos que ja chegaram ao GitHub. */
const COLECAO_DE_ENVIOS = 'envios';
const DIAS_DE_ANOTACAO = 30;

/** Os ids de pedidos que o repositorio diz que ja recebeu. */
function pedidosQueChegaram(modelo) {
  return new Set((modelo?.[COLECAO_DE_ENVIOS] ?? []).map((anotacao) => anotacao.id));
}

/** Acrescenta as anotacoes deste envio e descarta as velhas. */
function anotarEnvios(anteriores = [], pedidos) {
  const agora = new Date();
  const limite = new Date(agora.getTime() - DIAS_DE_ANOTACAO * 86_400_000).toISOString();
  return [
    ...anteriores.filter((anotacao) => anotacao.em >= limite),
    ...pedidos.map((pedido) => ({ id: pedido.id, em: agora.toISOString() })),
  ];
}

/** Esperas entre tentativas de envio que falharam, em ms. */
const ESPERAS = [2_000, 5_000, 15_000, 30_000, 60_000];

/**
 * Erros que nao se resolvem tentando de novo: precisam de alguem.
 * Enquanto um deles estiver de pe, o envio automatico para.
 */
const ERROS_DEFINITIVOS = new Set([
  'token_invalido',
  'sem_acesso_ao_repositorio',
  'chave_errada',
  'cofre_ausente',
  'dado_corrompido',
  'formato_desconhecido',
  'nao_preparado',
]);

/** Fila guardada so na memoria (testes). */
export function filaEmMemoria(inicial = []) {
  let pedidos = structuredClone(inicial);
  return {
    ler: () => structuredClone(pedidos),
    gravar: (novos) => {
      pedidos = structuredClone(novos);
    },
  };
}

/**
 * Fila guardada no aparelho, sobrevive a fechar o app.
 *
 * @param {string} chave  uma por repositorio, para nunca misturar
 * @param {Storage} [armazenamento]
 */
export function filaNoAparelho(chave, armazenamento = globalThis.localStorage) {
  return {
    ler() {
      try {
        const texto = armazenamento.getItem(chave);
        return texto ? JSON.parse(texto) : [];
      } catch {
        return [];
      }
    },
    gravar(pedidos) {
      if (pedidos.length === 0) armazenamento.removeItem(chave);
      else armazenamento.setItem(chave, JSON.stringify(pedidos));
    },
  };
}

/**
 * Ids e datas de um pedido, iguais a cada vez que ele e refeito.
 *
 * Na primeira vez, gera e anota no proprio pedido. Nas seguintes,
 * devolve o que foi anotado, na mesma ordem.
 */
function geradorDoPedido(pedido) {
  let indice = 0;
  return {
    id() {
      if (indice >= pedido.ids.length) pedido.ids.push(crypto.randomUUID());
      const id = pedido.ids[indice];
      indice += 1;
      return id;
    },
    agora: () => pedido.agora,
    extra(nome, criar) {
      if (!(nome in pedido.extras)) pedido.extras[nome] = criar();
      return pedido.extras[nome];
    },
  };
}

/** Gerador para leituras, que nao gravam nada. */
function geradorDeLeitura() {
  return {
    id: () => crypto.randomUUID(),
    agora: () => new Date().toISOString(),
    extra: (_nome, criar) => criar(),
  };
}

/**
 * Roda um pedido de escrita sobre um modelo.
 *
 * Trabalha numa COPIA e so devolve o modelo alterado se deu
 * certo: uma rota que falha no meio nao pode deixar o modelo
 * pela metade.
 *
 * @returns {Promise<{modelo: object, resposta: {status: number, dados: unknown}}>}
 */
async function aplicar(pedido, modelo) {
  const achado = encontrarRota(pedido.metodo, pedido.caminho);
  if (!achado) {
    throw new ErroHttp(404, `Rota não encontrada: ${pedido.metodo} ${pedido.caminho}`, 'rota_inexistente');
  }

  const copia = structuredClone(modelo);
  const resposta = await achado.rota.executar({
    modelo: copia,
    perfilId: pedido.perfilId,
    corpo: pedido.corpo,
    parametros: achado.parametros,
    gerar: geradorDoPedido(pedido),
  });

  return { modelo: copia, resposta };
}

/**
 * @param {{
 *   armazem: ReturnType<import('../nuvem/armazem.js').criarArmazem>,
 *   perfilId: string,
 *   fila?: {ler: () => object[], gravar: (pedidos: object[]) => void},
 *   agendar?: (funcao: () => void, ms: number) => unknown,
 *   cancelar?: (agendamento: unknown) => void,
 * }} opcoes
 *   "agendar" e "cancelar" existem para os testes controlarem o
 *   tempo; no app sao setTimeout e clearTimeout.
 */
export function criarMotor({
  armazem,
  perfilId,
  fila = filaEmMemoria(),
  agendar = (funcao, ms) => setTimeout(funcao, ms),
  cancelar = (agendamento) => clearTimeout(agendamento),
}) {
  let confirmado = null;
  let visivel = null;
  let pendentes = [];

  const envio = {
    enviando: false,
    /** O ultimo erro de envio, ou null. */
    erro: null,
    /** Pedidos aceitos aqui e recusados no envio, com o motivo. */
    recusados: [],
  };

  /**
   * Como foi a ultima conversa com o GitHub para LER: se falhou,
   * a tela mostra os dados como "de tal hora". Erro definitivo de
   * leitura (chave recusada...) aparece como o de envio.
   */
  const leitura = { falhou: false, erro: null };

  let tentativasSeguidas = 0;
  let agendamento = null;
  /** Promessa do envio em andamento, para quem precisa esperar. */
  let envioAtual = null;

  const ouvintes = new Set();

  /**
   * Uma mudanca no visivel por vez.
   *
   * Sem isto, dois "salvar" seguidos partiriam do mesmo visivel e
   * o segundo apagaria o primeiro da tela; e uma novidade chegando
   * do GitHub no meio de um "salvar" faria o mesmo.
   */
  let ultimaDaFila = Promise.resolve();
  function emFila(tarefa) {
    const resultado = ultimaDaFila.then(tarefa, tarefa);
    ultimaDaFila = resultado.then(
      () => {},
      () => {},
    );
    return resultado;
  }

  function avisar(tipo) {
    for (const ouvinte of ouvintes) {
      try {
        ouvinte(tipo);
      } catch {
        // Um ouvinte com defeito nao pode derrubar o motor.
      }
    }
  }

  /** Refaz o visivel: confirmado + cada pedido da fila. */
  function recalcular() {
    return emFila(async () => {
      // Pedido que o GitHub ja recebeu (a resposta e que se perdeu)
      // sai da fila: refaze-lo duplicaria o que ja esta la.
      const chegaram = pedidosQueChegaram(confirmado);
      pendentes = pendentes.filter((pedido) => !chegaram.has(pedido.id));

      let modelo = confirmado;

      for (const pedido of pendentes) {
        try {
          ({ modelo } = await aplicar(pedido, modelo));
        } catch {
          // Deixou de valer sobre os dados novos. Fica fora do que
          // a tela mostra; o envio vai recusa-lo com o motivo.
        }
      }

      // Os pedidos podem ter anotado ids novos ao serem refeitos.
      fila.gravar(pendentes);
      visivel = modelo;
      avisar('dados');
    });
  }

  function definirConfirmado(modelo) {
    confirmado = normalizarModelo(modelo);
  }

  function agendarEnvio(ms = 0) {
    if (agendamento !== null) cancelar(agendamento);
    agendamento = agendar(() => {
      agendamento = null;
      motor.enviar().catch(() => {});
    }, ms);
  }

  /** Mensagem do commit: o que foi feito, e por quem. */
  function mensagemDoCommit(lote) {
    const nome = perfilPorId(confirmado, perfilId)?.nome ?? 'alguém';
    const descricoes = [...new Set(lote.map((p) => p.descricao))];
    const resumo = descricoes.length <= 3 ? descricoes.join(', ') : `${lote.length} alterações`;
    return `${resumo} (${nome})`;
  }

  const motor = {
    /**
     * Abre os dados: le o GitHub e retoma a fila guardada.
     *
     * @throws {ErroDaApi} se o repositorio nao estiver preparado
     */
    async iniciar() {
      // Com copia no aparelho: abre NA HORA com ela, e pergunta ao
      // GitHub em segundo plano. E o que faz o app abrir sem
      // internet -- e rapido com internet.
      const daCopia = await armazem.abrirCopia?.();

      if (daCopia) {
        definirConfirmado(daCopia.modelo);
        pendentes = fila.ler();
        leitura.falhou = true; // ate o GitHub responder
        await recalcular();

        motor.atualizar().finally(() => {
          if (pendentes.length > 0) agendarEnvio(0);
        });
        return;
      }

      const { preparado, modelo } = await armazem.carregar();

      if (!preparado) {
        throw new ErroDaApi('O repositório de dados ainda não foi preparado.', {
          codigo: 'nao_preparado',
          status: 401,
        });
      }

      definirConfirmado(modelo);
      pendentes = fila.ler();
      await recalcular();

      if (pendentes.length > 0) agendarEnvio(0);
    },

    /**
     * Atende um pedido das telas -- a mesma interface do servidor
     * antigo. Devolve so os dados, como a resposta HTTP devolvia.
     *
     * @param {string} caminho
     * @param {{metodo?: string, corpo?: unknown}} [opcoes]
     */
    async pedir(caminho, opcoes) {
      return (await motor.atender(caminho, opcoes)).dados;
    },

    /**
     * O mesmo que pedir(), mas devolvendo tambem o status (201 para
     * criacao etc.), como os testes conferem.
     *
     * @returns {Promise<{status: number, dados: unknown}>}
     */
    async atender(caminho, { metodo = 'GET', corpo } = {}) {
      if (!visivel) {
        throw new ErroDaApi('Os dados ainda não foram carregados.', { codigo: 'nao_carregado' });
      }

      const achado = encontrarRota(metodo, caminho);
      if (!achado) {
        throw new ErroHttp(404, `Rota não encontrada: ${metodo} ${caminho}`, 'rota_inexistente');
      }

      const { rota, parametros } = achado;

      // ---- Leitura: direto do visivel ----
      if (!rota.escrita) {
        const resposta = await rota.executar({
          modelo: visivel,
          perfilId,
          corpo,
          parametros,
          gerar: geradorDeLeitura(),
        });
        // Copia: a tela nao pode mexer nos dados por fora.
        return structuredClone(resposta);
      }

      const pedido = {
        id: crypto.randomUUID(),
        metodo,
        caminho,
        corpo: corpo === undefined ? null : structuredClone(corpo),
        perfilId,
        descricao: rota.descricao,
        agora: new Date().toISOString(),
        ids: [],
        extras: {},
      };

      // ---- Escrita que precisa de confirmacao do GitHub ----
      if (rota.sincrona) {
        // O que estava na fila vai antes, na ordem em que foi feito.
        await motor.enviar();
        if (pendentes.length > 0) {
          throw envio.erro
            ? new ErroDaApi(envio.erro.mensagem, { codigo: envio.erro.codigo })
            : new ErroDaApi('Ainda há alterações esperando envio. Tente de novo.', { codigo: 'fila_pendente' });
        }

        const resposta = await armazem.alterar(async (modelo) => {
          const resultado = await aplicar(pedido, normalizarModelo(modelo));
          Object.assign(modelo, resultado.modelo);
          return resultado.resposta;
        }, mensagemDoCommit([pedido]));

        definirConfirmado(armazem.instantaneo());
        await recalcular();
        return structuredClone(resposta);
      }

      // ---- Escrita normal: na hora, e envio depois ----
      return emFila(async () => {
        const { modelo, resposta } = await aplicar(pedido, visivel);

        visivel = modelo;
        pendentes.push(pedido);
        fila.gravar(pendentes);

        avisar('dados');
        avisar('envio');
        agendarEnvio(0);

        return structuredClone(resposta);
      });
    },

    /**
     * Manda a fila para o GitHub, num commit so.
     *
     * Chamado sozinho em segundo plano; os testes chamam direto.
     * Nunca rejeita por falha de envio -- o erro fica em estado().
     */
    async enviar() {
      if (envioAtual) return envioAtual;
      if (pendentes.length === 0) return undefined;
      if (envio.erro?.definitivo) return undefined;

      envioAtual = (async () => {
        envio.enviando = true;
        avisar('envio');

        const lote = [...pendentes];

        try {
          const recusados = await armazem.alterar(async (modelo) => {
            const chegaram = pedidosQueChegaram(modelo);
            let atual = normalizarModelo(modelo);
            const recusadosDestaVez = [];
            const aplicados = [];

            for (const pedido of lote) {
              // Chegou numa tentativa anterior cuja resposta se perdeu.
              if (chegaram.has(pedido.id)) continue;

              try {
                ({ modelo: atual } = await aplicar(pedido, atual));
                aplicados.push(pedido);
              } catch (erro) {
                recusadosDestaVez.push({
                  id: pedido.id,
                  descricao: pedido.descricao,
                  mensagem: erro.message,
                  quando: pedido.agora,
                });
              }
            }

            Object.assign(modelo, atual);
            if (aplicados.length > 0) {
              modelo[COLECAO_DE_ENVIOS] = anotarEnvios(modelo[COLECAO_DE_ENVIOS], aplicados);
            }
            return recusadosDestaVez;
          }, mensagemDoCommit(lote));

          // Enviado: sai da fila. Pedidos feitos DURANTE o envio
          // continuam nela, para o proximo.
          const enviados = new Set(lote.map((p) => p.id));
          pendentes = pendentes.filter((p) => !enviados.has(p.id));
          fila.gravar(pendentes);

          envio.recusados.push(...recusados);
          envio.erro = null;
          tentativasSeguidas = 0;
          leitura.falhou = false;
          leitura.erro = null;

          definirConfirmado(armazem.instantaneo());
          await recalcular();

          if (pendentes.length > 0) agendarEnvio(0);
        } catch (erro) {
          const definitivo = ERROS_DEFINITIVOS.has(erro.codigo);
          envio.erro = {
            mensagem: erro.message,
            codigo: erro.codigo ?? 'erro_desconhecido',
            definitivo,
          };

          if (!definitivo) {
            agendarEnvio(ESPERAS[Math.min(tentativasSeguidas, ESPERAS.length - 1)]);
            tentativasSeguidas += 1;
          }
        } finally {
          envio.enviando = false;
          envioAtual = null;
          avisar('envio');
        }
      })();

      return envioAtual;
    },

    /**
     * Busca novidades de outras pessoas no GitHub.
     *
     * @returns {Promise<boolean>} se conseguiu falar com o GitHub
     */
    async atualizar() {
      const tinhaProblema = leitura.falhou || leitura.erro;

      try {
        const { preparado, modelo } = await armazem.carregar();
        if (!preparado) {
          throw new ErroDaApi('Os dados do repositório foram apagados por fora do app.', {
            codigo: 'nao_preparado',
          });
        }
        definirConfirmado(modelo);
        leitura.falhou = false;
        leitura.erro = null;
        await recalcular();
        if (tinhaProblema) avisar('envio');
        return true;
      } catch (erro) {
        // Sem internet: segue com o que ja tem, marcado como "de tal
        // hora". Chave recusada e afins: aviso no topo.
        leitura.falhou = true;
        leitura.erro = ERROS_DEFINITIVOS.has(erro.codigo)
          ? { mensagem: erro.message, codigo: erro.codigo, definitivo: true }
          : null;
        avisar('envio');
        return false;
      }
    },

    /**
     * Tenta enviar de novo agora, mesmo depois de um erro
     * definitivo (depois que a pessoa arrumou a causa, ou quando a
     * internet volta).
     */
    async tentarDeNovo() {
      const erroDeLeitura = leitura.erro;
      envio.erro = null;
      leitura.erro = null;
      tentativasSeguidas = 0;
      avisar('envio');
      if (erroDeLeitura) await motor.atualizar();
      return motor.enviar();
    },

    /** A pessoa leu os avisos de recusa. */
    dispensarRecusados() {
      envio.recusados = [];
      avisar('envio');
    },

    /** Como esta o envio, para a tela mostrar. */
    estado() {
      const erro = envio.erro ?? leitura.erro;
      return {
        pendentes: pendentes.length,
        enviando: envio.enviando,
        erro: erro ? { ...erro } : null,
        recusados: envio.recusados.map((r) => ({ ...r })),
        /** Os dados na tela podem estar velhos: o GitHub nao respondeu. */
        desatualizado: leitura.falhou,
        /** A ultima vez que o GitHub respondeu (ISO), ou null. */
        contato: armazem.ultimoContato?.() ?? null,
      };
    },

    /**
     * Avisa quando algo muda.
     *
     * @param {(tipo: 'dados'|'envio') => void} ouvinte
     * @returns {() => void} para parar de ouvir
     */
    assinar(ouvinte) {
      ouvintes.add(ouvinte);
      return () => ouvintes.delete(ouvinte);
    },

    /** O nome do grupo, para mensagens fora das telas. */
    nomeDoGrupo() {
      return confirmado ? grupoDo(confirmado)?.nome ?? null : null;
    },

    /** Para tudo (ao sair do grupo neste aparelho). */
    parar() {
      if (agendamento !== null) cancelar(agendamento);
      agendamento = null;
      ouvintes.clear();
    },
  };

  return motor;
}

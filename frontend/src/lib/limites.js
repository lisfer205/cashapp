/**
 * ===============================================================
 * Limites de gasto
 *
 * Como o dinheiro do mes e dividido:
 *
 *   Renda mensal
 *     ├─ % para metas ......... reservado ANTES de qualquer gasto
 *     ├─ % livre para gastar ... o TOTAL DO MES
 *     │    ├─ fatia do perfil 1 .. limite pessoal dele
 *     │    └─ fatia do perfil 2 .. limite pessoal dela
 *     └─ nao alocado da renda .. o que ainda nao tem destino
 *
 * NAO EXISTE BOLSO COMUM. Toda despesa pertence a alguem: ou a
 * uma pessoa so, ou repartida entre varias (o jantar rachado).
 * Por isso as fatias dos perfis precisam somar exatamente 100%
 * do limite — se somassem 80%, os outros 20% seriam dinheiro que
 * ninguem poderia gastar, e o Total do mes nunca fecharia.
 *
 * O total do mes CONTEM os limites pessoais: sao barras da mesma
 * conta, nao orcamentos separados. A tela diz isso por escrito,
 * porque so pelos nomes ninguem adivinha.
 *
 * A regra que faz esse desenho funcionar (regra 1 do briefing):
 * o dinheiro das metas e separado assim que a receita entra, e
 * NUNCA aparece como disponivel para gastar. Nao existe "eu sei
 * que devia guardar" — o valor simplesmente nao esta la.
 *
 * QUAL CONFIGURACAO VALE NUM PERIODO
 *
 * Se as regras mudaram no meio do mes, qual usar para o limite
 * daquele mes? Este modulo usa a configuracao vigente no dia
 * mais recente do periodo que JA ACONTECEU — ou seja, o fim do
 * periodo, limitado por hoje.
 *
 * Consequencias, todas intencionais:
 *   - o resumo de agosto usa a regra de agosto, para sempre
 *   - setembro inteiro usa a regra que passou a valer dia 10
 *   - uma regra agendada para o futuro nao vaza para o presente
 *
 * Quando a regra muda no meio do periodo, configuracoesNoPeriodo()
 * (em configuracao.js) devolve mais de uma versao, e a tela avisa.
 * ===============================================================
 */

import {
  configVigenteEm,
  percentualDoPerfil,
  totalAlocadoAosPerfis,
} from './configuracao.js';
import { percentualDe, percentualEntre } from './dinheiro.js';
import { filtrar, totalDeDespesas, totalDeDespesasDoPerfil } from './lancamentos.js';

/**
 * Faixas de alerta.
 *
 * Os cortes em 70%, 90% e 100% vem do briefing. A ideia e avisar
 * cedo o bastante para dar tempo de mudar de rumo — avisar so no
 * estouro nao ajuda ninguem.
 */
export const NIVEIS = {
  tranquilo: { limiar: 0, rotulo: 'Tranquilo', tom: 'sucesso' },
  atencao: { limiar: 70, rotulo: 'Atenção', tom: 'alerta' },
  critico: { limiar: 90, rotulo: 'Quase no limite', tom: 'perigo' },
  estourado: { limiar: 100, rotulo: 'Limite estourado', tom: 'perigo' },
};

/** Em que faixa esta uma porcentagem de uso. */
export function nivelDoLimite(percentual) {
  if (percentual >= NIVEIS.estourado.limiar) return 'estourado';
  if (percentual >= NIVEIS.critico.limiar) return 'critico';
  if (percentual >= NIVEIS.atencao.limiar) return 'atencao';
  return 'tranquilo';
}

/**
 * Monta a situacao de um limite qualquer.
 *
 * @param {number} gasto   centavos ja gastos
 * @param {number} limite  centavos disponiveis
 */
export function situacao(gasto, limite) {
  const percentual = percentualEntre(gasto, limite);

  return {
    gasto,
    limite,
    // Negativo quando estourou — a tela mostra "R$ 120,00 acima".
    restante: limite - gasto,
    percentual,
    // Para a barra de progresso, que nao deve passar de 100%.
    percentualNaBarra: Math.min(percentual, 100),
    nivel: limite > 0 ? nivelDoLimite(percentual) : 'tranquilo',
    estourou: limite > 0 && gasto > limite,
    semLimiteDefinido: limite <= 0,
  };
}

/**
 * Divide a renda do mes conforme a configuracao.
 *
 * @param {object|null} config
 * @returns {{
 *   renda: number,
 *   limiteDeGasto: number,
 *   porMeta: {meta_id: string, percentual: number, valor: number}[],
 *   totalParaMetas: number,
 *   naoAlocadoDaRenda: number
 * }}
 */
export function orcamentoDaRenda(config) {
  if (!config) {
    return {
      renda: 0,
      limiteDeGasto: 0,
      porMeta: [],
      totalParaMetas: 0,
      naoAlocadoDaRenda: 0,
    };
  }

  const renda = config.renda_mensal_estimada ?? 0;
  const limiteDeGasto = percentualDe(renda, config.percentual_gasto_livre ?? 0);

  const porMeta = (config.alocacao_metas ?? []).map((alocacao) => ({
    meta_id: alocacao.meta_id,
    percentual: alocacao.percentual_da_renda,
    valor: percentualDe(renda, alocacao.percentual_da_renda),
  }));

  const totalParaMetas = porMeta.reduce((soma, m) => soma + m.valor, 0);

  return {
    renda,
    limiteDeGasto,
    porMeta,
    totalParaMetas,
    // Calculado por subtracao, e nao por porcentagem, para que a
    // soma das partes bata exatamente com a renda mesmo depois
    // de todos os arredondamentos.
    naoAlocadoDaRenda: renda - limiteDeGasto - totalParaMetas,
  };
}

/**
 * Reserva antes do gasto (regra 1 do briefing).
 *
 * Aplica os percentuais da configuracao a um valor recebido de
 * verdade, e nao a renda estimada. Serve para o momento em que
 * uma receita e registrada: o app ja mostra quanto daquilo foi
 * para as metas e quanto sobrou para gastar.
 *
 * @param {number} valorRecebido  centavos
 * @param {object|null} config
 */
export function separarReceita(valorRecebido, config) {
  if (!config || valorRecebido <= 0) {
    return {
      recebido: valorRecebido,
      paraMetas: [],
      totalParaMetas: 0,
      disponivelParaGastar: valorRecebido,
      naoAlocado: 0,
    };
  }

  const paraMetas = (config.alocacao_metas ?? []).map((alocacao) => ({
    meta_id: alocacao.meta_id,
    percentual: alocacao.percentual_da_renda,
    valor: percentualDe(valorRecebido, alocacao.percentual_da_renda),
  }));

  const totalParaMetas = paraMetas.reduce((soma, m) => soma + m.valor, 0);
  const disponivelParaGastar = percentualDe(valorRecebido, config.percentual_gasto_livre ?? 0);

  return {
    recebido: valorRecebido,
    paraMetas,
    totalParaMetas,
    disponivelParaGastar,
    naoAlocado: valorRecebido - totalParaMetas - disponivelParaGastar,
  };
}

/**
 * Quanto do limite de gasto cabe a cada perfil.
 *
 * @param {object|null} config
 * @param {{id: string, nome?: string}[]} perfis
 * @param {number} limiteDeGasto  centavos
 */
export function fatiasPorPerfil(config, perfis, limiteDeGasto) {
  const fatias = perfis.map((perfil) => {
    const percentualDoLimite = percentualDoPerfil(config, perfil.id);
    return {
      perfil_id: perfil.id,
      nome: perfil.nome,
      /**
       * Atencao ao nome: "percentualDoLimite" e a FATIA que cabe
       * a este perfil (ex.: 50% do limite do grupo). Nao confundir
       * com "percentual", que em situacao() significa quanto da
       * fatia ja foi CONSUMIDO. Os dois convivem no mesmo objeto
       * no resultado final, e tinham o mesmo nome ate um teste
       * flagrar que um sobrescrevia o outro.
       */
      percentualDoLimite,
      limite: percentualDe(limiteDeGasto, percentualDoLimite),
    };
  });

  const alocado = fatias.reduce((soma, f) => soma + f.limite, 0);

  return {
    fatias,
    percentualAlocado: totalAlocadoAosPerfis(config),
    /**
     * O que sobra depois das fatias individuais. Com as fatias
     * somando 100% isto e zero (ou uns poucos centavos de
     * arredondamento). Fica exposto so para a tela de orcamento
     * conseguir avisar quando a divisao ainda nao fecha.
     */
    naoAlocado: limiteDeGasto - alocado,
  };
}

/**
 * Escolhe a data que decide qual configuracao vale no periodo.
 *
 * Regra: o dia mais recente do periodo que ja aconteceu.
 * Sem "hoje", assume o fim do periodo.
 */
export function dataDeReferencia(periodo, hoje) {
  if (!hoje) return periodo.fim;
  if (hoje < periodo.inicio) return periodo.inicio;
  if (hoje > periodo.fim) return periodo.fim;
  return hoje;
}

/**
 * O calculo completo de limites de um periodo.
 *
 * @param {{
 *   configuracoes: object[],
 *   perfis: {id: string, nome?: string}[],
 *   lancamentos: object[],
 *   periodo: {inicio: string, fim: string},
 *   hoje?: string
 * }} entrada
 */
export function calcularLimites({ configuracoes, perfis, lancamentos, periodo, hoje }) {
  const referencia = dataDeReferencia(periodo, hoje);
  const config = configVigenteEm(configuracoes, referencia);

  const orcamento = orcamentoDaRenda(config);
  const { fatias, naoAlocado, percentualAlocado } = fatiasPorPerfil(
    config,
    perfis,
    orcamento.limiteDeGasto,
  );

  // Ajuste da conferencia (tarifa que o banco cobrou, por exemplo)
  // nao foi compra de ninguem: aparece nos resumos, mas nao come o
  // limite de gastos de ninguem.
  const doPeriodo = filtrar(lancamentos, { inicio: periodo.inicio, fim: periodo.fim }).filter(
    (l) => !l.ajuste,
  );

  // ---- Grupo: tudo que saiu no periodo ----
  const gastoTotal = totalDeDespesas(doPeriodo);
  const grupo = situacao(gastoTotal, orcamento.limiteDeGasto);

  /**
   * ---- Cada perfil ----
   *
   * O gasto de uma pessoa e a soma da PARTE dela em cada despesa.
   * Num jantar de R$ 200 rachado, entram R$ 100 aqui e R$ 100 no
   * limite da outra pessoa. Somando todos os perfis, o resultado
   * bate exatamente com o gasto total — que e o que faz as barras
   * fecharem entre si.
   */
  const porPerfil = fatias.map((fatia) => {
    const gasto = totalDeDespesasDoPerfil(doPeriodo, fatia.perfil_id);

    // A ordem importa: situacao() vem depois, mas os dois objetos
    // ja nao tem mais nenhuma chave em comum.
    return {
      ...fatia,
      ...situacao(gasto, fatia.limite),
    };
  });

  return {
    periodo,
    dataDeReferencia: referencia,
    config,
    temConfiguracao: config !== null,
    orcamento,
    grupo,
    porPerfil,
    percentualAlocado,
    limiteNaoAlocado: naoAlocado,
  };
}

// ---------------------------------------------------------------
// Alertas
// ---------------------------------------------------------------

/**
 * Monta os avisos que aparecem no painel.
 *
 * Um aviso por situacao, do mais grave para o menos grave.
 *
 * @param {ReturnType<typeof calcularLimites>} resultado
 * @returns {{codigo: string, gravidade: 'alta'|'media', mensagem: string}[]}
 */
export function alertasDeLimite(resultado) {
  const avisos = [];

  const descreverNivel = (nivel, quem, situacaoDoAlvo) => {
    if (nivel === 'tranquilo' || situacaoDoAlvo.semLimiteDefinido) return null;

    const percentual = Math.round(situacaoDoAlvo.percentual);

    if (nivel === 'estourado') {
      return {
        gravidade: 'alta',
        mensagem: `${quem} passou do limite: ${percentual}% do previsto.`,
      };
    }
    if (nivel === 'critico') {
      return {
        gravidade: 'alta',
        mensagem: `${quem} já usou ${percentual}% do limite.`,
      };
    }
    return {
      gravidade: 'media',
      mensagem: `${quem} já usou ${percentual}% do limite.`,
    };
  };

  const doGrupo = descreverNivel(resultado.grupo.nivel, 'O total do mês', resultado.grupo);
  if (doGrupo) avisos.push({ codigo: 'limite_grupo', ...doGrupo });

  for (const perfil of resultado.porPerfil) {
    const aviso = descreverNivel(perfil.nivel, perfil.nome ?? 'Um perfil', perfil);
    if (aviso) avisos.push({ codigo: `limite_perfil:${perfil.perfil_id}`, ...aviso });
  }

  /**
   * Divisao que nao fecha 100%: parte do limite fica sem dono e
   * nunca pode ser gasta. Avisar aqui e o que impede a pessoa de
   * ficar procurando por que o Total do mes nao bate com a soma
   * dos limites pessoais.
   */
  if (resultado.temConfiguracao && resultado.limiteNaoAlocado > 0) {
    avisos.push({
      codigo: 'divisao_incompleta',
      gravidade: 'media',
      mensagem: 'A divisão do limite entre as pessoas não soma 100%.',
    });
  }

  // Renda com destino incompleto: nao e erro, mas vale lembrar.
  if (resultado.temConfiguracao && resultado.orcamento.naoAlocadoDaRenda > 0) {
    avisos.push({
      codigo: 'renda_sem_destino',
      gravidade: 'media',
      mensagem: 'Parte da sua renda ainda não tem destino definido.',
    });
  }

  const ordem = { alta: 0, media: 1 };
  return avisos.sort((a, b) => ordem[a.gravidade] - ordem[b.gravidade]);
}

/**
 * O perfil estourou o limite varios meses seguidos?
 *
 * Regra 6 do briefing: tres meses seguidos e sinal de que os
 * percentuais estao errados, nao de que a pessoa e indisciplinada.
 * O app sugere revisar em vez de so repetir o alerta.
 *
 * @param {{competencia: string, estourou: boolean}[]} historico
 *        um item por mes, do mais antigo para o mais recente
 * @param {number} [minimo]
 */
export function estourouSeguidamente(historico, minimo = 3) {
  if (historico.length < minimo) return false;

  const ultimos = historico.slice(-minimo);
  return ultimos.every((mes) => mes.estourou);
}

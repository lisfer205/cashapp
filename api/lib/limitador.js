/**
 * ===============================================================
 * Limitador de tentativas (rate limiting)
 *
 * Protege os endpoints de autenticacao contra alguem tentando
 * forcar entrada em repeticao. Guarda as tentativas em memoria:
 * reiniciar a API zera a contagem, o que e aceitavel para um app
 * de familia e evita gravar endereco de IP em disco.
 *
 * Usa janela deslizante — conta as tentativas dos ultimos N
 * minutos, em vez de zerar de uma vez a cada bloco de tempo (o que
 * permitiria o dobro de tentativas na virada da janela).
 * ===============================================================
 */

/**
 * Cria um limitador independente.
 *
 * @param {{janelaMs: number, maximo: number, nome: string}} opcoes
 */
export function criarLimitador({ janelaMs, maximo, nome }) {
  /** @type {Map<string, number[]>} chave -> instantes das tentativas */
  const tentativas = new Map();

  /**
   * Registra uma tentativa e diz se ela pode passar.
   *
   * @param {string} chave  normalmente o IP de quem chamou
   * @returns {{permitido: boolean, esperaSegundos: number, restantes: number}}
   */
  function verificar(chave) {
    const agora = Date.now();
    const limite = agora - janelaMs;

    const anteriores = (tentativas.get(chave) ?? []).filter((t) => t > limite);

    if (anteriores.length >= maximo) {
      const maisAntiga = anteriores[0];
      const esperaSegundos = Math.ceil((maisAntiga + janelaMs - agora) / 1000);
      tentativas.set(chave, anteriores);
      return { permitido: false, esperaSegundos, restantes: 0 };
    }

    anteriores.push(agora);
    tentativas.set(chave, anteriores);

    return {
      permitido: true,
      esperaSegundos: 0,
      restantes: maximo - anteriores.length,
    };
  }

  /**
   * Perdoa as tentativas de uma chave.
   * Chamado depois de um login bem-sucedido: quem acertou a senha
   * nao deve continuar penalizado pelos erros anteriores.
   */
  function perdoar(chave) {
    tentativas.delete(chave);
  }

  /** Remove registros vencidos para a memoria nao crescer sem parar. */
  function limpar() {
    const limite = Date.now() - janelaMs;
    for (const [chave, instantes] of tentativas) {
      const vivos = instantes.filter((t) => t > limite);
      if (vivos.length === 0) tentativas.delete(chave);
      else tentativas.set(chave, vivos);
    }
  }

  // A faxina roda sozinha de tempos em tempos. O unref() impede
  // que este temporizador segure o processo aberto no encerramento.
  const relogio = setInterval(limpar, Math.max(janelaMs, 60_000));
  relogio.unref();

  return { verificar, perdoar, limpar, nome };
}

/**
 * Descobre o IP de quem fez a requisicao.
 *
 * Em producao a API so recebe conexoes do nginx, entao o endereco
 * real vem no cabecalho X-Forwarded-For que ele preenche. Como a
 * API nunca fica exposta diretamente, confiar nesse cabecalho aqui
 * e seguro.
 */
export function ipDaRequisicao(req) {
  const encaminhado = req.headers['x-forwarded-for'];
  if (typeof encaminhado === 'string' && encaminhado.length > 0) {
    return encaminhado.split(',')[0].trim();
  }
  return req.socket?.remoteAddress ?? 'desconhecido';
}

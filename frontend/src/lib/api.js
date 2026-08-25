/**
 * ===============================================================
 * Cliente da API
 *
 * Um so lugar para falar com o backend. Concentra tres coisas que
 * seriam facilmente esquecidas se ficassem espalhadas:
 *
 *   - mandar os cookies de sessao junto (credentials)
 *   - transformar erro do servidor em Error com mensagem em
 *     portugues, ja pronta para a tela
 *   - nunca chamar endereco de fora: todo caminho e relativo,
 *     entao o app so conversa com o proprio servidor
 * ===============================================================
 */

/** Erro vindo da API, com codigo estavel para o app tratar. */
export class ErroDaApi extends Error {
  constructor(mensagem, { codigo, status } = {}) {
    super(mensagem);
    this.name = 'ErroDaApi';
    this.codigo = codigo ?? 'erro_desconhecido';
    this.status = status ?? 0;
  }
}

/**
 * Faz uma requisicao para a API.
 *
 * @param {string} caminho  sempre relativo, comecando com /api
 * @param {{metodo?: string, corpo?: unknown, sinal?: AbortSignal}} [opcoes]
 */
export async function pedir(caminho, { metodo = 'GET', corpo, sinal } = {}) {
  let resposta;

  try {
    resposta = await fetch(caminho, {
      method: metodo,
      // "same-origin" manda o cookie de sessao, e so para o
      // proprio servidor.
      credentials: 'same-origin',
      headers: corpo === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: sinal,
    });
  } catch (erro) {
    if (erro.name === 'AbortError') throw erro;
    throw new ErroDaApi(
      'Não foi possível falar com o servidor. Verifique se ele está rodando.',
      { codigo: 'sem_conexao' },
    );
  }

  if (resposta.status === 204) return null;

  const dados = await resposta.json().catch(() => null);

  if (!resposta.ok) {
    throw new ErroDaApi(dados?.erro?.mensagem ?? `O servidor respondeu ${resposta.status}.`, {
      codigo: dados?.erro?.codigo,
      status: resposta.status,
    });
  }

  return dados;
}

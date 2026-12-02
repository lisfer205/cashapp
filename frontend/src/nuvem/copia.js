/**
 * ===============================================================
 * A copia dos dados no aparelho
 *
 * Para o app abrir sem internet -- e abrir na hora, mesmo com
 * internet -- o aparelho guarda uma copia do repositorio: os
 * arquivos de dados exatamente como estao no GitHub, ou seja,
 * CIFRADOS. Nada aqui e texto claro.
 *
 * Ao abrir, o app mostra a copia na hora e, em segundo plano,
 * pergunta ao GitHub se ha novidade. Na maioria das vezes nao ha,
 * e isso custa uma consulta so.
 *
 * Mora no IndexedDB (o localStorage tem limite de poucos MB, e os
 * lancamentos crescem todo ano). Se o navegador nao tiver IndexedDB
 * (ou bloquear, como em algumas janelas anonimas), o app funciona
 * igual, so sem abrir offline.
 * ===============================================================
 */

const BANCO = 'cashapp';
const LOJA = 'copias';

function abrirBanco() {
  return new Promise((resolver, rejeitar) => {
    const pedido = indexedDB.open(BANCO, 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore(LOJA);
    pedido.onsuccess = () => resolver(pedido.result);
    pedido.onerror = () => rejeitar(pedido.error);
  });
}

/** Uma operacao numa transacao propria, que fecha o banco no fim. */
async function operar(modo, fazer) {
  const banco = await abrirBanco();
  return new Promise((resolver, rejeitar) => {
    const transacao = banco.transaction(LOJA, modo);
    const pedido = fazer(transacao.objectStore(LOJA));
    transacao.oncomplete = () => {
      banco.close();
      resolver(pedido?.result);
    };
    transacao.onerror = transacao.onabort = () => {
      banco.close();
      rejeitar(transacao.error);
    };
  });
}

/**
 * A copia de um repositorio, guardada no aparelho.
 *
 * Gravacoes saem em fila, na ordem: uma gravacao antiga nunca
 * chega depois de uma nova e a desfaz.
 *
 * @param {string} nome  um por repositorio ("dono/repositorio")
 * @returns {ReturnType<typeof copiaEmMemoria> | null}
 *   null quando o navegador nao tem IndexedDB.
 */
export function copiaNoAparelho(nome) {
  if (!globalThis.indexedDB) return null;

  let ultima = Promise.resolve();
  const emOrdem = (tarefa) => {
    // Falha ao guardar a copia nunca derruba o app: ela e so um
    // atalho, os dados de verdade estao no GitHub.
    ultima = ultima.then(tarefa).catch(() => {});
    return ultima;
  };

  return {
    ler: () => operar('readonly', (loja) => loja.get(nome)).catch(() => null),
    gravar: (estado) => emOrdem(() => operar('readwrite', (loja) => loja.put(estado, nome))),
    apagar: () => emOrdem(() => operar('readwrite', (loja) => loja.delete(nome))),
  };
}

/** A mesma interface, em memoria (testes). */
export function copiaEmMemoria() {
  let guardado = null;
  return {
    ler: async () => (guardado ? structuredClone(guardado) : null),
    gravar: async (estado) => {
      guardado = structuredClone(estado);
    },
    apagar: async () => {
      guardado = null;
    },
    /** So para os testes espiarem o que foi guardado. */
    espiar: () => guardado,
  };
}

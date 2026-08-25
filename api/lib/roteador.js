/**
 * ===============================================================
 * Roteador minimo
 *
 * Faz o papel do Express em ~70 linhas: casa metodo + caminho e
 * chama a funcao certa, extraindo parametros como ":id".
 *
 * Exemplo:
 *   roteador.get('/api/perfis/:id', (req, res, { parametros }) => ...)
 * ===============================================================
 */

import { ErroHttp } from './http.js';

/**
 * Converte um padrao como "/api/perfis/:id" numa expressao regular
 * e devolve tambem a lista de nomes dos parametros encontrados.
 */
function compilarPadrao(padrao) {
  const nomes = [];

  const fonte = padrao
    // Escapa tudo que tem significado especial em regex...
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    // ...e so entao troca os ":parametros" por grupos de captura.
    .replace(/:([A-Za-z_][A-Za-z0-9_]*)/g, (_, nome) => {
      nomes.push(nome);
      return '([^/]+)';
    });

  return { regex: new RegExp(`^${fonte}/?$`), nomes };
}

export function criarRoteador() {
  /** @type {{metodo: string, regex: RegExp, nomes: string[], manipulador: Function}[]} */
  const rotas = [];

  function registrar(metodo, padrao, manipulador) {
    const { regex, nomes } = compilarPadrao(padrao);
    rotas.push({ metodo, regex, nomes, manipulador });
  }

  return {
    get: (padrao, fn) => registrar('GET', padrao, fn),
    post: (padrao, fn) => registrar('POST', padrao, fn),
    put: (padrao, fn) => registrar('PUT', padrao, fn),
    patch: (padrao, fn) => registrar('PATCH', padrao, fn),
    delete: (padrao, fn) => registrar('DELETE', padrao, fn),

    /**
     * Encontra a rota correspondente e a executa.
     * Lanca ErroHttp 404 (caminho inexistente) ou 405 (caminho
     * existe, mas nao com esse metodo).
     */
    async despachar(req, res) {
      const url = new URL(req.url, 'http://interno');
      const caminho = decodeURIComponent(url.pathname);

      let caminhoExiste = false;

      for (const rota of rotas) {
        const casou = rota.regex.exec(caminho);
        if (!casou) continue;

        caminhoExiste = true;
        if (rota.metodo !== req.method) continue;

        // Monta { id: "abc" } a partir dos grupos capturados.
        const parametros = {};
        rota.nomes.forEach((nome, indice) => {
          parametros[nome] = casou[indice + 1];
        });

        return rota.manipulador(req, res, {
          parametros,
          consulta: url.searchParams,
        });
      }

      if (caminhoExiste) {
        throw new ErroHttp(405, `Metodo ${req.method} nao permitido aqui.`, 'metodo_nao_permitido');
      }
      throw new ErroHttp(404, 'Endereco nao encontrado.', 'nao_encontrado');
    },
  };
}

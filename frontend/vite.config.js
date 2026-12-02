/**
 * ===============================================================
 * Configuracao do Vite (e do Vitest)
 * ===============================================================
 */

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

/**
 * Politica de seguranca de conteudo (CSP).
 *
 * O aparelho guarda no navegador o token do GitHub e a chave de
 * criptografia. Um script injetado leria os dois. Esta politica
 * diz ao navegador: so rode JavaScript vindo do proprio app, e so
 * converse com a API do GitHub.
 *
 * Antes quem mandava isso era o nginx. O GitHub Pages nao deixa
 * configurar cabecalhos, entao vai numa <meta> no index.html --
 * so no build: em desenvolvimento o Vite injeta scripts inline e a
 * politica o quebraria.
 *
 * 'unsafe-inline' no estilo: o React e os graficos usam style="".
 * Estilo nao executa codigo; o que importa e script-src.
 */
const POLITICA = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self' https://api.github.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

function politicaDeSeguranca() {
  return {
    name: 'cashapp-politica-de-seguranca',
    apply: 'build',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) =>
        html.replace(
          '<meta charset="UTF-8" />',
          `<meta charset="UTF-8" />
    <meta http-equiv="Content-Security-Policy" content="${POLITICA}" />`,
        ),
    },
  };
}

/**
 * Gera o dist/sw.js a partir de pwa/service-worker.js, com a lista
 * de TODOS os arquivos do build (para o app abrir sem internet) e
 * uma versao tirada do conteudo deles: build igual, versao igual;
 * qualquer mudanca, versao nova -- e o aparelho baixa de novo.
 */
function serviceWorker() {
  let pasta;
  return {
    name: 'cashapp-service-worker',
    apply: 'build',
    configResolved(config) {
      pasta = join(config.root, config.build.outDir);
    },
    closeBundle() {
      const arquivos = [];
      const percorrer = (dir) => {
        for (const nome of readdirSync(dir)) {
          const caminho = join(dir, nome);
          if (statSync(caminho).isDirectory()) percorrer(caminho);
          // No Windows, relative() devolve "assets\x.js".
          else arquivos.push(relative(pasta, caminho).split(sep).join('/'));
        }
      };
      percorrer(pasta);

      // O 404.html e copia do index.html; o sw.js nao se guarda a si.
      const lista = arquivos.filter((a) => a !== 'sw.js' && a !== '404.html').sort();

      const resumo = createHash('sha256');
      for (const arquivo of lista) {
        resumo.update(arquivo);
        resumo.update(readFileSync(join(pasta, arquivo)));
      }
      const versao = resumo.digest('hex').slice(0, 12);

      const modelo = readFileSync(fileURLToPath(new URL('./pwa/service-worker.js', import.meta.url)), 'utf8');
      writeFileSync(
        join(pasta, 'sw.js'),
        modelo.replace("'__VERSAO__'", JSON.stringify(versao)).replace('__ARQUIVOS__', JSON.stringify(lista)),
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), politicaDeSeguranca(), serviceWorker()],

  /**
   * Onde o app mora. No GitHub Pages e /nome-do-repositorio/; a
   * publicacao automatica (.github/workflows/publicar.yml) preenche
   * isto. Em desenvolvimento, a raiz.
   */
  base: process.env.VITE_BASE || '/',

  server: {
    port: 5173,
    // Falha em vez de trocar de porta silenciosamente. Assim o
    // endereco que eu te passo e sempre o endereco certo.
    strictPort: true,
  },

  build: {
    outDir: 'dist',
    // Sem sourcemap em producao: nao entregamos o codigo-fonte
    // junto com o app.
    sourcemap: false,
  },

  test: {
    /**
     * A logica de negocio e feita de funcoes puras, entao o padrao
     * e rodar em Node mesmo, sem simular navegador — fica rapido.
     *
     * Os testes que montam telas pedem um DOM, e declaram isso
     * em si mesmos com o comentario:
     *
     *     // @vitest-environment jsdom
     */
    environment: 'node',
    include: ['src/**/*.test.{js,jsx}'],
  },
});

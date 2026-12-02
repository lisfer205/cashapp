/**
 * ===============================================================
 * Configuracao do Vite (e do Vitest)
 * ===============================================================
 */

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

export default defineConfig({
  plugins: [react(), politicaDeSeguranca()],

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

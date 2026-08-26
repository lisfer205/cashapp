/**
 * ===============================================================
 * Configuracao do Vite (e do Vitest)
 * ===============================================================
 */

import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],

  server: {
    port: 5173,
    // Falha em vez de trocar de porta silenciosamente. Assim o
    // endereco que eu te passo e sempre o endereco certo.
    strictPort: true,

    /**
     * Proxy do desenvolvimento.
     *
     * Faz http://localhost:5173/api/... chegar na API em :3000
     * sem sair da mesma origem. Isso importa muito: passkeys so
     * funcionam quando o site e a API compartilham exatamente o
     * mesmo endereco. Em producao quem faz esse papel e o nginx.
     */
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000',
        changeOrigin: false,
      },
    },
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

/**
 * ===============================================================
 * Rota de saude
 *
 * Serve para tres coisas:
 *   1. o Docker saber se a API subiu (healthcheck do compose)
 *   2. voce conferir rapidamente se a API esta viva
 *   3. o frontend provar que o proxy /api esta funcionando
 *
 * Nao exige login e NAO devolve nenhum dado financeiro.
 * ===============================================================
 */

import { config } from '../lib/config.js';
import { responderJson } from '../lib/http.js';

export function registrarRotasDeSaude(roteador) {
  roteador.get('/api/saude', (req, res) => {
    responderJson(res, 200, {
      ok: true,
      app: config.app.nome,
      versao: config.app.versao,
      ambiente: config.ambiente,
      fusoHorario: config.fusoHorario,
      horario: new Date().toISOString(),
      // Util no diagnostico: mostra se a chave foi configurada,
      // sem nunca revelar o valor dela.
      chaveMestraConfigurada: config.chaveMestra.length > 0,
    });
  });
}

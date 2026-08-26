/**
 * ===============================================================
 * Cashapp — servidor da API
 *
 * Node puro, sem framework. Todo o trabalho que um Express faria
 * esta em lib/roteador.js e lib/http.js.
 *
 * Rodar sozinho:  node server.js
 * Rodar com o frontend junto:  npm run dev  (na raiz do projeto)
 * ===============================================================
 */

import http from 'node:http';

import { prepararPasta } from './lib/armazenamento.js';
import { config } from './lib/config.js';
import { responderErro, ErroHttp } from './lib/http.js';
import { criarRoteador } from './lib/roteador.js';
import { prepararSegredo } from './lib/sessao.js';
import { registrarRotasDeAutenticacao } from './routes/autenticacao.js';
import { registrarRotasDeConfiguracao } from './routes/configuracao.js';
import { registrarRotasDeDados } from './routes/dados.js';
import { registrarRotasDeSaude } from './routes/saude.js';

// ---------------------------------------------------------------
// Rotas
// ---------------------------------------------------------------

const roteador = criarRoteador();
registrarRotasDeSaude(roteador);
registrarRotasDeConfiguracao(roteador);
registrarRotasDeAutenticacao(roteador);
registrarRotasDeDados(roteador);

// ---------------------------------------------------------------
// Servidor
// ---------------------------------------------------------------

const servidor = http.createServer(async (req, res) => {
  const inicio = performance.now();

  try {
    // A API so responde abaixo de /api. Qualquer outra coisa e
    // responsabilidade do nginx (que serve o site em si).
    if (!req.url?.startsWith('/api/')) {
      throw new ErroHttp(404, 'Endereco nao encontrado.', 'nao_encontrado');
    }

    await roteador.despachar(req, res);
  } catch (erro) {
    if (!res.headersSent) responderErro(res, erro);
    else res.end();
  } finally {
    // Log de uma linha por requisicao. Note que NAO registramos o
    // corpo: ele carrega valores e descricoes de gastos, e log de
    // dado financeiro nao deveria existir.
    const ms = (performance.now() - inicio).toFixed(0);
    console.log(`${req.method} ${req.url} -> ${res.statusCode} (${ms}ms)`);
  }
});

// Fecha conexoes ociosas em vez de deixa-las presas para sempre.
servidor.keepAliveTimeout = 65_000;
servidor.headersTimeout = 66_000;
servidor.requestTimeout = 30_000;

// ---------------------------------------------------------------
// Inicializacao
// ---------------------------------------------------------------

async function iniciar() {
  /**
   * Sem chave mestra nao subimos, nem em desenvolvimento.
   *
   * A tentacao seria gravar em texto puro quando a chave falta,
   * "so para facilitar". Mas ai existiriam dois modos de gravacao,
   * e o dia em que o modo errado rodar em producao ninguem
   * perceberia — os dados so ficariam abertos no disco. Um caminho
   * so, sempre criptografado.
   */
  if (!config.chaveMestra) {
    console.error('[fatal] CHAVE_MESTRA nao configurada.');
    console.error('        Os dados financeiros so sao gravados criptografados, entao');
    console.error('        a API nao sobe sem ela.');
    console.error('');
    console.error('        Como resolver: copie .env.example para .env e gere a chave com');
    console.error('        node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'base64\'))"');
    process.exit(1);
  }

  // Garante que a pasta de dados existe antes de qualquer escrita.
  await prepararPasta();

  // Carrega (ou cria, no primeiro boot) a chave que assina os
  // cookies de sessao.
  await prepararSegredo();

  servidor.listen(config.porta, config.host, () => {
    console.log(`${config.app.nome} API v${config.app.versao} (${config.ambiente})`);
    console.log(`  escutando em http://${config.host}:${config.porta}`);
    console.log(`  dados em     ${config.diretorioDados}`);
    console.log(`  passkeys em  ${config.passkey.origemEsperada} (rpId: ${config.passkey.rpId})`);
  });
}

// ---------------------------------------------------------------
// Encerramento limpo
//
// Sem isso, o "docker compose down" mata o processo no meio de uma
// escrita e pode corromper um arquivo de dados.
// ---------------------------------------------------------------

let encerrando = false;

function encerrar(sinal) {
  if (encerrando) return;
  encerrando = true;
  console.log(`\nRecebido ${sinal}, encerrando com calma...`);

  servidor.close(() => {
    console.log('Servidor encerrado.');
    process.exit(0);
  });

  // Se alguma conexao travar, nao ficamos presos para sempre.
  setTimeout(() => {
    console.error('Encerramento forcado apos 10s.');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGTERM', () => encerrar('SIGTERM'));
process.on('SIGINT', () => encerrar('SIGINT'));

process.on('unhandledRejection', (motivo) => {
  console.error('[promessa rejeitada sem tratamento]', motivo);
});

iniciar().catch((erro) => {
  console.error('[fatal] Nao foi possivel iniciar a API:', erro);
  process.exit(1);
});

/**
 * ===============================================================
 * Cashapp — modo desenvolvimento
 *
 * Sobe a API e o frontend ao mesmo tempo, numa janela so, com a
 * saida de cada um identificada por cor.
 *
 * Nao usa nenhuma biblioteca externa de proposito: e Node puro,
 * chamando os programas diretamente. Menos dependencia, menos
 * coisa para dar errado.
 *
 * Uso:  npm run dev
 * Parar: Ctrl + C
 * ===============================================================
 */

import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Caminhos executados diretamente pelo Node, sem passar por
// npm/npx. Isso evita a camada de shell e funciona igual no
// Windows, no macOS e no Linux.
const SERVIDOR_API = path.join(RAIZ, 'api', 'server.js');
const BINARIO_VITE = path.join(RAIZ, 'frontend', 'node_modules', 'vite', 'bin', 'vite.js');
const ARQUIVO_ENV = path.join(RAIZ, '.env');

// Cores ANSI para diferenciar quem esta falando no terminal.
const CORES = {
  api: '\x1b[36m',      // ciano
  web: '\x1b[35m',      // magenta
  aviso: '\x1b[33m',    // amarelo
  erro: '\x1b[31m',     // vermelho
  fim: '\x1b[0m',
};

// ---------------------------------------------------------------
// Verificacoes antes de comecar
// ---------------------------------------------------------------

if (!existsSync(BINARIO_VITE)) {
  console.error(
    `\n${CORES.erro}As dependencias ainda nao foram instaladas.${CORES.fim}\n\n` +
    `  Rode este comando primeiro:\n\n` +
    `      npm run instalar\n`
  );
  process.exit(1);
}

/**
 * Cria um .env de desenvolvimento com uma chave nova.
 *
 * Chamado so quando o arquivo nao existe. A chave gerada aqui vale
 * apenas para a sua maquina — no servidor de casa, gere outra.
 */
function criarEnvDeDesenvolvimento() {
  const chave = randomBytes(32).toString('base64');

  const conteudo = [
    '# Configuracao LOCAL de desenvolvimento do Cashapp.',
    '# Gerado automaticamente por scripts/dev.js.',
    '# Este arquivo NAO vai para o Git (ver .gitignore).',
    '# Para o servidor de casa, gere uma CHAVE_MESTRA diferente.',
    '',
    'PORTA_WEB=8080',
    'API_PORTA=3000',
    'TZ=America/Sao_Paulo',
    '',
    'RP_NOME=Cashapp',
    'RP_ID=localhost',
    'ORIGEM_ESPERADA=http://localhost:5173',
    '',
    `CHAVE_MESTRA=${chave}`,
    '',
  ].join('\n');

  writeFileSync(ARQUIVO_ENV, conteudo, { encoding: 'utf8', mode: 0o600 });

  console.log(
    `${CORES.aviso}Criei um arquivo .env com uma chave de criptografia nova.${CORES.fim}\n` +
    `  Ele fica so na sua maquina e nao vai para o Git.\n`,
  );
}

// ---------------------------------------------------------------
// Inicializacao dos dois processos
// ---------------------------------------------------------------

/** Processos filhos vivos, para conseguir encerrar todos juntos. */
const processos = [];
let encerrando = false;

/**
 * Sobe um processo Node e repassa a saida dele para o terminal,
 * prefixando cada linha com o nome do servico.
 *
 * @param {string} nome    rotulo curto que aparece no terminal
 * @param {string[]} args  argumentos passados ao Node
 * @param {object} opcoes  { cwd, env }
 */
function iniciar(nome, args, opcoes) {
  const filho = spawn(process.execPath, args, {
    cwd: opcoes.cwd,
    env: { ...process.env, ...opcoes.env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const prefixo = `${CORES[nome]}[${nome}]${CORES.fim} `;

  // Repassa linha a linha para o prefixo nao cortar a saida no meio.
  const repassar = (fluxo, destino) => {
    let sobra = '';
    fluxo.setEncoding('utf8');
    fluxo.on('data', (pedaco) => {
      const linhas = (sobra + pedaco).split('\n');
      sobra = linhas.pop() ?? '';
      for (const linha of linhas) destino.write(prefixo + linha + '\n');
    });
    fluxo.on('end', () => {
      if (sobra) destino.write(prefixo + sobra + '\n');
    });
  };

  repassar(filho.stdout, process.stdout);
  repassar(filho.stderr, process.stderr);

  filho.on('exit', (codigo, sinal) => {
    if (encerrando) return;
    console.error(
      `\n${CORES.erro}O processo "${nome}" parou` +
      `${codigo !== null ? ` (codigo ${codigo})` : ` (sinal ${sinal})`}.${CORES.fim}\n` +
      `Encerrando o restante para voce nao ficar com meio ambiente rodando.\n`
    );
    encerrarTudo(codigo ?? 1);
  });

  filho.on('error', (e) => {
    console.error(`${CORES.erro}Falha ao iniciar "${nome}": ${e.message}${CORES.fim}`);
    encerrarTudo(1);
  });

  processos.push(filho);
  return filho;
}

/** Mata todos os processos filhos e sai. */
function encerrarTudo(codigo) {
  if (encerrando) return;
  encerrando = true;
  for (const p of processos) {
    if (!p.killed) {
      // No Windows o SIGTERM nao existe de verdade; o Node traduz
      // isso para um encerramento equivalente.
      try { p.kill(); } catch { /* ja morreu */ }
    }
  }
  // Da um instante para os filhos escreverem as ultimas linhas.
  setTimeout(() => process.exit(codigo), 150);
}

process.on('SIGINT', () => {
  console.log(`\n${CORES.aviso}Encerrando...${CORES.fim}`);
  encerrarTudo(0);
});
process.on('SIGTERM', () => encerrarTudo(0));

// ---------------------------------------------------------------
// Sobe a API
// ---------------------------------------------------------------

// O "--watch" e nativo do Node: reinicia a API sozinho sempre que
// um arquivo dela muda. Nao precisa de nodemon.
const argumentosApi = ['--watch'];

// A API so grava dados criptografados, entao ela nao sobe sem a
// CHAVE_MESTRA. Em desenvolvimento nao faz sentido travar o
// projeto por causa disso: se o .env nao existir, criamos um com
// uma chave nova.
if (!existsSync(ARQUIVO_ENV)) {
  criarEnvDeDesenvolvimento();
}

// O Node carrega o .env sozinho (recurso nativo, sem dotenv).
argumentosApi.push(`--env-file=${ARQUIVO_ENV}`);

argumentosApi.push(SERVIDOR_API);

iniciar('api', argumentosApi, {
  cwd: path.join(RAIZ, 'api'),
  env: {
    NODE_ENV: 'development',
    // Em desenvolvimento a API escuta so na propria maquina.
    // Assim ela nao fica exposta para o wifi da empresa/casa.
    API_HOST: process.env.API_HOST ?? '127.0.0.1',
    API_PORTA: process.env.API_PORTA ?? '3000',
  },
});

// ---------------------------------------------------------------
// Sobe o frontend (Vite)
// ---------------------------------------------------------------

iniciar('web', [BINARIO_VITE], {
  cwd: path.join(RAIZ, 'frontend'),
  env: { NODE_ENV: 'development' },
});

console.log(
  `\n${CORES.aviso}Cashapp em modo desenvolvimento.${CORES.fim}\n` +
  `  Abra:  http://localhost:5173\n` +
  `  Parar: Ctrl + C\n`
);

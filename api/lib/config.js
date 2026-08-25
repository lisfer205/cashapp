/**
 * ===============================================================
 * Configuracao da API
 *
 * Le tudo de variaveis de ambiente, com valores padrao seguros
 * para desenvolvimento. Nenhum segredo fica escrito no codigo.
 * ===============================================================
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ_API = path.resolve(AQUI, '..');
const RAIZ_PROJETO = path.resolve(RAIZ_API, '..');

/** Le uma variavel de texto, tratando string vazia como ausente. */
function texto(nome, padrao) {
  const valor = process.env[nome];
  return valor === undefined || valor.trim() === '' ? padrao : valor.trim();
}

/** Le uma variavel numerica, ignorando lixo. */
function numero(nome, padrao) {
  const valor = Number(process.env[nome]);
  return Number.isFinite(valor) && valor > 0 ? valor : padrao;
}

export const config = {
  /** "development" ou "production" */
  ambiente: texto('NODE_ENV', 'development'),

  /** Identificacao do app, usada nos logs e nas passkeys. */
  app: {
    nome: 'Cashapp',
    versao: '0.1.0',
  },

  /** Rede */
  porta: numero('API_PORTA', 3000),
  host: texto('API_HOST', '127.0.0.1'),

  /**
   * Pasta onde ficam os dados financeiros.
   * Padrao: <raiz do projeto>/data
   */
  diretorioDados: path.resolve(texto('DIRETORIO_DADOS', path.join(RAIZ_PROJETO, 'data'))),

  /**
   * WebAuthn / passkeys.
   * "rpId" e o dominio (sem protocolo e sem porta); "origemEsperada"
   * e o endereco completo. Os dois precisam bater com o que o
   * navegador ve, ou o login por digital falha.
   */
  passkey: {
    rpNome: texto('RP_NOME', 'Cashapp'),
    rpId: texto('RP_ID', 'localhost'),
    origemEsperada: texto('ORIGEM_ESPERADA', 'http://localhost:5173'),
  },

  /** Chave que criptografa os arquivos de dados em repouso. */
  chaveMestra: texto('CHAVE_MESTRA', ''),

  /** Fuso usado para decidir em que dia cada lancamento cai. */
  fusoHorario: texto('TZ', 'America/Sao_Paulo'),
};

export const emProducao = config.ambiente === 'production';
export const emDesenvolvimento = !emProducao;

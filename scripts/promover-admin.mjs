/**
 * ===============================================================
 * Devolver a administracao do grupo -- a saida de emergencia
 *
 * Para quando a administracao foi transferida pelo app e quem a
 * recebeu nao pode (ou nao quer) devolver: celular perdido,
 * viagem, desentendimento. Roda no computador, direto contra o
 * repositorio de dados no GitHub.
 *
 * Precisa de duas coisas, que o script PERGUNTA (nao passe no
 * comando: ficaria gravado no historico do terminal):
 *
 *   - uma chave de acesso do GitHub ao repositorio de dados
 *     (a mesma do app, ou uma nova criada do mesmo jeito)
 *   - a chave de criptografia do grupo
 *
 * COMO USAR (PowerShell), na pasta do projeto:
 *
 *   Listar os perfis:
 *     node scripts/promover-admin.mjs seu-usuario/cashapp-dados
 *
 *   Promover:
 *     node scripts/promover-admin.mjs seu-usuario/cashapp-dados ID-DO-PERFIL
 *
 * Os aparelhos abertos veem a mudanca na proxima atualizacao (ao
 * voltar para o app, ou em ate um minuto).
 * ===============================================================
 */

import { createInterface } from 'node:readline/promises';

import { criarArmazem } from '../frontend/src/nuvem/armazem.js';
import { importarChave } from '../frontend/src/nuvem/cifra.js';
import { criarClienteGitHub } from '../frontend/src/nuvem/github.js';
import { listarPerfis, promoverAdmin } from '../frontend/src/servidor/administracao.js';

const [repositorioBruto, alvoId] = process.argv.slice(2);

if (!repositorioBruto) {
  console.log('\nUso:');
  console.log('  node scripts/promover-admin.mjs seu-usuario/cashapp-dados            (lista os perfis)');
  console.log('  node scripts/promover-admin.mjs seu-usuario/cashapp-dados ID-DO-PERFIL  (promove)\n');
  process.exit(1);
}

const [dono, repositorio] = repositorioBruto
  .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
  .replace(/\.git$/i, '')
  .replace(/\/+$/, '')
  .split('/');

if (!dono || !repositorio) {
  console.error('\nNão entendi o repositório. Escreva assim: seu-usuario/cashapp-dados\n');
  process.exit(1);
}

// ---------------------------------------------------------------
// As duas chaves
// ---------------------------------------------------------------

const terminal = createInterface({ input: process.stdin, output: process.stdout });
const token = (process.env.GITHUB_TOKEN || (await terminal.question('\nChave de acesso do GitHub (github_pat_...): '))).trim();
const textoDaChave = (process.env.CASHAPP_CHAVE || (await terminal.question('Chave de criptografia do grupo: '))).trim();
terminal.close();

let chave;
try {
  chave = await importarChave(textoDaChave);
} catch {
  console.error('\nA chave de criptografia não está no formato certo. Confira se copiou inteira.\n');
  process.exit(1);
}

const armazem = criarArmazem({
  github: criarClienteGitHub({ dono, repositorio, token }),
  chave,
});

// ---------------------------------------------------------------
// Ler
// ---------------------------------------------------------------

let modelo;
try {
  const lido = await armazem.carregar();
  if (!lido.preparado) {
    console.error(`\n${dono}/${repositorio} ainda não tem um grupo do Cashapp.\n`);
    process.exit(1);
  }
  modelo = lido.modelo;
} catch (erro) {
  console.error(`\n${erro.message}\n`);
  process.exit(1);
}

// ---------------------------------------------------------------
// Sem id: so lista
// ---------------------------------------------------------------

if (!alvoId) {
  const { grupo, perfis } = listarPerfis(modelo);

  console.log(`\nGrupo: ${grupo}  (${dono}/${repositorio})\n`);
  for (const perfil of perfis) {
    const marcas = [
      perfil.admin ? 'ADMINISTRADOR' : 'membro',
      perfil.ativo ? null : 'desativado',
      perfil.entrou ? null : 'ainda não abriu o convite',
    ].filter(Boolean);

    console.log(`  ${perfil.id}`);
    console.log(`    ${perfil.nome} — ${marcas.join(' · ')}\n`);
  }

  console.log('Para promover alguém, rode de novo com o id no fim:');
  console.log(`  node scripts/promover-admin.mjs ${dono}/${repositorio} ID-DO-PERFIL\n`);
  process.exit(0);
}

// ---------------------------------------------------------------
// Com id: promove
// ---------------------------------------------------------------

// Primeiro numa copia: id errado ou "ja e admin" nao tocam no
// repositorio.
let previa;
try {
  previa = promoverAdmin(structuredClone(modelo), alvoId);
} catch (erro) {
  console.error(`\n${erro.message}\n`);
  process.exit(1);
}

if (previa.nadaAFazer) {
  console.log(`\n${previa.promovido} já é o administrador. Nada a fazer.\n`);
  process.exit(0);
}

let resultado;
try {
  // Refeito sobre a versao mais nova, se alguem gravou no meio.
  await armazem.alterar((atual) => {
    resultado = promoverAdmin(atual, alvoId);
  }, `Administração passada a ${previa.promovido} (script de emergência)`);
} catch (erro) {
  console.error(`\n${erro.message}\n`);
  process.exit(1);
}

console.log(`\n${resultado.promovido} agora é o administrador do grupo.`);
if (resultado.anterior) {
  console.log(`${resultado.anterior} passou a ser membro, com as permissões de um membro.`);
}
console.log('Os aparelhos abertos veem a mudança na próxima atualização.\n');

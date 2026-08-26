/**
 * ===============================================================
 * Promover um perfil a administrador — pelo servidor
 *
 * A saida de emergencia.
 *
 * Transferir a administracao pelo app e sem volta: quem transfere
 * deixa de ser administrador na hora, e so o novo administrador
 * pode devolver. Se a outra pessoa perder o celular, viajar, ou
 * simplesmente nao quiser devolver, nao existe botao no app que
 * resolva.
 *
 * Este script resolve. Ele exige acesso ao servidor e a
 * CHAVE_MESTRA — ou seja, exige ser dono da maquina onde os dados
 * moram. Quem tem isso ja podia editar os arquivos na mao de
 * qualquer jeito; o script so torna o caminho seguro e obvio, em
 * vez de mexer em JSON criptografado no braco.
 *
 * COMO USAR (na pasta do projeto, no servidor):
 *
 *   Listar os perfis:
 *     node --env-file=.env api/scripts/promover-admin.mjs
 *
 *   Promover:
 *     node --env-file=.env api/scripts/promover-admin.mjs <id-do-perfil>
 * ===============================================================
 */

import { atualizarBanco, lerBanco } from '../lib/bd.js';
import { config } from '../lib/config.js';
import { permissoesEfetivas } from '../lib/permissoes.js';

if (!config.chaveMestra) {
  console.error('\nCHAVE_MESTRA nao configurada.');
  console.error('Rode com:  node --env-file=.env api/scripts/promover-admin.mjs\n');
  process.exit(1);
}

const alvoId = process.argv[2];
const banco = await lerBanco();

if (banco.perfis.length === 0) {
  console.error('\nNenhum perfil existe neste servidor ainda.');
  console.error(`Pasta de dados: ${config.diretorioDados}\n`);
  process.exit(1);
}

// ---------------------------------------------------------------
// Sem argumento: so lista
// ---------------------------------------------------------------

if (!alvoId) {
  console.log(`\nPerfis em ${config.diretorioDados}\n`);

  for (const grupo of banco.grupos) {
    console.log(`  Grupo: ${grupo.nome}`);

    for (const perfil of banco.perfis.filter((p) => p.grupo_id === grupo.id)) {
      const passkeys = banco.passkeys.filter((k) => k.perfil_id === perfil.id).length;

      const marcas = [
        perfil.papel === 'admin' ? 'ADMINISTRADOR' : 'membro',
        perfil.ativo ? null : 'inativo',
        passkeys === 0 ? 'sem acesso cadastrado' : `${passkeys} dispositivo(s)`,
      ].filter(Boolean);

      console.log(`    ${perfil.id}`);
      console.log(`      ${perfil.nome} — ${marcas.join(' · ')}`);
    }

    console.log('');
  }

  console.log('Para promover alguem:');
  console.log('  node --env-file=.env api/scripts/promover-admin.mjs <id-do-perfil>\n');
  process.exit(0);
}

// ---------------------------------------------------------------
// Com argumento: promove
// ---------------------------------------------------------------

const alvo = banco.perfis.find((p) => p.id === alvoId);

if (!alvo) {
  console.error(`\nNao encontrei nenhum perfil com o id ${alvoId}.`);
  console.error('Rode sem argumento para ver a lista.\n');
  process.exit(1);
}

if (alvo.papel === 'admin') {
  console.log(`\n${alvo.nome} ja e o administrador. Nada a fazer.\n`);
  process.exit(0);
}

const temAcesso = banco.passkeys.some((k) => k.perfil_id === alvo.id);

if (!temAcesso) {
  console.error(`\n${alvo.nome} ainda nao cadastrou nenhum dispositivo.`);
  console.error('Promover agora criaria um administrador que nao consegue entrar.');
  console.error('Peca para essa pessoa entrar pelo menos uma vez antes.\n');
  process.exit(1);
}

if (!alvo.ativo) {
  console.error(`\n${alvo.nome} esta com o perfil desativado. Reative antes de promover.\n`);
  process.exit(1);
}

let anterior = null;

await atualizarBanco((b) => {
  const perfil = b.perfis.find((p) => p.id === alvoId);
  const adminAtual = b.perfis.find((p) => p.grupo_id === perfil.grupo_id && p.papel === 'admin');

  if (adminAtual) {
    // Um administrador por grupo: o bastao passa, nao duplica.
    adminAtual.papel = 'membro';
    adminAtual.permissoes = permissoesEfetivas(adminAtual);
    anterior = adminAtual.nome;
  }

  perfil.papel = 'admin';
  perfil.permissoes = null;
});

console.log(`\n${alvo.nome} agora e o administrador do grupo.`);
if (anterior) console.log(`${anterior} passou a ser membro, com as permissoes que tinha.`);
console.log('\nAs sessoes abertas continuam validas — as telas se ajustam na proxima leitura.\n');

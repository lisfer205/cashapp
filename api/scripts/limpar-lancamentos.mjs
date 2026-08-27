/**
 * Apaga TODOS os lancamentos de todos os grupos.
 *
 * Existe para limpar dados de teste antes de comecar a usar o app
 * de verdade. Diferente do "arquivar" da interface, aqui o registro
 * some do arquivo mesmo -- e por isso este script nao esta exposto
 * na API: e destrutivo e sem volta.
 *
 * Faca copia da pasta ./data antes de rodar.
 *
 * Uso:
 *   node --env-file=.env api/scripts/limpar-lancamentos.mjs
 */
import { lerBanco, atualizarEstado } from '../lib/bd.js';

const banco = await lerBanco();
const grupos = banco.grupos ?? [];

if (grupos.length === 0) {
  console.log('Nenhum grupo encontrado. Nada a fazer.');
  process.exit(0);
}

for (const grupo of grupos) {
  let quantos = 0;

  await atualizarEstado(grupo.id, (estado) => {
    quantos = (estado.lancamentos ?? []).length;
    estado.lancamentos = [];
  });

  console.log(`${grupo.nome}: ${quantos} lancamento(s) apagado(s).`);
}

console.log('\nPronto. Categorias, contas, metas, perfis e passkeys ficaram intactos.');

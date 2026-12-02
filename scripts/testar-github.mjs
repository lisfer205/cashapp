/**
 * ===============================================================
 * Teste contra o GitHub DE VERDADE
 *
 * Os testes automaticos usam um GitHub falso. Este script confere
 * que o falso nao mente: roda as mesmas operacoes num repositorio
 * real e mostra o resultado de cada uma.
 *
 * Use um repositorio SO PARA ISTO, privado e vazio -- nunca o de
 * dados da familia. O script escreve nele.
 *
 * Como rodar (PowerShell), na pasta do projeto:
 *
 *   $env:GITHUB_TOKEN = "github_pat_..."
 *   node scripts/testar-github.mjs SEU-USUARIO cashapp-teste
 *
 * A chave de criptografia do teste fica em scripts/.chave-de-teste
 * (fora do Git), para o script poder rodar mais de uma vez no
 * mesmo repositorio.
 * ===============================================================
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { criarArmazem } from '../frontend/src/nuvem/armazem.js';
import { gerarChave, importarChave } from '../frontend/src/nuvem/cifra.js';
import { criarClienteGitHub } from '../frontend/src/nuvem/github.js';

const [dono, repositorio] = process.argv.slice(2);
const token = process.env.GITHUB_TOKEN;

if (!dono || !repositorio || !token) {
  console.log('Uso: node scripts/testar-github.mjs SEU-USUARIO NOME-DO-REPOSITORIO');
  console.log('     com a variável GITHUB_TOKEN preenchida antes.');
  process.exit(1);
}

const arquivoDaChave = fileURLToPath(new URL('./.chave-de-teste', import.meta.url));
if (!existsSync(arquivoDaChave)) writeFileSync(arquivoDaChave, gerarChave());
const chave = await importarChave(readFileSync(arquivoDaChave, 'utf8'));

const github = criarClienteGitHub({ dono, repositorio, token });
const aparelho = () => criarArmazem({ github, chave });

let falhas = 0;

async function passo(nome, executar) {
  const inicio = Date.now();
  try {
    const detalhe = await executar();
    console.log(`  ok    ${nome} (${Date.now() - inicio} ms)${detalhe ? ` — ${detalhe}` : ''}`);
  } catch (erro) {
    falhas += 1;
    console.log(`  FALHA ${nome}\n        ${erro.codigo ? `[${erro.codigo}] ` : ''}${erro.message}`);
  }
}

console.log(`\nTestando ${dono}/${repositorio} no GitHub de verdade\n`);

const marca = new Date().toISOString();

await passo('ver se o repositório é privado', async () => {
  const { privado } = await github.lerInformacoes();
  if (!privado) throw new Error('O repositório é público: o app recusaria criar um grupo nele.');
  return 'privado';
});

await passo('ler o repositório', async () => {
  const { preparado } = await aparelho().carregar();
  return preparado ? 'já preparado por uma rodada anterior' : 'vazio, será preparado';
});

await passo('preparar (só na primeira rodada)', async () => {
  const { preparado } = await aparelho().carregar();
  if (preparado) return 'pulado';
  await aparelho().preparar({ perfis: [{ id: 'p1', nome: 'Teste' }], lancamentos: [] });
  return 'cofre e dados criados';
});

await passo('gravar um lançamento', async () => {
  await aparelho().alterar((m) => {
    m.lancamentos ??= [];
    m.lancamentos.push({ id: `teste-${Date.now()}`, data: marca.slice(0, 10), descricao: marca });
  }, 'Teste: um lançamento');
});

await passo('outro aparelho lê o que foi gravado', async () => {
  const { modelo } = await aparelho().carregar();
  if (!modelo.lancamentos.some((l) => l.descricao === marca)) {
    throw new Error('O lançamento gravado não apareceu na leitura.');
  }
  return `${modelo.lancamentos.length} lançamento(s) no total`;
});

await passo('dois aparelhos gravando ao mesmo tempo: nenhum se perde', async () => {
  const a = aparelho();
  const b = aparelho();
  await a.carregar();
  await b.carregar();

  await Promise.all([
    a.alterar((m) => {
      m.lancamentos.push({ id: `a-${Date.now()}`, data: marca.slice(0, 10), descricao: `A ${marca}` });
    }, 'Teste: aparelho A'),
    b.alterar((m) => {
      m.lancamentos.push({ id: `b-${Date.now()}`, data: marca.slice(0, 10), descricao: `B ${marca}` });
    }, 'Teste: aparelho B'),
  ]);

  const { modelo } = await aparelho().carregar();
  const achou = (texto) => modelo.lancamentos.some((l) => l.descricao === texto);
  if (!achou(`A ${marca}`) || !achou(`B ${marca}`)) {
    throw new Error('Um dos dois lançamentos se perdeu.');
  }
});

await passo('mudar de ano move o lançamento de arquivo', async () => {
  await aparelho().alterar((m) => {
    const l = m.lancamentos.find((x) => x.descricao === marca);
    l.data = '2001-01-01';
  }, 'Teste: mudar de ano');

  const ponta = await github.lerPonta();
  const arquivos = await github.listarArquivos(ponta.arvore);
  if (!arquivos.has('dados/lancamentos/2001.json')) throw new Error('O arquivo de 2001 não apareceu.');
});

await passo('chave errada é recusada', async () => {
  const intruso = criarArmazem({ github, chave: await importarChave(gerarChave()) });
  try {
    await intruso.carregar();
  } catch (erro) {
    if (erro.codigo === 'chave_errada') return;
    throw erro;
  }
  throw new Error('Abriu os dados com uma chave aleatória!');
});

console.log(falhas === 0 ? '\nTudo certo com o GitHub de verdade.\n' : `\n${falhas} passo(s) falharam.\n`);
process.exit(falhas === 0 ? 0 : 1);

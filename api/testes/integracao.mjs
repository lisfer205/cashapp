/**
 * ===============================================================
 * Teste de integracao da API
 *
 * Sobe a API de verdade, numa pasta de dados descartavel, e
 * exercita as rotas com uma sessao valida.
 *
 * Por que isso existe: as rotas de dados exigem login por
 * passkey, e passkey precisa de um gesto humano (digital, PIN).
 * Nao da para automatizar isso. A saida e assinar um cookie de
 * sessao usando o MESMO codigo que o servidor usa para conferir —
 * o que testa o caminho real, sem furar nenhuma verificacao.
 *
 * Os dados de teste vao para uma pasta temporaria propria, criada
 * e apagada aqui dentro. Nada toca ./data.
 *
 * Rodar:  npm run test:api   (na raiz do projeto)
 * ===============================================================
 */

import { createHmac, randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

// ---------------------------------------------------------------
// Ambiente isolado — precisa vir ANTES de importar qualquer
// modulo da API, porque config.js le as variaveis no import.
// ---------------------------------------------------------------

const pastaDeDados = await mkdtemp(path.join(tmpdir(), 'cashapp-teste-'));
const PORTA = 3987;

process.env.NODE_ENV = 'development';
process.env.DIRETORIO_DADOS = pastaDeDados;
process.env.CHAVE_MESTRA = randomBytes(32).toString('base64');
process.env.API_PORTA = String(PORTA);
process.env.API_HOST = '127.0.0.1';
process.env.ORIGEM_ESPERADA = `http://localhost:${PORTA}`;
process.env.RP_ID = 'localhost';

const base = `http://127.0.0.1:${PORTA}`;

// ---------------------------------------------------------------
// Placar
// ---------------------------------------------------------------

let passou = 0;
let falhou = 0;
const falhas = [];

async function teste(nome, executar) {
  try {
    await executar();
    passou += 1;
    console.log(`  ok   ${nome}`);
  } catch (erro) {
    falhou += 1;
    falhas.push({ nome, erro });
    console.log(`  FALHA ${nome}`);
    console.log(`        ${erro.message}`);
  }
}

function conferir(condicao, mensagem) {
  if (!condicao) throw new Error(mensagem);
}

function conferirIgual(recebido, esperado, mensagem) {
  if (recebido !== esperado) {
    throw new Error(`${mensagem} (esperado ${esperado}, recebido ${recebido})`);
  }
}

// ---------------------------------------------------------------
// Preparacao dos dados
// ---------------------------------------------------------------

const bd = await import('../lib/bd.js');
const sessaoLib = await import('../lib/sessao.js');

const segredo = await sessaoLib.prepararSegredo();

let grupoPrincipal;
let admin;
let membro;
let grupoVizinho;
let adminVizinho;

await bd.atualizarBanco((banco) => {
  grupoPrincipal = bd.criarGrupo(banco, { nome: 'Casa de Teste', moeda: 'BRL' });
  admin = bd.criarPerfil(banco, {
    grupoId: grupoPrincipal.id,
    nome: 'Admin',
    papel: 'admin',
  });
  membro = bd.criarPerfil(banco, {
    grupoId: grupoPrincipal.id,
    nome: 'Membro',
    papel: 'membro',
  });

  // Um segundo grupo, para provar que um nao enxerga o outro.
  grupoVizinho = bd.criarGrupo(banco, { nome: 'Casa Vizinha', moeda: 'BRL' });
  adminVizinho = bd.criarPerfil(banco, {
    grupoId: grupoVizinho.id,
    nome: 'Vizinho',
    papel: 'admin',
  });
});

await bd.prepararEstadoInicial(grupoPrincipal.id);
await bd.prepararEstadoInicial(grupoVizinho.id);

/**
 * Assina um cookie de sessao com o mesmo segredo do servidor.
 * E a unica parte "de dentro" do teste: o resto passa pela porta
 * da frente, como qualquer navegador.
 */
function cookieDe(perfil) {
  const carga = {
    p: perfil.id,
    g: perfil.grupo_id,
    v: perfil.versao_sessao,
    exp: Math.floor(Date.now() / 1000) + 3600,
  };

  const corpo = Buffer.from(JSON.stringify(carga), 'utf8').toString('base64url');
  const assinatura = createHmac('sha256', segredo).update(corpo).digest('base64url');

  return `cashapp_sessao=${corpo}.${assinatura}`;
}

// ---------------------------------------------------------------
// Cliente HTTP
// ---------------------------------------------------------------

async function chamar(caminho, { metodo = 'GET', corpo, perfil } = {}) {
  const cabecalhos = {};
  if (perfil) cabecalhos.Cookie = cookieDe(perfil);
  if (corpo !== undefined) cabecalhos['Content-Type'] = 'application/json';

  const resposta = await fetch(`${base}${caminho}`, {
    method: metodo,
    headers: cabecalhos,
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });

  const texto = await resposta.text();
  let dados = null;
  try {
    dados = texto ? JSON.parse(texto) : null;
  } catch {
    dados = { bruto: texto };
  }

  return { status: resposta.status, dados };
}

// ---------------------------------------------------------------
// Sobe o servidor
// ---------------------------------------------------------------

await import('../server.js');

for (let tentativa = 0; tentativa < 40; tentativa += 1) {
  try {
    const r = await fetch(`${base}/api/saude`);
    if (r.ok) break;
  } catch {
    // ainda subindo
  }
  await new Promise((resolver) => setTimeout(resolver, 100));
}

console.log('\nTestes de integracao da API\n');

// ===============================================================
// Autenticacao e isolamento
// ===============================================================

console.log('Autenticacao e isolamento entre grupos');

await teste('sem sessao, /api/dados devolve 401', async () => {
  const { status } = await chamar('/api/dados');
  conferirIgual(status, 401, 'status');
});

await teste('cookie adulterado e recusado', async () => {
  const valido = cookieDe(admin);
  const adulterado = valido.slice(0, -4) + 'aaaa';

  const resposta = await fetch(`${base}/api/dados`, { headers: { Cookie: adulterado } });
  conferirIgual(resposta.status, 401, 'status');
});

await teste('com sessao, /api/dados devolve os dados do grupo', async () => {
  const { status, dados } = await chamar('/api/dados', { perfil: admin });

  conferirIgual(status, 200, 'status');
  conferirIgual(dados.grupo.nome, 'Casa de Teste', 'nome do grupo');
  conferirIgual(dados.perfis.length, 2, 'quantidade de perfis');
  conferir(dados.categorias.length >= 16, 'as categorias padrao deveriam existir');
});

await teste('um grupo nao enxerga os dados do outro', async () => {
  const { dados } = await chamar('/api/dados', { perfil: adminVizinho });

  conferirIgual(dados.grupo.nome, 'Casa Vizinha', 'nome do grupo');
  conferirIgual(dados.perfis.length, 1, 'quantidade de perfis');
});

// ===============================================================
// Lancamentos
// ===============================================================

console.log('\nLancamentos');

let categoriaId;
let categoriaDeReceitaId;
let formaId;
let lancamentoId;

/**
 * Categoria e forma sao obrigatorias em todo lancamento, entao
 * precisam existir antes do primeiro teste desta secao.
 */
await teste('prepara categoria e forma para os lancamentos', async () => {
  const { dados: tudo } = await chamar('/api/dados', { perfil: admin });

  categoriaId = tudo.categorias.find((c) => c.tipo === 'despesa').id;
  categoriaDeReceitaId = tudo.categorias.find((c) => c.tipo === 'receita').id;

  const { dados } = await chamar('/api/formas-pagamento', {
    metodo: 'POST',
    perfil: admin,
    corpo: { tipo: 'conta_corrente', nome: 'Conta do teste' },
  });

  formaId = dados.item.id;
  conferir(formaId, 'deveria ter criado a forma');
});

await teste('cria um lancamento', async () => {

  const { status, dados } = await chamar('/api/lancamentos', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      tipo: 'despesa',
      valor: 4590,
      data: '2026-08-20',
      descricao: 'Almoco',
      perfil_id: admin.id,
      categoria_id: categoriaId,
      forma_pagamento_id: formaId,
    },
  });

  conferirIgual(status, 201, 'status');
  conferirIgual(dados.item.valor, 4590, 'valor');
  conferir(dados.item.id, 'deveria ter recebido um id do servidor');
  conferirIgual(dados.item.arquivado, false, 'arquivado');

  lancamentoId = dados.item.id;
});

await teste('recusa valor em reais (decimal) no lugar de centavos', async () => {
  const { status, dados } = await chamar('/api/lancamentos', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      tipo: 'despesa',
      valor: 45.9,
      data: '2026-08-20',
      descricao: 'Almoco',
      perfil_id: admin.id,
      categoria_id: categoriaId,
      forma_pagamento_id: formaId,
    },
  });

  conferirIgual(status, 400, 'status');
  conferirIgual(dados.erro.codigo, 'tipo_invalido', 'codigo do erro');
});

await teste('recusa data que nao existe', async () => {
  const { status } = await chamar('/api/lancamentos', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      tipo: 'despesa',
      valor: 1000,
      data: '2026-02-30',
      descricao: 'Teste',
      perfil_id: admin.id,
    },
  });

  conferirIgual(status, 400, 'status');
});

await teste('recusa categoria de outro grupo', async () => {
  const { dados: doVizinho } = await chamar('/api/dados', { perfil: adminVizinho });

  const { status, dados } = await chamar('/api/lancamentos', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      tipo: 'despesa',
      valor: 1000,
      data: '2026-08-20',
      descricao: 'Teste',
      perfil_id: admin.id,
      categoria_id: doVizinho.categorias[0].id,
    },
  });

  conferirIgual(status, 400, 'status');
  conferirIgual(dados.erro.codigo, 'referencia_invalida', 'codigo do erro');
});

await teste('membro nao registra lancamento no perfil de outra pessoa', async () => {
  const { status, dados } = await chamar('/api/lancamentos', {
    metodo: 'POST',
    perfil: membro,
    corpo: {
      tipo: 'despesa',
      valor: 1000,
      data: '2026-08-20',
      descricao: 'Nao deveria passar',
      perfil_id: admin.id,
      categoria_id: categoriaId,
      forma_pagamento_id: formaId,
    },
  });

  conferirIgual(status, 403, 'status');
  conferirIgual(dados.erro.codigo, 'sem_permissao', 'codigo do erro');
});

await teste('membro registra no proprio perfil', async () => {
  const { status } = await chamar('/api/lancamentos', {
    metodo: 'POST',
    perfil: membro,
    corpo: {
      tipo: 'despesa',
      valor: 2500,
      data: '2026-08-21',
      descricao: 'Cafe',
      perfil_id: membro.id,
      categoria_id: categoriaId,
      forma_pagamento_id: formaId,
    },
  });

  conferirIgual(status, 201, 'status');
});

await teste('edita um lancamento', async () => {
  const { status, dados } = await chamar(`/api/lancamentos/${lancamentoId}`, {
    metodo: 'PATCH',
    perfil: admin,
    corpo: {
      tipo: 'despesa',
      valor: 5000,
      data: '2026-08-20',
      descricao: 'Almoco (corrigido)',
      perfil_id: admin.id,
      categoria_id: categoriaId,
      forma_pagamento_id: formaId,
    },
  });

  conferirIgual(status, 200, 'status');
  conferirIgual(dados.item.valor, 5000, 'valor');
  conferirIgual(dados.item.descricao, 'Almoco (corrigido)', 'descricao');
  conferirIgual(dados.item.id, lancamentoId, 'o id nao pode mudar');
});

await teste('apagar arquiva em vez de remover', async () => {
  const { status, dados } = await chamar(`/api/lancamentos/${lancamentoId}`, {
    metodo: 'DELETE',
    perfil: admin,
  });

  conferirIgual(status, 200, 'status');
  conferirIgual(dados.item.arquivado, true, 'arquivado');

  const { dados: tudo } = await chamar('/api/dados', { perfil: admin });
  const aindaExiste = tudo.lancamentos.some((l) => l.id === lancamentoId);
  conferir(aindaExiste, 'o lancamento deveria continuar no arquivo, so que arquivado');
});

await teste('divisao entre pessoas e aceita e devolvida', async () => {
  const { status, dados } = await chamar('/api/lancamentos', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      tipo: 'despesa',
      valor: 20000,
      data: '2026-08-22',
      descricao: 'Jantar rachado',
      perfil_id: admin.id,
      categoria_id: categoriaId,
      forma_pagamento_id: formaId,
      divisao: [
        { perfil_id: admin.id, valor: 10000 },
        { perfil_id: membro.id, valor: 10000 },
      ],
    },
  });

  conferirIgual(status, 201, 'status');
  conferirIgual(dados.item.divisao.length, 2, 'partes');
  conferirIgual(dados.item.divisao[0].valor, 10000, 'primeira parte');
});

await teste('divisao que nao soma o valor e recusada', async () => {
  // A regra que nao pode passar: dinheiro sumindo ou aparecendo
  // do nada na hora de somar os limites.
  const { status, dados } = await chamar('/api/lancamentos', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      tipo: 'despesa',
      valor: 20000,
      data: '2026-08-22',
      descricao: 'Divisao torta',
      perfil_id: admin.id,
      categoria_id: categoriaId,
      forma_pagamento_id: formaId,
      divisao: [
        { perfil_id: admin.id, valor: 10000 },
        { perfil_id: membro.id, valor: 5000 },
      ],
    },
  });

  conferirIgual(status, 400, 'status');
  conferirIgual(dados.erro.codigo, 'divisao_nao_bate', 'codigo do erro');
});

await teste('a mesma pessoa duas vezes na divisao e recusada', async () => {
  const { status, dados } = await chamar('/api/lancamentos', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      tipo: 'despesa',
      valor: 20000,
      data: '2026-08-22',
      descricao: 'Divisao repetida',
      perfil_id: admin.id,
      categoria_id: categoriaId,
      forma_pagamento_id: formaId,
      divisao: [
        { perfil_id: admin.id, valor: 10000 },
        { perfil_id: admin.id, valor: 10000 },
      ],
    },
  });

  conferirIgual(status, 400, 'status');
  conferirIgual(dados.erro.codigo, 'divisao_repetida', 'codigo do erro');
});

await teste('divisao com uma pessoa so vira null', async () => {
  const { dados } = await chamar('/api/lancamentos', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      tipo: 'despesa',
      valor: 20000,
      data: '2026-08-22',
      descricao: 'Divisao de um',
      perfil_id: admin.id,
      categoria_id: categoriaId,
      forma_pagamento_id: formaId,
      divisao: [{ perfil_id: admin.id, valor: 20000 }],
    },
  });

  conferirIgual(dados.item.divisao, null, 'divisao');
});

await teste('receita nao aceita divisao', async () => {
  // Receita entra inteira: nao existe limite de receber.
  const { dados } = await chamar('/api/lancamentos', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      tipo: 'receita',
      valor: 20000,
      data: '2026-08-22',
      descricao: 'Salario',
      perfil_id: admin.id,
      categoria_id: categoriaDeReceitaId,
      forma_pagamento_id: formaId,
      divisao: [
        { perfil_id: admin.id, valor: 10000 },
        { perfil_id: membro.id, valor: 10000 },
      ],
    },
  });

  conferirIgual(dados.item.divisao, null, 'divisao');
});

await teste('lancamento guarda quem digitou', async () => {
  const { dados } = await chamar('/api/lancamentos', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      tipo: 'despesa',
      valor: 3000,
      data: '2026-08-23',
      descricao: 'Lancado em nome de outra pessoa',
      perfil_id: membro.id,
      categoria_id: categoriaId,
      forma_pagamento_id: formaId,
    },
  });

  conferirIgual(dados.item.perfil_id, membro.id, 'dono');
  conferirIgual(dados.item.criado_por_perfil_id, admin.id, 'quem digitou');
});

await teste('a despesa dividida chega a quem nao ve lancamentos alheios', async () => {
  // Ela pesa no limite dessa pessoa. Esconde-la deixaria a barra
  // consumida por um gasto invisivel.
  const { dados: criado } = await chamar('/api/lancamentos', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      tipo: 'despesa',
      valor: 20000,
      data: '2026-08-24',
      descricao: 'Jantar com o membro',
      perfil_id: admin.id,
      categoria_id: categoriaId,
      forma_pagamento_id: formaId,
      divisao: [
        { perfil_id: admin.id, valor: 10000 },
        { perfil_id: membro.id, valor: 10000 },
      ],
    },
  });

  const { dados: soDele } = await chamar('/api/dados', { perfil: membro });
  const chegou = soDele.lancamentos.some((l) => l.id === criado.item.id);

  conferir(chegou, 'a despesa dividida deveria aparecer para quem participa dela');
});

await teste('membro sem permissao nao divide despesa com ninguem', async () => {
  // A permissao passou a controlar o campo inteiro: escolher
  // outra pessoa e dividir sao a mesma coisa agora.
  const { status, dados } = await chamar('/api/lancamentos', {
    metodo: 'POST',
    perfil: membro,
    corpo: {
      tipo: 'despesa',
      valor: 20000,
      data: '2026-08-25',
      descricao: 'Divisao sem permissao',
      perfil_id: membro.id,
      categoria_id: categoriaId,
      forma_pagamento_id: formaId,
      divisao: [
        { perfil_id: membro.id, valor: 10000 },
        { perfil_id: admin.id, valor: 10000 },
      ],
    },
  });

  conferirIgual(status, 403, 'status');
  conferirIgual(dados.erro.codigo, 'sem_permissao', 'codigo do erro');
});

await teste('lancamento sem categoria e recusado', async () => {
  const { status } = await chamar('/api/lancamentos', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      tipo: 'despesa',
      valor: 1000,
      data: '2026-08-25',
      descricao: 'Sem categoria',
      perfil_id: admin.id,
      forma_pagamento_id: formaId,
    },
  });

  conferirIgual(status, 400, 'status');
});

await teste('lancamento sem forma e recusado', async () => {
  const { status } = await chamar('/api/lancamentos', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      tipo: 'despesa',
      valor: 1000,
      data: '2026-08-25',
      descricao: 'Sem forma',
      perfil_id: admin.id,
      categoria_id: categoriaId,
    },
  });

  conferirIgual(status, 400, 'status');
});

await teste('grava um parcelamento em lote', async () => {
  // Datas escritas por extenso de proposito: montar a data com
  // aritmetica de mes aqui dentro ja produziu "2026-010-10" uma
  // vez, e o teste passou a testar o proprio bug.
  const datas = ['2026-08-10', '2026-09-10', '2026-10-10'];

  const parcelas = datas.map((data, indice) => ({
    tipo: 'despesa',
    valor: indice === 0 ? 3334 : 3333,
    data,
    descricao: 'Geladeira',
    perfil_id: admin.id,
    categoria_id: categoriaId,
    forma_pagamento_id: formaId,
    parcelas: { total: 3, numero: indice + 1, id_grupo_parcelamento: 'compra-geladeira' },
  }));

  const { status, dados } = await chamar('/api/lancamentos/lote', {
    metodo: 'POST',
    perfil: admin,
    corpo: { lancamentos: parcelas },
  });

  conferirIgual(status, 201, 'status');
  conferirIgual(dados.itens.length, 3, 'quantidade de parcelas');
  conferirIgual(
    dados.itens.reduce((soma, i) => soma + i.valor, 0),
    10000,
    'a soma das parcelas',
  );
});

await teste('lote invalido nao grava nada (tudo ou nada)', async () => {
  const { dados: antes } = await chamar('/api/dados', { perfil: admin });

  const { status } = await chamar('/api/lancamentos/lote', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      lancamentos: [
        { tipo: 'despesa', valor: 1000, data: '2026-09-10', descricao: 'Boa', perfil_id: admin.id },
        { tipo: 'despesa', valor: -5, data: '2026-10-10', descricao: 'Ruim', perfil_id: admin.id },
      ],
    },
  });

  conferirIgual(status, 400, 'status');

  const { dados: depois } = await chamar('/api/dados', { perfil: admin });
  conferirIgual(depois.lancamentos.length, antes.lancamentos.length, 'nada deveria ter entrado');
});

// ===============================================================
// Cartoes
// ===============================================================

console.log('\nFormas de pagamento');

await teste('cria um cartao de credito', async () => {
  const { status, dados } = await chamar('/api/formas-pagamento', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      tipo: 'cartao_credito',
      nome: 'Nubank',
      banco: 'Nu',
      bandeira: 'mastercard',
      ultimos_digitos: '1234',
      dia_fechamento: 5,
      dia_vencimento: 15,
      limite_total: 500000,
    },
  });

  conferirIgual(status, 201, 'status');
  conferirIgual(dados.item.dia_fechamento, 5, 'dia de fechamento');
});

await teste('recusa dia de fechamento fora da faixa', async () => {
  const { status } = await chamar('/api/formas-pagamento', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      tipo: 'cartao_credito',
      nome: 'Invalido',
      dia_fechamento: 45,
      dia_vencimento: 15,
    },
  });

  conferirIgual(status, 400, 'status');
});

await teste('membro nao cria forma de pagamento', async () => {
  const { status, dados } = await chamar('/api/formas-pagamento', {
    metodo: 'POST',
    perfil: membro,
    corpo: { tipo: 'dinheiro', nome: 'Carteira' },
  });

  conferirIgual(status, 403, 'status');
  conferirIgual(dados.erro.codigo, 'sem_permissao', 'codigo do erro');
});

// ===============================================================
// Metas
// ===============================================================

console.log('\nMetas');

let metaId;

await teste('cria uma meta', async () => {
  const { status, dados } = await chamar('/api/metas', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      nome: 'Reserva de emergencia',
      tipo: 'reserva_emergencia',
      valor_alvo: 2400000,
      perfis_participantes: 'todos',
    },
  });

  conferirIgual(status, 201, 'status');
  conferirIgual(dados.item.valor_acumulado, 0, 'valor acumulado inicial');

  metaId = dados.item.id;
});

await teste('registrar aporte soma ao acumulado', async () => {
  const { status, dados } = await chamar(`/api/metas/${metaId}/aportes`, {
    metodo: 'POST',
    perfil: admin,
    corpo: { data: '2026-08-25', valor: 50000, perfil_id: admin.id },
  });

  conferirIgual(status, 201, 'status');
  conferirIgual(dados.item.valor_acumulado, 50000, 'valor acumulado');
  conferirIgual(dados.item.historico_aportes.length, 1, 'historico de aportes');
});

await teste('aportes se acumulam sem apagar os anteriores', async () => {
  const { dados } = await chamar(`/api/metas/${metaId}/aportes`, {
    metodo: 'POST',
    perfil: admin,
    corpo: { data: '2026-09-25', valor: 30000, perfil_id: admin.id },
  });

  conferirIgual(dados.item.valor_acumulado, 80000, 'valor acumulado');
  conferirIgual(dados.item.historico_aportes.length, 2, 'historico de aportes');
});

await teste('meta se marca concluida ao bater o alvo', async () => {
  const { dados } = await chamar(`/api/metas/${metaId}/aportes`, {
    metodo: 'POST',
    perfil: admin,
    corpo: { data: '2026-10-25', valor: 2400000, perfil_id: admin.id },
  });

  conferirIgual(dados.item.concluida, true, 'concluida');
});

// ===============================================================
// Emprestimos
// ===============================================================

console.log('\nEmprestimos');

let emprestimoId;

await teste('cria um emprestimo', async () => {
  const { status, dados } = await chamar('/api/emprestimos', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      direcao: 'emprestei',
      contraparte: { tipo: 'externo', nome: 'Joao' },
      valor_original: 100000,
      data: '2026-06-01',
    },
  });

  conferirIgual(status, 201, 'status');
  conferirIgual(dados.item.status, 'pendente', 'situacao inicial');

  emprestimoId = dados.item.id;
});

await teste('pagamento parcial muda a situacao', async () => {
  const { dados } = await chamar(`/api/emprestimos/${emprestimoId}/pagamentos`, {
    metodo: 'POST',
    perfil: admin,
    corpo: { data: '2026-07-01', valor: 40000 },
  });

  conferirIgual(dados.item.status, 'parcial', 'situacao');
});

await teste('pagamento final quita', async () => {
  const { dados } = await chamar(`/api/emprestimos/${emprestimoId}/pagamentos`, {
    metodo: 'POST',
    perfil: admin,
    corpo: { data: '2026-08-01', valor: 60000 },
  });

  conferirIgual(dados.item.status, 'quitado', 'situacao');
  conferirIgual(dados.item.pagamentos.length, 2, 'quantidade de pagamentos');
});

// ===============================================================
// Patrimonio
// ===============================================================

console.log('\nPatrimonio');

let bemId;

await teste('cria um bem', async () => {
  const { status, dados } = await chamar('/api/patrimonio', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      nome: 'Onix 2022',
      tipo: 'veiculo',
      valor_atual: 8000000,
      data_aquisicao: '2025-08-25',
      valor_aquisicao: 8000000,
      taxa_variacao_anual: -10,
    },
  });

  conferirIgual(status, 201, 'status');
  bemId = dados.item.id;
});

await teste('avaliacao nova vira o valor de referencia', async () => {
  const { status, dados } = await chamar(`/api/patrimonio/${bemId}/avaliacoes`, {
    metodo: 'POST',
    perfil: admin,
    corpo: { data: '2026-08-25', valor: 7500000 },
  });

  conferirIgual(status, 201, 'status');
  conferirIgual(dados.item.valor_atual, 7500000, 'valor atual');
  conferirIgual(dados.item.historico_valores.length, 1, 'historico');
});

await teste('recusa taxa de variacao absurda', async () => {
  const { status } = await chamar('/api/patrimonio', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      nome: 'Bitcoin magico',
      tipo: 'criptomoedas',
      valor_atual: 100,
      taxa_variacao_anual: 9999,
    },
  });

  conferirIgual(status, 400, 'status');
});

// ===============================================================
// Configuracao versionada
// ===============================================================

console.log('\nConfiguracao versionada');

await teste('cria a primeira versao', async () => {
  const { status, dados } = await chamar('/api/configuracoes', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      vigente_a_partir_de: '2026-08-01',
      renda_mensal_estimada: 1000000,
      percentual_gasto_livre: 40,
      regra_orcamento: '50-30-20',
      modo_divisao: 'percentual_fixo',
      alocacao_por_perfil: [{ perfil_id: admin.id, percentual: 100 }],
      alocacao_metas: [],
    },
  });

  conferirIgual(status, 201, 'status');
  conferir(dados.item.id, 'deveria ter id');
});

await teste('versao nova nao apaga a anterior', async () => {
  await chamar('/api/configuracoes', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      vigente_a_partir_de: '2026-09-10',
      renda_mensal_estimada: 1000000,
      percentual_gasto_livre: 40,
      regra_orcamento: '50-30-20',
      modo_divisao: 'percentual_fixo',
      alocacao_por_perfil: [
        { perfil_id: admin.id, percentual: 50 },
        { perfil_id: membro.id, percentual: 50 },
      ],
      alocacao_metas: [],
    },
  });

  const { dados } = await chamar('/api/dados', { perfil: admin });
  const versoes = dados.grupo.configuracoes_versionadas;

  conferirIgual(versoes.length, 2, 'quantidade de versoes');

  const agosto = versoes.find((v) => v.vigente_a_partir_de === '2026-08-01');
  conferirIgual(agosto.alocacao_por_perfil.length, 1, 'agosto deveria continuar com um perfil so');
  conferirIgual(agosto.alocacao_por_perfil[0].percentual, 100, 'agosto deveria continuar com 100%');
});

await teste('bloqueia gasto livre + metas acima de 100% da renda', async () => {
  const { status, dados } = await chamar('/api/configuracoes', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      vigente_a_partir_de: '2026-10-01',
      renda_mensal_estimada: 1000000,
      percentual_gasto_livre: 80,
      regra_orcamento: '50-30-20',
      modo_divisao: 'percentual_fixo',
      alocacao_por_perfil: [],
      alocacao_metas: [{ meta_id: metaId, percentual_da_renda: 40 }],
    },
  });

  conferirIgual(status, 400, 'status');
  conferirIgual(dados.erro.codigo, 'renda_estourada', 'codigo do erro');
});

await teste('bloqueia soma dos perfis acima de 100%', async () => {
  const { status, dados } = await chamar('/api/configuracoes', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      vigente_a_partir_de: '2026-10-01',
      renda_mensal_estimada: 1000000,
      percentual_gasto_livre: 40,
      regra_orcamento: '50-30-20',
      modo_divisao: 'percentual_fixo',
      alocacao_por_perfil: [
        { perfil_id: admin.id, percentual: 60 },
        { perfil_id: membro.id, percentual: 60 },
      ],
      alocacao_metas: [],
    },
  });

  conferirIgual(status, 400, 'status');
  conferirIgual(dados.erro.codigo, 'perfis_estourados', 'codigo do erro');
});

await teste('membro nao muda a configuracao', async () => {
  const { status } = await chamar('/api/configuracoes', {
    metodo: 'POST',
    perfil: membro,
    corpo: {
      vigente_a_partir_de: '2026-11-01',
      renda_mensal_estimada: 1,
      percentual_gasto_livre: 1,
      regra_orcamento: '50-30-20',
      modo_divisao: 'percentual_fixo',
      alocacao_por_perfil: [],
      alocacao_metas: [],
    },
  });

  conferirIgual(status, 403, 'status');
});

// ===============================================================
// Backup
// ===============================================================

console.log('\nBackup');

await teste('recusa arquivo que nao e backup do Cashapp', async () => {
  const { status, dados } = await chamar('/api/backup/importar', {
    metodo: 'POST',
    perfil: admin,
    corpo: { qualquer: 'coisa' },
  });

  conferirIgual(status, 400, 'status');
  conferirIgual(dados.erro.codigo, 'backup_invalido', 'codigo do erro');
});

await teste('recusa backup de versao incompativel', async () => {
  const { status, dados } = await chamar('/api/backup/importar', {
    metodo: 'POST',
    perfil: admin,
    corpo: { aplicativo: 'cashapp', versao: 99 },
  });

  conferirIgual(status, 400, 'status');
  conferirIgual(dados.erro.codigo, 'versao_incompativel', 'codigo do erro');
});

await teste('membro nao importa backup', async () => {
  const { status } = await chamar('/api/backup/importar', {
    metodo: 'POST',
    perfil: membro,
    corpo: { aplicativo: 'cashapp', versao: 1 },
  });

  conferirIgual(status, 403, 'status');
});

await teste('importar substitui os dados e recria perfil que sumiu', async () => {
  const perfilFantasma = '11111111-2222-3333-4444-555555555555';

  // Importado no grupo VIZINHO de proposito. A importacao apaga
  // tudo, e o grupo principal ainda e usado pelos testes
  // seguintes — alem de assim provarmos que um grupo nao
  // atropela o outro.
  const { status, dados } = await chamar('/api/backup/importar', {
    metodo: 'POST',
    perfil: adminVizinho,
    corpo: {
      aplicativo: 'cashapp',
      versao: 1,
      grupo: { nome: 'Casa Restaurada', moeda: 'BRL', configuracoes_versionadas: [] },
      perfis: [{ id: perfilFantasma, nome: 'Alguem Antigo', papel: 'membro', ativo: true }],
      categorias: [{ id: 'cat-x', nome: 'Importada', icone: 'X', cor: '#2a78d6' }],
      formas_pagamento: [],
      lancamentos: [
        { id: 'l-x', tipo: 'despesa', valor: 1234, data: '2026-01-05', descricao: 'Antigo', perfil_id: perfilFantasma },
      ],
      metas: [],
      patrimonio: [],
      emprestimos: [],
    },
  });

  conferirIgual(status, 200, 'status');
  conferirIgual(dados.perfisRecriados, 1, 'perfis recriados');
  conferirIgual(dados.totais.lancamentos, 1, 'lancamentos importados');

  const { dados: depois } = await chamar('/api/dados', { perfil: adminVizinho });

  conferirIgual(depois.grupo.nome, 'Casa Restaurada', 'nome do grupo');
  conferirIgual(depois.lancamentos.length, 1, 'os dados antigos deveriam ter sido substituidos');
  conferirIgual(depois.categorias.length, 1, 'categorias substituidas');
  conferir(
    depois.perfis.some((p) => p.id === perfilFantasma),
    'o perfil do backup deveria ter sido recriado',
  );
});

await teste('a importacao de um grupo nao encosta no outro', async () => {
  const { dados } = await chamar('/api/dados', { perfil: admin });

  conferirIgual(dados.grupo.nome, 'Casa de Teste', 'nome do grupo principal');
  conferir(dados.categorias.length >= 20, 'as categorias do grupo principal deveriam continuar la');
  conferir(dados.lancamentos.length > 1, 'os lancamentos do grupo principal deveriam continuar la');
});

// ===============================================================
// Permissoes
// ===============================================================

console.log('\nPermissoes');

/** Liga ou desliga permissoes do membro. */
async function definirPermissoes(mudancas) {
  const { dados } = await chamar('/api/dados', { perfil: admin });
  const atual = dados.perfis.find((p) => p.id === membro.id).permissoes;

  return chamar(`/api/perfis/${membro.id}/permissoes`, {
    metodo: 'PATCH',
    perfil: admin,
    corpo: { permissoes: { ...atual, ...mudancas } },
  });
}

await teste('membro nasce sem permissao de gerenciar metas', async () => {
  const { status } = await chamar('/api/metas', {
    metodo: 'POST',
    perfil: membro,
    corpo: { nome: 'Nao deveria', valor_alvo: 1000, perfis_participantes: 'todos' },
  });

  conferirIgual(status, 403, 'status');
});

await teste('conceder a permissao libera a acao', async () => {
  const concessao = await definirPermissoes({ gerenciar_metas: true });
  conferirIgual(concessao.status, 200, 'status ao conceder');

  const { status } = await chamar('/api/metas', {
    metodo: 'POST',
    perfil: membro,
    corpo: { nome: 'Meta do membro', valor_alvo: 100000, perfis_participantes: 'todos' },
  });

  conferirIgual(status, 201, 'status ao criar a meta');
});

await teste('revogar a permissao bloqueia de novo', async () => {
  await definirPermissoes({ gerenciar_metas: false });

  const { status } = await chamar('/api/metas', {
    metodo: 'POST',
    perfil: membro,
    corpo: { nome: 'Nao deveria', valor_alvo: 1000, perfis_participantes: 'todos' },
  });

  conferirIgual(status, 403, 'status');
});

await teste('sem permissao de ver, o dado NAO sai do servidor', async () => {
  const comPermissao = await chamar('/api/dados', { perfil: membro });
  conferir(comPermissao.dados.patrimonio.length > 0, 'deveria enxergar o patrimonio agora');

  await definirPermissoes({ ver_patrimonio: false });

  const semPermissao = await chamar('/api/dados', { perfil: membro });
  conferirIgual(semPermissao.dados.patrimonio.length, 0, 'patrimonio deveria vir vazio');

  // E o admin continua enxergando tudo.
  const doAdmin = await chamar('/api/dados', { perfil: admin });
  conferir(doAdmin.dados.patrimonio.length > 0, 'o admin deveria continuar vendo');

  await definirPermissoes({ ver_patrimonio: true });
});

await teste('sem ver lancamentos alheios, so vem os proprios', async () => {
  await definirPermissoes({ ver_lancamentos_alheios: false });

  const { dados } = await chamar('/api/dados', { perfil: membro });

  // "Proprio" inclui a despesa dividida com ele: ela pesa no seu
  // limite. O que nao pode vir e aquela em que ele nao entra.
  const alheios = dados.lancamentos.filter(
    (l) =>
      l.perfil_id !== membro.id &&
      !(l.divisao ?? []).some((parte) => parte.perfil_id === membro.id),
  );

  conferirIgual(alheios.length, 0, 'nao deveria vir lancamento de outra pessoa');
  conferir(dados.lancamentos.length > 0, 'os proprios deveriam continuar vindo');

  await definirPermissoes({ ver_lancamentos_alheios: true });
});

await teste('exportar backup depende de permissao', async () => {
  const semPermissao = await chamar('/api/backup', { perfil: membro });
  conferirIgual(semPermissao.status, 403, 'status sem permissao');

  await definirPermissoes({ exportar_backup: true });

  const comPermissao = await chamar('/api/backup', { perfil: membro });
  conferirIgual(comPermissao.status, 200, 'status com permissao');
  conferirIgual(comPermissao.dados.aplicativo, 'cashapp', 'formato do arquivo');
});

await teste('membro nao concede permissoes, nem para si mesmo', async () => {
  const { status } = await chamar(`/api/perfis/${membro.id}/permissoes`, {
    metodo: 'PATCH',
    perfil: membro,
    corpo: { permissoes: { configurar_orcamento: true } },
  });

  conferirIgual(status, 403, 'status');
});

await teste('nao da para marcar permissao no administrador', async () => {
  const { status, dados } = await chamar(`/api/perfis/${admin.id}/permissoes`, {
    metodo: 'PATCH',
    perfil: admin,
    corpo: { permissoes: { lancar_proprio: false } },
  });

  conferirIgual(status, 400, 'status');
  conferirIgual(dados.erro.codigo, 'admin_nao_tem_permissoes', 'codigo do erro');
});

await teste('chave desconhecida vinda do navegador e ignorada', async () => {
  const { status, dados } = await chamar(`/api/perfis/${membro.id}/permissoes`, {
    metodo: 'PATCH',
    perfil: admin,
    corpo: { permissoes: { virar_admin: true, lancar_proprio: true } },
  });

  conferirIgual(status, 200, 'status');
  conferir(!('virar_admin' in dados.item.permissoes), 'a chave inventada nao deveria entrar');
});

// ===============================================================
// Categorias por tipo e formas por uso
// ===============================================================

console.log('\nCategorias por tipo e formas por uso');

await teste('o grupo nasce com categorias de despesa e de receita', async () => {
  const { dados } = await chamar('/api/dados', { perfil: admin });

  const despesas = dados.categorias.filter((c) => c.tipo === 'despesa');
  const receitas = dados.categorias.filter((c) => c.tipo === 'receita');

  conferir(despesas.length >= 10, 'deveria haver categorias de despesa');
  conferir(receitas.length >= 10, 'deveria haver categorias de receita');
  conferir(
    receitas.every((c) => c.natureza === null),
    'categoria de receita nao tem natureza',
  );
});

await teste('as categorias de receita nao se duplicam a cada leitura', async () => {
  // A normalizacao acrescenta as de receita em grupos antigos.
  // Sem uma marca de "ja semeei", ela acrescentaria catorze novas
  // toda vez que alguem abrisse o app.
  const primeira = await chamar('/api/dados', { perfil: admin });
  const segunda = await chamar('/api/dados', { perfil: admin });
  const terceira = await chamar('/api/dados', { perfil: admin });

  const contar = (r) => r.dados.categorias.filter((c) => c.tipo === 'receita').length;

  conferirIgual(contar(segunda), contar(primeira), 'segunda leitura');
  conferirIgual(contar(terceira), contar(primeira), 'terceira leitura');

  // E nao ha nomes repetidos.
  const nomes = primeira.dados.categorias
    .filter((c) => c.tipo === 'receita')
    .map((c) => c.nome);
  conferirIgual(new Set(nomes).size, nomes.length, 'nomes unicos');
});

await teste('categoria de receita nao serve para despesa', async () => {
  const { dados } = await chamar('/api/dados', { perfil: admin });
  const deReceita = dados.categorias.find((c) => c.tipo === 'receita');

  const { status, dados: erro } = await chamar('/api/lancamentos', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      tipo: 'despesa',
      valor: 1000,
      data: '2026-08-20',
      descricao: 'Errado',
      perfil_id: admin.id,
      categoria_id: deReceita.id,
    },
  });

  conferirIgual(status, 400, 'status');
  conferirIgual(erro.erro.codigo, 'categoria_de_outro_tipo', 'codigo do erro');
});

await teste('nao se recebe salario por cartao de credito', async () => {
  const { dados } = await chamar('/api/dados', { perfil: admin });
  const cartao = dados.formas_pagamento.find((f) => f.tipo === 'cartao_credito');
  const categoriaDeReceita = dados.categorias.find((c) => c.tipo === 'receita');

  conferir(
    !cartao.usos.includes('recebimento'),
    'cartao de credito nao deveria servir para receber',
  );

  const { status, dados: erro } = await chamar('/api/lancamentos', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      tipo: 'receita',
      valor: 500000,
      data: '2026-08-01',
      descricao: 'Salario',
      perfil_id: admin.id,
      categoria_id: categoriaDeReceitaId,
      forma_pagamento_id: formaId,
      categoria_id: categoriaDeReceita.id,
      forma_pagamento_id: cartao.id,
    },
  });

  conferirIgual(status, 400, 'status');
  conferirIgual(erro.erro.codigo, 'forma_sem_uso', 'codigo do erro');
});

await teste('conta corrente serve para pagar e receber', async () => {
  const criacao = await chamar('/api/formas-pagamento', {
    metodo: 'POST',
    perfil: admin,
    corpo: { tipo: 'conta_corrente', nome: 'Conta do Itau', banco: 'Itau' },
  });

  conferirIgual(criacao.status, 201, 'status');
  conferirIgual(criacao.dados.item.usos.length, 2, 'deveria nascer marcada para os dois usos');

  const { dados } = await chamar('/api/dados', { perfil: admin });
  const categoriaDeReceita = dados.categorias.find((c) => c.tipo === 'receita');

  const lancamento = await chamar('/api/lancamentos', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      tipo: 'receita',
      valor: 500000,
      data: '2026-08-01',
      descricao: 'Salario',
      perfil_id: admin.id,
      categoria_id: categoriaDeReceitaId,
      forma_pagamento_id: formaId,
      categoria_id: categoriaDeReceita.id,
      forma_pagamento_id: criacao.dados.item.id,
    },
  });

  conferirIgual(lancamento.status, 201, 'status do lancamento de receita');
});

await teste('marcacao de uso invalida cai no padrao do tipo', async () => {
  // Debito so serve para pagar. Pedir "recebimento" nao pode
  // criar uma forma que nao serve para nada.
  const { status, dados } = await chamar('/api/formas-pagamento', {
    metodo: 'POST',
    perfil: admin,
    corpo: { tipo: 'cartao_debito', nome: 'Debito do Itau', usos: ['recebimento'] },
  });

  conferirIgual(status, 201, 'status');
  conferirIgual(dados.item.usos.join(','), 'pagamento', 'usos');
});

// ===============================================================
// Perfis
// ===============================================================

console.log('\nPerfis');

let conviteDaTerceira;
let terceiraId;

await teste('admin cria perfil e recebe um convite', async () => {
  const { status, dados } = await chamar('/api/perfis', {
    metodo: 'POST',
    perfil: admin,
    corpo: { nome: 'Terceira pessoa', avatar_cor: '#2a78d6' },
  });

  conferirIgual(status, 201, 'status');
  conferirIgual(dados.item.nome, 'Terceira pessoa', 'nome');
  // Perfil novo nunca nasce administrador.
  conferirIgual(dados.item.papel, 'membro', 'papel');
  conferir(dados.convite?.codigo?.length >= 12, 'deveria ter vindo um codigo de convite');

  conviteDaTerceira = dados.convite.codigo;
  terceiraId = dados.item.id;
});

await teste('o codigo do convite nao fica gravado em texto', async () => {
  // O que fica no arquivo e o hash. Conferimos indiretamente: o
  // resumo do perfil so diz que ha convite pendente, sem o codigo.
  const { dados } = await chamar('/api/dados', { perfil: admin });
  const terceira = dados.perfis.find((p) => p.id === terceiraId);

  conferirIgual(terceira.convite_pendente, true, 'convite pendente');
  conferir(!JSON.stringify(terceira).includes(conviteDaTerceira), 'o codigo nao deveria aparecer');
});

await teste('convite valido abre o cadastro de passkey', async () => {
  const { status, dados } = await chamar('/api/auth/convite', {
    metodo: 'POST',
    corpo: { codigo: conviteDaTerceira },
  });

  conferirIgual(status, 200, 'status');
  conferirIgual(dados.perfil.nome, 'Terceira pessoa', 'nome do perfil');
  conferir(dados.opcoes?.challenge, 'deveria ter vindo um desafio');
});

await teste('convite errado e recusado', async () => {
  const { status, dados } = await chamar('/api/auth/convite', {
    metodo: 'POST',
    corpo: { codigo: 'XXXX-XXXX-XXXX' },
  });

  conferirIgual(status, 400, 'status');
  conferirIgual(dados.erro.codigo, 'convite_invalido', 'codigo do erro');
});

await teste('membro nao gera convite', async () => {
  const { status } = await chamar(`/api/perfis/${terceiraId}/convite`, {
    metodo: 'POST',
    perfil: membro,
  });

  conferirIgual(status, 403, 'status');
});

await teste('nao da para se promover a admin pelo formulario de perfil', async () => {
  // O campo "papel" nao existe mais no corpo aceito. Mandar
  // assim mesmo nao pode ter efeito nenhum.
  await chamar(`/api/perfis/${membro.id}`, {
    metodo: 'PATCH',
    perfil: admin,
    corpo: { nome: 'Membro', avatar_cor: '#2a78d6', papel: 'admin' },
  });

  const { dados } = await chamar('/api/dados', { perfil: admin });
  const alvo = dados.perfis.find((p) => p.id === membro.id);

  conferirIgual(alvo.papel, 'membro', 'papel');
});

await teste('transferir a administracao exige confirmacao por passkey', async () => {
  // Sem o desafio de reautenticacao guardado, a rota recusa.
  const { status, dados } = await chamar(`/api/perfis/${membro.id}/transferir-admin`, {
    metodo: 'POST',
    perfil: admin,
    corpo: { resposta: { id: 'qualquer' } },
  });

  conferirIgual(status, 400, 'status');
  conferirIgual(dados.erro.codigo, 'desafio_invalido', 'codigo do erro');
});

await teste('membro nao transfere a administracao', async () => {
  const { status } = await chamar(`/api/perfis/${admin.id}/transferir-admin`, {
    metodo: 'POST',
    perfil: membro,
    corpo: { resposta: {} },
  });

  conferirIgual(status, 403, 'status');
});

await teste('nao da para desativar o administrador', async () => {
  const { status, dados } = await chamar(`/api/perfis/${admin.id}`, {
    metodo: 'DELETE',
    perfil: admin,
  });

  conferirIgual(status, 400, 'status');
  conferirIgual(dados.erro.codigo, 'nao_pode_se_desativar', 'codigo do erro');
});

await teste('desativar perfil nao apaga', async () => {
  const { status, dados } = await chamar(`/api/perfis/${terceiraId}`, {
    metodo: 'DELETE',
    perfil: admin,
  });

  conferirIgual(status, 200, 'status');
  conferirIgual(dados.item.ativo, false, 'ativo');

  const { dados: depois } = await chamar('/api/dados', { perfil: admin });
  conferir(
    depois.perfis.some((p) => p.id === terceiraId),
    'o perfil deveria continuar existindo, so que inativo',
  );
});

await teste('perfil desativado perde o acesso na hora', async () => {
  // Desativar incrementa versao_sessao, e o cookie assinado com a
  // versao antiga deixa de valer.
  const antes = await chamar('/api/dados', { perfil: membro });
  conferirIgual(antes.status, 200, 'status antes de desativar');

  await chamar(`/api/perfis/${membro.id}`, { metodo: 'DELETE', perfil: admin });

  const depois = await chamar('/api/dados', { perfil: membro });
  conferirIgual(depois.status, 401, 'status depois de desativar');
});

// ===============================================================
// Encerramento
// ===============================================================

console.log('');
console.log('='.repeat(50));
console.log(`  ${passou} passaram, ${falhou} falharam`);
console.log('='.repeat(50));

if (falhas.length > 0) {
  console.log('\nDetalhes das falhas:\n');
  for (const { nome, erro } of falhas) {
    console.log(`  ${nome}`);
    console.log(`    ${erro.stack?.split('\n').slice(0, 3).join('\n    ')}\n`);
  }
}

await rm(pastaDeDados, { recursive: true, force: true });
process.exit(falhou > 0 ? 1 : 0);

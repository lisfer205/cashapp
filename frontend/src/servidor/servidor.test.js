/**
 * ===============================================================
 * Teste de integracao do servidor local
 *
 * Os mesmos testes que rodavam contra a API do servidor de casa
 * (api/testes/integracao.mjs, removido na Fase D), agora contra o
 * servidor que roda no navegador -- com o GitHub simulado no lugar
 * do disco.
 *
 * Cada perfil tem o seu "aparelho": um motor proprio, com a sua
 * propria copia dos dados. Para cada pedido, o aparelho primeiro
 * busca novidades e, se gravou, envia na hora. Assim um aparelho
 * enxerga o que o outro fez, como enxergava num servidor unico --
 * e o caminho inteiro (motor, armazem, criptografia) e exercitado.
 *
 * O que mudou em relacao aos testes antigos:
 *
 *   - "cookie adulterado" saiu: nao existe mais cookie;
 *   - o grupo vizinho e outro REPOSITORIO, como sera na vida real;
 *   - o convite nao e mais um codigo: e um link com as credenciais,
 *     montado na tela. Aqui so se confere a marca de "pendente";
 *   - transferir a administracao nao pede mais passkey (nao ha
 *     servidor para conferir a assinatura).
 * ===============================================================
 */

import { afterAll, it } from 'vitest';

import { definirServidor, pedir } from '../lib/api.js';
import { ErroDaApi } from '../lib/erro.js';
import { criarArmazem } from '../nuvem/armazem.js';
import { gerarChave, importarChave } from '../nuvem/cifra.js';
import { criarGitHubFalso } from '../nuvem/github-falso.js';
import { criarPerfil, geradorSimples, modeloInicial } from './modelo.js';
import { criarMotor } from './motor.js';

function teste(nome, executar) {
  it(nome, executar);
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
// Dois grupos, cada um no seu repositorio
// ---------------------------------------------------------------

async function criarRepositorio({ nomeGrupo, nomeAdmin, membros = [] }) {
  const github = criarGitHubFalso();
  const chave = await importarChave(gerarChave());
  const gerar = geradorSimples();

  const { modelo, admin } = modeloInicial({ nomeGrupo, moeda: 'BRL', nomePerfil: nomeAdmin }, gerar);
  const outros = membros.map((nome) => criarPerfil(modelo, { nome, papel: 'membro' }, gerar));

  await criarArmazem({ github, chave }).preparar(modelo);

  const repositorio = { github, chave };
  for (const perfil of [admin, ...outros]) perfil.repositorio = repositorio;
  return [admin, ...outros];
}

const [admin, membro] = await criarRepositorio({
  nomeGrupo: 'Casa de Teste',
  nomeAdmin: 'Admin',
  membros: ['Membro'],
});

const [adminVizinho] = await criarRepositorio({ nomeGrupo: 'Casa Vizinha', nomeAdmin: 'Vizinho' });

// ---------------------------------------------------------------
// Um aparelho por perfil
// ---------------------------------------------------------------

const aparelhos = new Map();

async function aparelhoDe(perfil) {
  if (!aparelhos.has(perfil.id)) {
    const { github, chave } = perfil.repositorio;
    const motor = criarMotor({
      armazem: criarArmazem({ github, chave }),
      perfilId: perfil.id,
      // O envio e chamado a mao, logo depois de cada pedido.
      agendar: () => null,
      cancelar: () => {},
    });
    await motor.iniciar();
    aparelhos.set(perfil.id, motor);
  }
  return aparelhos.get(perfil.id);
}

/**
 * Faz um pedido como um perfil, e devolve {status, dados} como a
 * API antiga devolvia -- inclusive o erro em dados.erro.
 */
async function chamar(caminho, { metodo = 'GET', corpo, perfil } = {}) {
  try {
    if (!perfil) {
      // Aparelho sem ninguem: e o pedir() das telas sem servidor.
      definirServidor(null);
      return { status: 200, dados: await pedir(caminho, { metodo, corpo }) };
    }

    const motor = await aparelhoDe(perfil);
    await motor.atualizar();

    const resposta = await motor.atender(caminho, { metodo, corpo });

    if (metodo !== 'GET') {
      await motor.enviar();
      const { erro, recusados, pendentes } = motor.estado();
      if (erro) throw new Error(`O envio ao GitHub falhou: ${erro.mensagem}`);
      if (recusados.length > 0) throw new Error(`Recusado no envio: ${recusados[0].mensagem}`);
      if (pendentes > 0) throw new Error('Sobrou pedido na fila depois do envio.');
    }

    return resposta;
  } catch (erro) {
    if (erro instanceof ErroDaApi) {
      return { status: erro.status, dados: { erro: { mensagem: erro.message, codigo: erro.codigo } } };
    }
    throw erro;
  }
}

afterAll(() => {
  for (const motor of aparelhos.values()) motor.parar();
});

// ===============================================================
// Autenticacao e isolamento
// ===============================================================

// ---- Autenticacao e isolamento entre grupos ----

teste('sem sessao, /api/dados devolve 401', async () => {
  const { status } = await chamar('/api/dados');
  conferirIgual(status, 401, 'status');
});


teste('com sessao, /api/dados devolve os dados do grupo', async () => {
  const { status, dados } = await chamar('/api/dados', { perfil: admin });

  conferirIgual(status, 200, 'status');
  conferirIgual(dados.grupo.nome, 'Casa de Teste', 'nome do grupo');
  conferirIgual(dados.perfis.length, 2, 'quantidade de perfis');
  conferir(dados.categorias.length >= 16, 'as categorias padrao deveriam existir');
});

teste('um grupo nao enxerga os dados do outro', async () => {
  const { dados } = await chamar('/api/dados', { perfil: adminVizinho });

  conferirIgual(dados.grupo.nome, 'Casa Vizinha', 'nome do grupo');
  conferirIgual(dados.perfis.length, 1, 'quantidade de perfis');
});

// ===============================================================
// Lancamentos
// ===============================================================

// ---- Lancamentos ----

let categoriaId;
let categoriaDeReceitaId;
let formaId;
let lancamentoId;

/**
 * Categoria e forma sao obrigatorias em todo lancamento, entao
 * precisam existir antes do primeiro teste desta secao.
 */
teste('prepara categoria e forma para os lancamentos', async () => {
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

teste('cria um lancamento', async () => {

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

teste('recusa valor em reais (decimal) no lugar de centavos', async () => {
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

teste('recusa data que nao existe', async () => {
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

teste('recusa categoria de outro grupo', async () => {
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

teste('membro nao registra lancamento no perfil de outra pessoa', async () => {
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

teste('membro registra no proprio perfil', async () => {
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

teste('edita um lancamento', async () => {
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

teste('apagar arquiva em vez de remover', async () => {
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

teste('divisao entre pessoas e aceita e devolvida', async () => {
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

teste('divisao que nao soma o valor e recusada', async () => {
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

teste('a mesma pessoa duas vezes na divisao e recusada', async () => {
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

teste('divisao com uma pessoa so vira null', async () => {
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

teste('receita nao aceita divisao', async () => {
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

teste('lancamento guarda quem digitou', async () => {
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

teste('a despesa dividida chega a quem nao ve lancamentos alheios', async () => {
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

teste('membro sem permissao nao divide despesa com ninguem', async () => {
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

teste('lancamento sem categoria e recusado', async () => {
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

teste('lancamento sem forma e recusado', async () => {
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

teste('grava um parcelamento em lote', async () => {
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

teste('lote invalido nao grava nada (tudo ou nada)', async () => {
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

// ---- Formas de pagamento ----

teste('cria um cartao de credito', async () => {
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

teste('recusa dia de fechamento fora da faixa', async () => {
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

teste('membro nao cria forma de pagamento', async () => {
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

// ---- Metas ----

let metaId;

teste('cria uma meta', async () => {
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

teste('registrar aporte soma ao acumulado', async () => {
  const { status, dados } = await chamar(`/api/metas/${metaId}/aportes`, {
    metodo: 'POST',
    perfil: admin,
    corpo: { data: '2026-08-25', valor: 50000, perfil_id: admin.id },
  });

  conferirIgual(status, 201, 'status');
  conferirIgual(dados.item.valor_acumulado, 50000, 'valor acumulado');
  conferirIgual(dados.item.historico_aportes.length, 1, 'historico de aportes');
});

teste('aportes se acumulam sem apagar os anteriores', async () => {
  const { dados } = await chamar(`/api/metas/${metaId}/aportes`, {
    metodo: 'POST',
    perfil: admin,
    corpo: { data: '2026-09-25', valor: 30000, perfil_id: admin.id },
  });

  conferirIgual(dados.item.valor_acumulado, 80000, 'valor acumulado');
  conferirIgual(dados.item.historico_aportes.length, 2, 'historico de aportes');
});

teste('meta se marca concluida ao bater o alvo', async () => {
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

// ---- Emprestimos ----

let emprestimoId;

teste('cria um emprestimo', async () => {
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

teste('pagamento parcial muda a situacao', async () => {
  const { dados } = await chamar(`/api/emprestimos/${emprestimoId}/pagamentos`, {
    metodo: 'POST',
    perfil: admin,
    corpo: { data: '2026-07-01', valor: 40000 },
  });

  conferirIgual(dados.item.status, 'parcial', 'situacao');
});

teste('pagamento final quita', async () => {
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

// ---- Patrimonio ----

let bemId;

teste('cria um bem', async () => {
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

teste('avaliacao nova vira o valor de referencia', async () => {
  const { status, dados } = await chamar(`/api/patrimonio/${bemId}/avaliacoes`, {
    metodo: 'POST',
    perfil: admin,
    corpo: { data: '2026-08-25', valor: 7500000 },
  });

  conferirIgual(status, 201, 'status');
  conferirIgual(dados.item.valor_atual, 7500000, 'valor atual');
  conferirIgual(dados.item.historico_valores.length, 1, 'historico');
});

teste('recusa taxa de variacao absurda', async () => {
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

// ---- Configuracao versionada ----

teste('cria a primeira versao', async () => {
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

teste('versao nova nao apaga a anterior', async () => {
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

teste('bloqueia gasto livre + metas acima de 100% da renda', async () => {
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

teste('bloqueia soma dos perfis acima de 100%', async () => {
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

teste('membro nao muda a configuracao', async () => {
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

// ---- Backup ----

teste('recusa arquivo que nao e backup do Cashapp', async () => {
  const { status, dados } = await chamar('/api/backup/importar', {
    metodo: 'POST',
    perfil: admin,
    corpo: { qualquer: 'coisa' },
  });

  conferirIgual(status, 400, 'status');
  conferirIgual(dados.erro.codigo, 'backup_invalido', 'codigo do erro');
});

teste('recusa backup de versao incompativel', async () => {
  const { status, dados } = await chamar('/api/backup/importar', {
    metodo: 'POST',
    perfil: admin,
    corpo: { aplicativo: 'cashapp', versao: 99 },
  });

  conferirIgual(status, 400, 'status');
  conferirIgual(dados.erro.codigo, 'versao_incompativel', 'codigo do erro');
});

teste('membro nao importa backup', async () => {
  const { status } = await chamar('/api/backup/importar', {
    metodo: 'POST',
    perfil: membro,
    corpo: { aplicativo: 'cashapp', versao: 1 },
  });

  conferirIgual(status, 403, 'status');
});

teste('importar substitui os dados e recria perfil que sumiu', async () => {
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

teste('a importacao de um grupo nao encosta no outro', async () => {
  const { dados } = await chamar('/api/dados', { perfil: admin });

  conferirIgual(dados.grupo.nome, 'Casa de Teste', 'nome do grupo principal');
  conferir(dados.categorias.length >= 20, 'as categorias do grupo principal deveriam continuar la');
  conferir(dados.lancamentos.length > 1, 'os lancamentos do grupo principal deveriam continuar la');
});

// ===============================================================
// Permissoes
// ===============================================================

// ---- Permissoes ----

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

teste('membro nasce sem permissao de gerenciar metas', async () => {
  const { status } = await chamar('/api/metas', {
    metodo: 'POST',
    perfil: membro,
    corpo: { nome: 'Nao deveria', valor_alvo: 1000, perfis_participantes: 'todos' },
  });

  conferirIgual(status, 403, 'status');
});

teste('conceder a permissao libera a acao', async () => {
  const concessao = await definirPermissoes({ gerenciar_metas: true });
  conferirIgual(concessao.status, 200, 'status ao conceder');

  const { status } = await chamar('/api/metas', {
    metodo: 'POST',
    perfil: membro,
    corpo: { nome: 'Meta do membro', valor_alvo: 100000, perfis_participantes: 'todos' },
  });

  conferirIgual(status, 201, 'status ao criar a meta');
});

teste('revogar a permissao bloqueia de novo', async () => {
  await definirPermissoes({ gerenciar_metas: false });

  const { status } = await chamar('/api/metas', {
    metodo: 'POST',
    perfil: membro,
    corpo: { nome: 'Nao deveria', valor_alvo: 1000, perfis_participantes: 'todos' },
  });

  conferirIgual(status, 403, 'status');
});

teste('sem permissao de ver, o dado NAO sai do servidor', async () => {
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

teste('sem ver lancamentos alheios, so vem os proprios', async () => {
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

teste('exportar backup depende de permissao', async () => {
  const semPermissao = await chamar('/api/backup', { perfil: membro });
  conferirIgual(semPermissao.status, 403, 'status sem permissao');

  await definirPermissoes({ exportar_backup: true });

  const comPermissao = await chamar('/api/backup', { perfil: membro });
  conferirIgual(comPermissao.status, 200, 'status com permissao');
  conferirIgual(comPermissao.dados.aplicativo, 'cashapp', 'formato do arquivo');
});

teste('membro nao concede permissoes, nem para si mesmo', async () => {
  const { status } = await chamar(`/api/perfis/${membro.id}/permissoes`, {
    metodo: 'PATCH',
    perfil: membro,
    corpo: { permissoes: { configurar_orcamento: true } },
  });

  conferirIgual(status, 403, 'status');
});

teste('nao da para marcar permissao no administrador', async () => {
  const { status, dados } = await chamar(`/api/perfis/${admin.id}/permissoes`, {
    metodo: 'PATCH',
    perfil: admin,
    corpo: { permissoes: { lancar_proprio: false } },
  });

  conferirIgual(status, 400, 'status');
  conferirIgual(dados.erro.codigo, 'admin_nao_tem_permissoes', 'codigo do erro');
});

teste('chave desconhecida vinda do navegador e ignorada', async () => {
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

// ---- Categorias por tipo e formas por uso ----

teste('o grupo nasce com categorias de despesa e de receita', async () => {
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

teste('as categorias de receita nao se duplicam a cada leitura', async () => {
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

teste('categoria de receita nao serve para despesa', async () => {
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

teste('nao se recebe salario por cartao de credito', async () => {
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

teste('conta corrente serve para pagar e receber', async () => {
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

teste('marcacao de uso invalida cai no padrao do tipo', async () => {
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

// ---- Perfis ----

let terceiraId;

teste('admin cria perfil, que nasce com convite pendente', async () => {
  const { status, dados } = await chamar('/api/perfis', {
    metodo: 'POST',
    perfil: admin,
    corpo: { nome: 'Terceira pessoa', avatar_cor: '#2a78d6' },
  });

  conferirIgual(status, 201, 'status');
  conferirIgual(dados.item.nome, 'Terceira pessoa', 'nome');
  // Perfil novo nunca nasce administrador.
  conferirIgual(dados.item.papel, 'membro', 'papel');
  conferirIgual(dados.item.convite_pendente, true, 'convite pendente');

  terceiraId = dados.item.id;
});

teste('o convite pendente some quando a pessoa entra', async () => {
  const terceira = { id: terceiraId, repositorio: admin.repositorio };
  const { status } = await chamar('/api/eu/entrou', { metodo: 'POST', perfil: terceira });
  conferirIgual(status, 200, 'status');

  const { dados } = await chamar('/api/dados', { perfil: admin });
  const depois = dados.perfis.find((p) => p.id === terceiraId);
  conferirIgual(depois.convite_pendente, false, 'convite pendente');
});

teste('perfil nasce sem aparencia escolhida', async () => {
  const { dados } = await chamar('/api/dados', { perfil: membro });
  conferirIgual(dados.perfil.aparencia, null, 'aparencia');
});

teste('membro escolhe a propria aparencia, sem permissao nenhuma', async () => {
  const { status, dados } = await chamar('/api/eu/aparencia', {
    metodo: 'PATCH',
    perfil: membro,
    corpo: { modo: 'preto', destaque: 'roxo' },
  });
  conferirIgual(status, 200, 'status');
  conferirIgual(JSON.stringify(dados.item.aparencia), '{"modo":"preto","destaque":"roxo"}', 'resposta');

  // Volta em /api/dados (que e o que o outro aparelho le)...
  const { dados: meus } = await chamar('/api/dados', { perfil: membro });
  conferirIgual(JSON.stringify(meus.perfil.aparencia), '{"modo":"preto","destaque":"roxo"}', 'gravado');

  // ...e nao mexe na de mais ninguem.
  const { dados: doAdmin } = await chamar('/api/dados', { perfil: admin });
  conferirIgual(doAdmin.perfil.aparencia, null, 'admin intacto');
});

teste('aparencia recusa modo ou cor fora da lista', async () => {
  const modo = await chamar('/api/eu/aparencia', {
    metodo: 'PATCH',
    perfil: membro,
    corpo: { modo: 'neon', destaque: 'azul' },
  });
  conferirIgual(modo.status, 400, 'modo invalido');

  const cor = await chamar('/api/eu/aparencia', {
    metodo: 'PATCH',
    perfil: membro,
    corpo: { modo: 'claro', destaque: '#ff0000' },
  });
  conferirIgual(cor.status, 400, 'destaque invalido');
});

teste('membro poe e tira a propria foto', async () => {
  const foto = 'data:image/jpeg;base64,' + 'A'.repeat(400);
  const pos = await chamar('/api/eu/foto', { metodo: 'PATCH', perfil: membro, corpo: { foto } });
  conferirIgual(pos.status, 200, 'status');

  // A foto chega para o grupo (o admin ve na lista de perfis).
  const { dados } = await chamar('/api/dados', { perfil: admin });
  conferirIgual(dados.perfis.find((p) => p.id === membro.id).foto, foto, 'foto para o grupo');

  const tirou = await chamar('/api/eu/foto', { metodo: 'PATCH', perfil: membro, corpo: { foto: null } });
  conferirIgual(tirou.dados.item.foto, null, 'sem foto');
});

teste('foto recusa o que nao e JPEG em base64 pequeno', async () => {
  const casos = [
    'javascript:alert(1)',
    'data:image/svg+xml;base64,PHN2Zz4=',
    'data:image/jpeg;base64,nao e base64',
    'data:image/jpeg;base64,' + 'A'.repeat(70_000),
  ];
  for (const foto of casos) {
    const { status } = await chamar('/api/eu/foto', { metodo: 'PATCH', perfil: membro, corpo: { foto } });
    conferirIgual(status, 400, `recusa ${foto.slice(0, 30)}`);
  }
});

teste('lancamento escolhe o banco; cartao de credito nao mexe no banco', async () => {
  const banco = await chamar('/api/patrimonio', {
    metodo: 'POST',
    perfil: admin,
    corpo: { nome: 'Banco do teste', tipo: 'conta', valor_atual: 100000, data_aquisicao: '2026-08-01' },
  });
  const carro = await chamar('/api/patrimonio', {
    metodo: 'POST',
    perfil: admin,
    corpo: { nome: 'Carro', tipo: 'veiculo', valor_atual: 100000, data_aquisicao: '2026-08-01' },
  });
  const cartao = await chamar('/api/formas-pagamento', {
    metodo: 'POST',
    perfil: admin,
    corpo: { tipo: 'cartao_credito', nome: 'Cartao do banco', dia_fechamento: 5, dia_vencimento: 15 },
  });

  const lancar = (extra) =>
    chamar('/api/lancamentos', {
      metodo: 'POST',
      perfil: admin,
      corpo: {
        tipo: 'despesa',
        valor: 1000,
        data: '2026-08-20',
        descricao: 'Padaria',
        perfil_id: admin.id,
        categoria_id: categoriaId,
        forma_pagamento_id: formaId,
        ...extra,
      },
    });

  const comBanco = await lancar({ conta_id: banco.dados.item.id });
  conferirIgual(comBanco.status, 201, 'aceita o banco');
  conferirIgual(comBanco.dados.item.conta_id, banco.dados.item.id, 'guarda o banco');

  const semBanco = await lancar({});
  conferirIgual(semBanco.dados.item.conta_id, null, 'banco e opcional');

  // Carro nao e banco: dinheiro nao sai dele.
  const doCarro = await lancar({ conta_id: carro.dados.item.id });
  conferirIgual(doCarro.status, 400, 'recusa bem que nao e banco');

  const noCartao = await lancar({
    conta_id: banco.dados.item.id,
    forma_pagamento_id: cartao.dados.item.id,
  });
  conferirIgual(noCartao.status, 201, 'compra no cartao passa');
  conferirIgual(noCartao.dados.item.conta_id, null, 'mas sem banco: sai quando pagar a fatura');
});

teste('atualizar o saldo guarda a hora do registro', async () => {
  const { dados } = await chamar('/api/dados', { perfil: admin });
  const banco = dados.patrimonio.find((b) => b.nome === 'Banco do teste');

  const { status } = await chamar(`/api/patrimonio/${banco.id}/avaliacoes`, {
    metodo: 'POST',
    perfil: admin,
    corpo: { data: '2026-08-25', valor: 90000 },
  });
  conferirIgual(status, 201, 'status');

  const { dados: depois } = await chamar('/api/dados', { perfil: admin });
  const avaliacao = depois.patrimonio.find((b) => b.id === banco.id).historico_valores.at(-1);
  conferir(typeof avaliacao.registrado_em === 'string', 'deveria guardar a hora');
});

teste('ajuste da conferencia: sem forma de pagamento, mas com banco', async () => {
  const { dados } = await chamar('/api/dados', { perfil: admin });
  const banco = dados.patrimonio.find((b) => b.nome === 'Banco do teste');

  const ajuste = (extra) =>
    chamar('/api/lancamentos', {
      metodo: 'POST',
      perfil: admin,
      corpo: {
        tipo: 'receita',
        valor: 1234,
        data: '2026-09-01',
        descricao: 'Juros do CDI',
        perfil_id: admin.id,
        categoria_id: categoriaDeReceitaId,
        ajuste: true,
        ...extra,
      },
    });

  const certo = await ajuste({ conta_id: banco.id });
  conferirIgual(certo.status, 201, 'ajuste sem forma passa');
  conferirIgual(certo.dados.item.ajuste, true, 'fica marcado como ajuste');
  conferirIgual(certo.dados.item.forma_pagamento_id, null, 'sem forma');

  const semBanco = await ajuste({});
  conferirIgual(semBanco.status, 400, 'ajuste sem banco nao serve');

  // Lancamento comum continua exigindo a forma.
  const comum = await ajuste({ ajuste: false, conta_id: banco.id });
  conferirIgual(comum.status, 400, 'lancamento comum sem forma e recusado');
});

teste('pagar a fatura, e desfazer', async () => {
  const { dados } = await chamar('/api/dados', { perfil: admin });
  const banco = dados.patrimonio.find((b) => b.nome === 'Banco do teste');
  const cartao = dados.formas_pagamento.find((f) => f.nome === 'Cartao do banco');

  const pagou = await chamar(`/api/formas-pagamento/${cartao.id}/pagamentos`, {
    metodo: 'POST',
    perfil: admin,
    corpo: { competencia: '2026-09', data: '2026-09-15', valor: 1000, conta_id: banco.id },
  });
  conferirIgual(pagou.status, 201, 'status');
  conferir(typeof pagou.dados.item.registrado_em === 'string', 'guarda a hora');

  // Conta corrente nao tem fatura.
  const naConta = await chamar(`/api/formas-pagamento/${formaId}/pagamentos`, {
    metodo: 'POST',
    perfil: admin,
    corpo: { competencia: '2026-09', data: '2026-09-15', valor: 1000 },
  });
  conferirIgual(naConta.status, 400, 'so cartao de credito');

  const mesErrado = await chamar(`/api/formas-pagamento/${cartao.id}/pagamentos`, {
    metodo: 'POST',
    perfil: admin,
    corpo: { competencia: '2026-13', data: '2026-09-15', valor: 1000 },
  });
  conferirIgual(mesErrado.status, 400, 'mes invalido');

  const desfez = await chamar(
    `/api/formas-pagamento/${cartao.id}/pagamentos/${pagou.dados.item.id}`,
    { metodo: 'DELETE', perfil: admin },
  );
  conferirIgual(desfez.status, 200, 'desfaz');

  const { dados: depois } = await chamar('/api/dados', { perfil: admin });
  const semPagamento = depois.formas_pagamento.find((f) => f.id === cartao.id);
  conferirIgual(semPagamento.pagamentos_fatura.length, 0, 'o pagamento saiu');
});

teste('conferencia do mes fica registrada no grupo', async () => {
  const { dados } = await chamar('/api/dados', { perfil: admin });
  const banco = dados.patrimonio.find((b) => b.nome === 'Banco do teste');

  const { status } = await chamar('/api/conferencias', {
    metodo: 'POST',
    perfil: admin,
    corpo: {
      competencia: '2026-08',
      data: '2026-09-01',
      contas: [{ conta_id: banco.id, saldo_app: 88000, saldo_banco: 89234 }],
    },
  });
  conferirIgual(status, 201, 'status');

  const { dados: depois } = await chamar('/api/dados', { perfil: admin });
  const registrada = depois.grupo.conferencias.at(-1);
  conferirIgual(registrada.competencia, '2026-08', 'o mes');
  conferirIgual(registrada.perfil_id, admin.id, 'quem conferiu');

  const vazia = await chamar('/api/conferencias', {
    metodo: 'POST',
    perfil: admin,
    corpo: { competencia: '2026-08', data: '2026-09-01', contas: [] },
  });
  conferirIgual(vazia.status, 400, 'sem banco nao e conferencia');
});

teste('qualquer um gera convite para outro aparelho seu', async () => {
  const { status, dados } = await chamar(`/api/perfis/${membro.id}/convite`, {
    metodo: 'POST',
    perfil: membro,
  });

  conferirIgual(status, 201, 'status');
  conferirIgual(dados.item.convite_pendente, true, 'convite pendente');
});

teste('membro nao gera convite', async () => {
  const { status } = await chamar(`/api/perfis/${terceiraId}/convite`, {
    metodo: 'POST',
    perfil: membro,
  });

  conferirIgual(status, 403, 'status');
});

teste('nao da para se promover a admin pelo formulario de perfil', async () => {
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


teste('membro nao transfere a administracao', async () => {
  const { status } = await chamar(`/api/perfis/${admin.id}/transferir-admin`, {
    metodo: 'POST',
    perfil: membro,
    corpo: { resposta: {} },
  });

  conferirIgual(status, 403, 'status');
});

teste('nao da para desativar o administrador', async () => {
  const { status, dados } = await chamar(`/api/perfis/${admin.id}`, {
    metodo: 'DELETE',
    perfil: admin,
  });

  conferirIgual(status, 400, 'status');
  conferirIgual(dados.erro.codigo, 'nao_pode_se_desativar', 'codigo do erro');
});

teste('desativar perfil nao apaga', async () => {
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

teste('perfil desativado perde o acesso na hora', async () => {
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


// ===============================================================
// Transferencia da administracao (por ultimo: muda quem e admin)
// ===============================================================

teste('transferir a administracao passa o bastao, sem duplicar', async () => {
  const { dados: antes } = await chamar('/api/dados', { perfil: adminVizinho });
  const novoMembro = await chamar('/api/perfis', {
    metodo: 'POST',
    perfil: adminVizinho,
    corpo: { nome: 'Herdeira', avatar_cor: '#2a78d6' },
  });
  conferirIgual(novoMembro.status, 201, 'criar quem vai herdar');
  conferir(antes.perfil.papel === 'admin', 'o vizinho comeca como admin');

  const { status, dados } = await chamar(`/api/perfis/${novoMembro.dados.item.id}/transferir-admin`, {
    metodo: 'POST',
    perfil: adminVizinho,
  });

  conferirIgual(status, 200, 'status');
  conferirIgual(dados.item.papel, 'admin', 'a herdeira virou admin');

  const { dados: depois } = await chamar('/api/dados', { perfil: adminVizinho });
  conferirIgual(depois.perfil.papel, 'membro', 'quem transferiu virou membro');
  conferirIgual(depois.perfis.filter((p) => p.papel === 'admin').length, 1, 'um admin so');
});

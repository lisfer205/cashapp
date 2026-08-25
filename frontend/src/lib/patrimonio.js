/**
 * ===============================================================
 * Patrimonio
 *
 * Duas familias de bens, com problemas diferentes:
 *
 *   FINANCEIRO  poupanca, CDB, Tesouro, acoes, FIIs, cripto...
 *               O que importa e a rentabilidade: quanto voce pos
 *               (aportes) contra quanto vale hoje.
 *
 *   FISICO      imovel, carro, eletronicos, joias...
 *               O que importa e nao precisar atualizar na mao
 *               todo mes. Um carro perde valor sozinho, um imovel
 *               ganha. Com "taxa_variacao_anual" o app projeta a
 *               partir da ultima avaliacao conhecida.
 *
 * A projecao e uma ESTIMATIVA, e o app deixa isso claro na tela.
 * Assim que voce registra um valor novo, ele vira a nova base e a
 * projecao recomeça dali.
 * ===============================================================
 */

import { anosEntre } from './datas.js';
import { percentualEntre, somarPor } from './dinheiro.js';

export const TIPOS_DE_PATRIMONIO = {
  // ---- Financeiro ----
  poupanca: { rotulo: 'Poupança', familia: 'financeiro', icone: '🏦' },
  cdb: { rotulo: 'CDB', familia: 'financeiro', icone: '📄' },
  tesouro_direto: { rotulo: 'Tesouro Direto', familia: 'financeiro', icone: '🏛️' },
  acoes: { rotulo: 'Ações', familia: 'financeiro', icone: '📈' },
  fiis: { rotulo: 'Fundos imobiliários', familia: 'financeiro', icone: '🏢' },
  fundos: { rotulo: 'Fundos', familia: 'financeiro', icone: '📊' },
  criptomoedas: { rotulo: 'Criptomoedas', familia: 'financeiro', icone: '🪙' },
  previdencia: { rotulo: 'Previdência', familia: 'financeiro', icone: '👵' },

  // ---- Fisico ----
  imovel: { rotulo: 'Imóvel', familia: 'fisico', icone: '🏠' },
  veiculo: { rotulo: 'Veículo', familia: 'fisico', icone: '🚗' },
  eletronicos: { rotulo: 'Eletrônicos', familia: 'fisico', icone: '💻' },
  joias: { rotulo: 'Joias', familia: 'fisico', icone: '💍' },
  outros_bens: { rotulo: 'Outros bens', familia: 'fisico', icone: '📦' },
};

export function familiaDoTipo(tipo) {
  return TIPOS_DE_PATRIMONIO[tipo]?.familia ?? 'fisico';
}

// ---------------------------------------------------------------
// Valor numa data
// ---------------------------------------------------------------

/**
 * A ultima avaliacao conhecida ate uma data.
 *
 * Procura no historico de valores; se nao houver nenhum ate la,
 * cai para a aquisicao.
 */
export function ultimaAvaliacaoAte(item, data) {
  const candidatas = [
    ...(item.data_aquisicao
      ? [{ data: item.data_aquisicao, valor: item.valor_aquisicao ?? item.valor_atual ?? 0 }]
      : []),
    ...(item.historico_valores ?? []),
  ]
    .filter((registro) => registro.data <= data)
    .sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));

  return candidatas.at(-1) ?? null;
}

/**
 * Quanto o bem vale numa data.
 *
 * Ordem de preferencia:
 *   1. valor registrado a mao naquela data ou antes
 *   2. esse valor projetado pela taxa anual, se houver taxa
 *   3. valor_atual, quando nao ha historico nenhum
 *
 * @param {object} item
 * @param {string} data
 */
export function valorEm(item, data) {
  const base = ultimaAvaliacaoAte(item, data);

  if (!base) {
    // Nada registrado ate esta data: o bem ainda nem existia.
    return item.data_aquisicao && data < item.data_aquisicao ? 0 : (item.valor_atual ?? 0);
  }

  const taxa = item.taxa_variacao_anual;
  if (typeof taxa !== 'number' || taxa === 0) return base.valor;

  const anos = anosEntre(base.data, data);
  if (anos <= 0) return base.valor;

  // Juro composto: um carro que perde 15% ao ano perde 15% do que
  // sobrou, nao 15% do valor de fabrica.
  return Math.round(base.valor * (1 + taxa / 100) ** anos);
}

/** Diz se o valor exibido e estimado (projetado) ou registrado. */
export function valorEhEstimado(item, data) {
  const base = ultimaAvaliacaoAte(item, data);
  if (!base) return false;
  return typeof item.taxa_variacao_anual === 'number' && item.taxa_variacao_anual !== 0 && base.data < data;
}

// ---------------------------------------------------------------
// Rentabilidade
// ---------------------------------------------------------------

/**
 * Quanto rendeu um investimento.
 *
 * Compara o total efetivamente aportado com o valor de hoje. Nao
 * e taxa anualizada — e o ganho absoluto e percentual, que e o
 * que a pessoa quer ver.
 *
 * @param {object} item
 * @param {string} data
 */
export function rentabilidade(item, data) {
  const aportes = item.aportes ?? [];
  const totalAportado =
    aportes.length > 0
      ? somarPor(
          aportes.filter((a) => a.data <= data),
          (a) => a.valor,
        )
      : (item.valor_aquisicao ?? 0);

  const valorAtual = valorEm(item, data);
  const ganho = valorAtual - totalAportado;

  return {
    totalAportado,
    valorAtual,
    ganho,
    percentual: percentualEntre(ganho, totalAportado),
    temBase: totalAportado > 0,
  };
}

// ---------------------------------------------------------------
// Visao consolidada
// ---------------------------------------------------------------

/**
 * Patrimonio liquido: o que voce tem menos o que voce deve.
 *
 * Emprestimos entram aqui (regra 7 do briefing): o que emprestaram
 * a voce e divida, o que voce emprestou e ativo a receber. Nenhum
 * dos dois conta como despesa no limite do mes.
 *
 * @param {object[]} itens
 * @param {{aReceber: number, aPagar: number}} emprestimos
 * @param {string} data
 */
export function patrimonioLiquido(itens, emprestimos, data) {
  const ativos = itens
    .filter((item) => !item.arquivado)
    .reduce((soma, item) => soma + valorEm(item, data), 0);

  const aReceber = emprestimos?.aReceber ?? 0;
  const aPagar = emprestimos?.aPagar ?? 0;

  return {
    data,
    bens: ativos,
    aReceber,
    totalDeAtivos: ativos + aReceber,
    dividas: aPagar,
    liquido: ativos + aReceber - aPagar,
  };
}

/** Agrupa por tipo, para o gráfico de pizza. */
export function porTipo(itens, data) {
  const grupos = new Map();

  for (const item of itens) {
    if (item.arquivado) continue;

    const valor = valorEm(item, data);
    const atual = grupos.get(item.tipo) ?? {
      tipo: item.tipo,
      rotulo: TIPOS_DE_PATRIMONIO[item.tipo]?.rotulo ?? item.tipo,
      familia: familiaDoTipo(item.tipo),
      total: 0,
      quantidade: 0,
    };

    atual.total += valor;
    atual.quantidade += 1;
    grupos.set(item.tipo, atual);
  }

  const lista = [...grupos.values()].sort((a, b) => b.total - a.total);
  const total = lista.reduce((soma, g) => soma + g.total, 0);

  return lista.map((g) => ({ ...g, percentual: percentualEntre(g.total, total) }));
}

/** Agrupa por dono, incluindo o que e do casal. */
export function porPerfil(itens, data, perfis = []) {
  const nomes = new Map(perfis.map((p) => [p.id, p.nome]));
  const grupos = new Map();

  for (const item of itens) {
    if (item.arquivado) continue;

    const chave = item.perfil_id ?? 'compartilhado';
    const atual = grupos.get(chave) ?? {
      perfil_id: chave,
      nome: chave === 'compartilhado' ? 'Compartilhado' : (nomes.get(chave) ?? 'Perfil'),
      total: 0,
      quantidade: 0,
    };

    atual.total += valorEm(item, data);
    atual.quantidade += 1;
    grupos.set(chave, atual);
  }

  const lista = [...grupos.values()].sort((a, b) => b.total - a.total);
  const total = lista.reduce((soma, g) => soma + g.total, 0);

  return lista.map((g) => ({ ...g, percentual: percentualEntre(g.total, total) }));
}

/**
 * Serie temporal para o grafico de evolucao.
 *
 * @param {object[]} itens
 * @param {string[]} datas  em ordem cronologica
 */
export function evolucao(itens, datas, emprestimosPorData = {}) {
  return datas.map((data) => ({
    data,
    ...patrimonioLiquido(itens, emprestimosPorData[data], data),
  }));
}

/** Registra uma avaliacao nova sem apagar as anteriores. */
export function comNovoValor(item, { data, valor }) {
  return {
    ...item,
    valor_atual: valor,
    historico_valores: [...(item.historico_valores ?? []), { data, valor }].sort((a, b) =>
      a.data < b.data ? -1 : a.data > b.data ? 1 : 0,
    ),
  };
}

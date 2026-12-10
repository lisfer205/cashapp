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
import { percentualEntre, ratear, somarPor } from './dinheiro.js';

/**
 * Os tipos de bem.
 *
 * A tela de cadastro oferece só os SEIS tipos simples (os que têm
 * `exemplo`), como numa planilha: dinheiro no banco, investimento,
 * imóvel, veículo, objeto de valor, outro. Os tipos detalhados
 * (CDB, ações, joias...) eram da versão anterior; continuam
 * válidos para o que já foi cadastrado, e na tela entram no grupo
 * simples indicado em `grupo`.
 */
export const TIPOS_DE_PATRIMONIO = {
  // ---- Os seis da tela, nesta ordem ----
  conta: {
    rotulo: 'Dinheiro no banco',
    familia: 'financeiro',
    icone: 'banco',
    grupo: 'conta',
    exemplo: 'Ex.: Nubank, Itaú, poupança da Caixa',
    rotuloValor: 'Quanto tem lá hoje',
  },
  investimento: {
    rotulo: 'Investimento',
    familia: 'financeiro',
    icone: 'grafico',
    grupo: 'investimento',
    exemplo: 'Ex.: Tesouro Selic, CDB do Inter',
    rotuloValor: 'Quanto tem lá hoje',
  },
  imovel: {
    rotulo: 'Imóvel',
    familia: 'fisico',
    icone: 'casa',
    grupo: 'imovel',
    exemplo: 'Ex.: Apartamento',
    rotuloValor: 'Quanto vale',
  },
  veiculo: {
    rotulo: 'Veículo',
    familia: 'fisico',
    icone: 'carro',
    grupo: 'veiculo',
    exemplo: 'Ex.: Onix 2022',
    rotuloValor: 'Quanto vale',
  },
  objeto_valor: {
    rotulo: 'Objeto de valor',
    familia: 'fisico',
    icone: 'joia',
    grupo: 'objeto_valor',
    exemplo: 'Ex.: Notebook, aliança, bicicleta',
    rotuloValor: 'Quanto vale',
  },
  outros_bens: {
    rotulo: 'Outro',
    familia: 'fisico',
    icone: 'pacote',
    grupo: 'outros_bens',
    exemplo: 'Ex.: Dinheiro guardado em casa',
    rotuloValor: 'Quanto vale',
  },

  // ---- Da versão anterior (só para o que já existe) ----
  poupanca: { rotulo: 'Poupança', familia: 'financeiro', icone: 'cofrinho', grupo: 'conta' },
  cdb: { rotulo: 'CDB', familia: 'financeiro', icone: 'documento', grupo: 'investimento' },
  tesouro_direto: { rotulo: 'Tesouro Direto', familia: 'financeiro', icone: 'banco', grupo: 'investimento' },
  acoes: { rotulo: 'Ações', familia: 'financeiro', icone: 'grafico', grupo: 'investimento' },
  fiis: { rotulo: 'Fundos imobiliários', familia: 'financeiro', icone: 'predio', grupo: 'investimento' },
  fundos: { rotulo: 'Fundos', familia: 'financeiro', icone: 'pizza_grafico', grupo: 'investimento' },
  criptomoedas: { rotulo: 'Criptomoedas', familia: 'financeiro', icone: 'bitcoin', grupo: 'investimento' },
  previdencia: { rotulo: 'Previdência', familia: 'financeiro', icone: 'guarda_chuva', grupo: 'investimento' },
  eletronicos: { rotulo: 'Eletrônicos', familia: 'fisico', icone: 'notebook', grupo: 'objeto_valor' },
  joias: { rotulo: 'Joias', familia: 'fisico', icone: 'joia', grupo: 'objeto_valor' },
};

/** Os seis tipos que a tela oferece, na ordem. */
export const TIPOS_SIMPLES = Object.keys(TIPOS_DE_PATRIMONIO).filter(
  (tipo) => TIPOS_DE_PATRIMONIO[tipo].exemplo,
);

/** Em qual dos seis grupos da tela um bem aparece. */
export function grupoDoTipo(tipo) {
  return TIPOS_DE_PATRIMONIO[tipo]?.grupo ?? 'outros_bens';
}

/**
 * Os bens agrupados como a tela mostra: um bloco por tipo simples,
 * na ordem da tela, cada um com o total. Grupo vazio não aparece.
 */
export function bensPorGrupo(bens, data) {
  return TIPOS_SIMPLES.map((grupo) => {
    const itens = bens
      .filter((bem) => grupoDoTipo(bem.tipo) === grupo)
      .map((bem) => ({ bem, valor: valorEm(bem, data) }))
      .sort((a, b) => b.valor - a.valor);

    return {
      grupo,
      rotulo: TIPOS_DE_PATRIMONIO[grupo].rotulo,
      icone: TIPOS_DE_PATRIMONIO[grupo].icone,
      itens,
      total: itens.reduce((soma, item) => soma + item.valor, 0),
    };
  }).filter((grupo) => grupo.itens.length > 0);
}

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
      ? [
          {
            data: item.data_aquisicao,
            valor: item.valor_aquisicao ?? item.valor_atual ?? 0,
            // O cadastro também é uma "foto" do saldo, tirada na
            // hora em que o bem foi criado.
            registrado_em: item.criado_em,
          },
        ]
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
    if (item.data_aquisicao && data < item.data_aquisicao) return 0;
    return (item.valor_atual ?? 0) + somaDosMovimentos(item, null, data);
  }

  return valorProjetado(item, base, data) + somaDosMovimentos(item, base, data);
}

function valorProjetado(item, base, data) {
  const taxa = item.taxa_variacao_anual;
  if (typeof taxa !== 'number' || taxa === 0) return base.valor;

  const anos = anosEntre(base.data, data);
  if (anos <= 0) return base.valor;

  // Juro composto: um carro que perde 15% ao ano perde 15% do que
  // sobrou, nao 15% do valor de fabrica.
  return Math.round(base.valor * (1 + taxa / 100) ** anos);
}

// ---------------------------------------------------------------
// Saldo das contas: o que os lancamentos movem
// ---------------------------------------------------------------

/**
 * O saldo de um banco e "o ultimo valor que a pessoa digitou, mais
 * o que entrou e menos o que saiu DEPOIS dele".
 *
 * O "depois" e o ponto delicado. Quem confere o app do banco e
 * digita o saldo ja tem ali dentro tudo o que foi gasto antes; se
 * o app somasse de novo, contaria duas vezes. Entao:
 *
 *   - movimento em dia posterior ao saldo digitado: conta;
 *   - movimento no MESMO dia: conta so se foi lancado depois de o
 *     saldo ser digitado (compara a hora de registro de cada um);
 *   - saldo antigo, sem hora de registro: o movimento do mesmo dia
 *     conta (todo lancamento com banco e posterior a ele).
 *
 * @param {object} item   bem, com `movimentos` (ver comMovimentos)
 * @param {object|null} base  a avaliacao que vale de ponto de partida
 * @param {string} data
 */
function somaDosMovimentos(item, base, data) {
  let soma = 0;

  for (const movimento of item.movimentos ?? []) {
    if (movimento.data > data) continue;

    if (base) {
      if (movimento.data < base.data) continue;
      if (
        movimento.data === base.data &&
        base.registrado_em &&
        (movimento.registrado_em ?? '') <= base.registrado_em
      ) {
        continue;
      }
    }

    soma += movimento.valor;
  }

  return soma;
}

/**
 * Separa, por banco, o que entrou e saiu dele.
 *
 *   - receita com banco: entra (+)
 *   - despesa com banco: sai (-) — inclui os ajustes da conferencia
 *   - pagamento de fatura de cartao: sai (-). As compras no cartao
 *     nao tiram do banco; e o pagamento da fatura que tira.
 *
 * Lancamento arquivado nao conta.
 *
 * @param {object[]} lancamentos
 * @param {object[]} [formas]  formas de pagamento (para as faturas pagas)
 * @returns {Map<string, {data: string, valor: number, registrado_em: string|undefined}[]>}
 */
export function movimentosPorConta(lancamentos, formas = []) {
  const porConta = new Map();
  const anotar = (contaId, movimento) => {
    const lista = porConta.get(contaId) ?? [];
    lista.push(movimento);
    porConta.set(contaId, lista);
  };

  for (const lancamento of lancamentos ?? []) {
    if (!lancamento.conta_id || lancamento.arquivado) continue;

    const sinal = lancamento.tipo === 'receita' ? 1 : -1;
    anotar(lancamento.conta_id, {
      data: lancamento.data,
      valor: sinal * lancamento.valor,
      registrado_em: lancamento.criado_em,
    });
  }

  for (const forma of formas ?? []) {
    for (const pagamento of forma.pagamentos_fatura ?? []) {
      if (!pagamento.conta_id) continue;
      anotar(pagamento.conta_id, {
        data: pagamento.data,
        valor: -pagamento.valor,
        registrado_em: pagamento.registrado_em,
      });
    }
  }

  return porConta;
}

/**
 * Os bens com os movimentos de cada um pendurados, prontos para
 * valorEm. Quem mostra valor de bem deve passar por aqui.
 */
export function comMovimentos(bens, lancamentos, formas = []) {
  const porConta = movimentosPorConta(lancamentos, formas);
  if (porConta.size === 0) return bens;

  return bens.map((bem) =>
    porConta.has(bem.id) ? { ...bem, movimentos: porConta.get(bem.id) } : bem,
  );
}

/** Os bens que podem receber lancamento: os de "dinheiro no banco". */
export function contasDoPatrimonio(bens) {
  return (bens ?? []).filter((bem) => !bem.arquivado && grupoDoTipo(bem.tipo) === 'conta');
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

/**
 * Os responsaveis de um bem, ja resolvidos.
 *
 * Lista vazia quer dizer "de todo mundo" -- e o que sobra de um
 * bem antigo marcado como compartilhado, quando o arquivo de
 * dados nao sabia quem eram os perfis do grupo.
 */
export function responsaveisDoBem(item, perfis = []) {
  const ids = Array.isArray(item.responsaveis) ? item.responsaveis : [];
  const escolhidos = ids.length > 0 ? ids : perfis.map((p) => p.id);

  return escolhidos.map((id) => ({
    id,
    nome: perfis.find((p) => p.id === id)?.nome ?? 'Perfil removido',
  }));
}

/**
 * Um bem por linha, do mais caro para o mais barato.
 *
 * Antes isto agrupava por dono. O problema e que "Compartilhado"
 * aparecia no ranking ao lado das pessoas, como se fosse uma --
 * e, no patrimonio, o que interessa e o bem e quanto ele vale,
 * nao a fatia de cada um.
 */
export function porBem(itens, data, perfis = []) {
  const lista = itens
    .filter((item) => !item.arquivado)
    .map((item) => ({
      id: item.id,
      nome: item.nome,
      tipo: item.tipo,
      total: valorEm(item, data),
      donos: responsaveisDoBem(item, perfis),
    }))
    .sort((a, b) => b.total - a.total);

  const total = lista.reduce((soma, item) => soma + item.total, 0);

  return lista.map((item) => ({ ...item, percentual: percentualEntre(item.total, total) }));
}

/**
 * Quanto do patrimonio cabe a cada pessoa.
 *
 * Divide igualmente entre os responsaveis: um carro de R$ 60.000
 * com dois donos conta R$ 30.000 para cada. Fica disponivel para
 * quem precisar do numero, mas a tela mostra o bem, nao a fatia.
 */
export function porPerfil(itens, data, perfis = []) {
  const grupos = new Map();

  for (const item of itens) {
    if (item.arquivado) continue;

    const donos = responsaveisDoBem(item, perfis);
    if (donos.length === 0) continue;

    const partes = ratear(valorEm(item, data), donos.length);

    donos.forEach((dono, indice) => {
      const atual = grupos.get(dono.id) ?? {
        perfil_id: dono.id,
        nome: dono.nome,
        total: 0,
        quantidade: 0,
      };

      atual.total += partes[indice];
      atual.quantidade += 1;
      grupos.set(dono.id, atual);
    });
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

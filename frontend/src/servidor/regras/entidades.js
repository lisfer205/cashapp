/**
 * ===============================================================
 * Validacao das entidades
 *
 * Uma funcao por tipo de registro. Cada uma recebe o que o
 * navegador mandou e devolve um objeto limpo, com apenas os
 * campos previstos — nada de espalhar no banco o que veio no
 * corpo da requisicao.
 *
 * Sim, o frontend ja valida tudo isto. E daqui a pouco vai
 * existir um APK, e depois talvez um script de importacao. O
 * backend e o unico ponto por onde tudo passa obrigatoriamente.
 * ===============================================================
 */

import { DESTAQUES, MODOS } from '../../lib/aparencia.js';
import { PREFIXO_DA_FOTO, TAMANHO_MAXIMO_DA_FOTO } from '../../lib/foto.js';
import { grupoDoTipo } from '../../lib/patrimonio.js';
import { CHAVES_DE_TIPO, usosPadrao, usosPossiveis } from './formas.js';
import { ErroHttp } from './erros.js';
import {
  booleano,
  codigoMoeda,
  corHex,
  corpoObjeto,
  dataIso,
  inteiro,
  lista,
  numero,
  opcao,
  referencia,
  texto,
} from './validacao.js';

/** Teto de seguranca: R$ 1 bilhao, em centavos. */
const VALOR_MAXIMO = 100_000_000_000;

export const TIPOS_DE_PAGAMENTO = CHAVES_DE_TIPO;

export const BANDEIRAS = ['visa', 'mastercard', 'elo', 'amex', 'hipercard', 'outro'];
export const TIPOS_DE_CATEGORIA = ['despesa', 'receita'];
export const NATUREZAS = ['essencial', 'desejo', 'investimento'];
export const TIPOS_DE_META = ['sonho', 'reserva_emergencia', 'despesa_anual'];
export const DIRECOES_DE_EMPRESTIMO = ['emprestei', 'peguei_emprestado'];
export const REGRAS_DE_ORCAMENTO = ['50-30-20', '50-15-35', 'personalizada'];
export const MODOS_DE_DIVISAO = ['percentual_fixo', 'proporcional_renda'];

export const TIPOS_DE_PATRIMONIO = [
  // Os seis da tela (ver lib/patrimonio.js)...
  'conta',
  'investimento',
  'objeto_valor',
  // ...e os da versão anterior, que continuam valendo.
  'poupanca',
  'cdb',
  'tesouro_direto',
  'acoes',
  'fiis',
  'fundos',
  'criptomoedas',
  'previdencia',
  'imovel',
  'veiculo',
  'eletronicos',
  'joias',
  'outros_bens',
];

/** Ids das colecoes do estado, para validar referencias. */
function idsDe(colecao) {
  return (colecao ?? []).map((item) => item.id);
}

// ---------------------------------------------------------------
// Lancamento
// ---------------------------------------------------------------

export function validarLancamento(bruto, { estado, perfisIds }) {
  const dados = corpoObjeto(bruto);

  const parcelas = dados.parcelas
    ? (() => {
        const p = corpoObjeto(dados.parcelas);
        return {
          total: inteiro(p.total, 'o total de parcelas', { min: 1, max: 99 }),
          numero: inteiro(p.numero, 'o número da parcela', { min: 1, max: 99 }),
          id_grupo_parcelamento: texto(p.id_grupo_parcelamento, 'o grupo do parcelamento', {
            max: 64,
          }),
        };
      })()
    : null;

  if (parcelas && parcelas.numero > parcelas.total) {
    throw new ErroHttp(
      400,
      'O número da parcela não pode ser maior que o total.',
      'parcela_invalida',
    );
  }

  const recorrente = dados.recorrente
    ? (() => {
        const r = corpoObjeto(dados.recorrente);
        return {
          frequencia: opcao(r.frequencia, 'a frequência', ['mensal', 'semanal', 'anual']),
          ate: dataIso(r.ate, 'a data final da recorrência', { obrigatorio: false }),
        };
      })()
    : null;

  const tipo = opcao(dados.tipo, 'o tipo do lançamento', ['despesa', 'receita']);

  // Categoria e forma passaram a ser obrigatorias: sem elas o
  // lancamento nao entra em nenhum resumo por categoria nem em
  // nenhuma fatura, e vira um numero solto que ninguem explica.
  const categoriaId = referencia(dados.categoria_id, 'a categoria', idsDe(estado.categorias));

  // Categoria de receita nao serve para despesa, e vice-versa.
  {
    const categoria = (estado.categorias ?? []).find((c) => c.id === categoriaId);
    const tipoDaCategoria = categoria?.tipo ?? 'despesa';

    if (tipoDaCategoria !== tipo) {
      throw new ErroHttp(
        400,
        `Esta categoria é de ${tipoDaCategoria}, e o lançamento é de ${tipo}.`,
        'categoria_de_outro_tipo',
      );
    }
  }

  /**
   * Ajuste da conferencia do mes: dinheiro que apareceu ou sumiu do
   * banco sem compra nem salario (juros do CDI, tarifa). Nao passa
   * por forma de pagamento nenhuma, mas precisa dizer de qual banco
   * e — e o que faz o saldo bater no centavo.
   */
  const ajuste = booleano(dados.ajuste, false);

  const formaId = referencia(
    dados.forma_pagamento_id,
    tipo === 'receita' ? 'a forma de recebimento' : 'a forma de pagamento',
    idsDe(estado.formas_pagamento),
    { obrigatorio: !ajuste },
  );

  // Nao se recebe salario por cartao de credito.
  if (formaId) {
    const forma = (estado.formas_pagamento ?? []).find((f) => f.id === formaId);
    const usoNecessario = tipo === 'receita' ? 'recebimento' : 'pagamento';
    const usos = forma?.usos ?? usosPadrao(forma?.tipo);

    if (!usos.includes(usoNecessario)) {
      throw new ErroHttp(
        400,
        `"${forma?.nome ?? 'Esta forma'}" não está marcada para ${
          usoNecessario === 'recebimento' ? 'receber' : 'pagar'
        }.`,
        'forma_sem_uso',
      );
    }
  }

  const valor = inteiro(dados.valor, 'o valor', { min: 1, max: VALOR_MAXIMO });

  /**
   * O banco de onde o dinheiro sai (despesa) ou onde entra
   * (receita). Opcional: sem ele, nenhum saldo se mexe.
   *
   * Compra no cartao de credito nao tira do banco na hora: o
   * dinheiro so sai quando a fatura e paga. Entao, para cartao, o
   * banco e ignorado em vez de recusado — a tela ja esconde o
   * campo, e um valor velho la dentro nao deve travar o salvar.
   *
   * Conta arquivada continua valendo como referencia: editar um
   * lancamento antigo nao pode quebrar porque o banco foi fechado.
   */
  const ehCartaoDeCredito =
    (estado.formas_pagamento ?? []).find((f) => f.id === formaId)?.tipo === 'cartao_credito';
  const contaId = ehCartaoDeCredito
    ? null
    : referencia(dados.conta_id, 'o banco', idsDasContas(estado), { obrigatorio: ajuste });

  return {
    tipo,
    // Valor sempre positivo: o sinal fica no campo "tipo".
    valor,
    data: dataIso(dados.data, 'a data'),
    descricao: texto(dados.descricao, 'a descrição', { min: 1, max: 120 }),
    perfil_id: referencia(dados.perfil_id, 'o perfil', perfisIds),
    categoria_id: categoriaId,
    forma_pagamento_id: formaId,
    conta_id: contaId,
    ajuste,
    // Receita nao se divide entre limites: ela entra inteira. Ajuste
    // tambem nao: nao foi compra de ninguem.
    divisao:
      tipo === 'despesa' && !ajuste ? validarDivisao(dados.divisao, valor, perfisIds) : null,
    parcelas,
    recorrente,
    observacao: texto(dados.observacao, 'a observação', { max: 500, obrigatorio: false }),
  };
}

/**
 * Os bancos do grupo: os bens de "dinheiro no banco", arquivados
 * inclusive (um registro antigo continua apontando para eles).
 */
export function idsDasContas(estado) {
  return (estado.patrimonio ?? [])
    .filter((bem) => grupoDoTipo(bem.tipo) === 'conta')
    .map((bem) => bem.id);
}

/** "AAAA-MM", o mes de uma fatura ou de uma conferencia. */
function competencia(valor, campo) {
  const limpo = texto(valor, campo, { min: 7, max: 7 });
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(limpo)) {
    throw new ErroHttp(400, `${campo[0].toUpperCase()}${campo.slice(1)} não é um mês válido.`, 'competencia_invalida');
  }
  return limpo;
}

/**
 * Pagamento de uma fatura de cartao.
 *
 * Nao e despesa: as compras ja foram despesas, uma por uma. E so o
 * dinheiro saindo do banco para quitar o cartao. Sem banco, marca a
 * fatura como paga e nao mexe em saldo nenhum.
 */
export function validarPagamentoDeFatura(bruto, { estado }) {
  const dados = corpoObjeto(bruto);

  return {
    competencia: competencia(dados.competencia, 'a fatura'),
    data: dataIso(dados.data, 'a data do pagamento'),
    valor: inteiro(dados.valor, 'o valor pago', { min: 1, max: VALOR_MAXIMO }),
    conta_id: referencia(dados.conta_id, 'o banco', idsDasContas(estado), { obrigatorio: false }),
  };
}

/**
 * A conferencia do mes: para cada banco, quanto o app dizia e
 * quanto o banco mostrava. Fica como registro de que o mes fechou
 * (as diferencas viram lancamentos de ajuste a parte).
 */
export function validarConferencia(bruto, { estado }) {
  const dados = corpoObjeto(bruto);
  const ids = idsDasContas(estado);

  const contas = lista(dados.contas, 'os bancos conferidos', { max: 50 }).map((item) => {
    const conta = corpoObjeto(item);
    return {
      conta_id: referencia(conta.conta_id, 'o banco', ids),
      saldo_app: inteiro(conta.saldo_app, 'o saldo do app', { min: -VALOR_MAXIMO, max: VALOR_MAXIMO }),
      saldo_banco: inteiro(conta.saldo_banco, 'o saldo do banco', {
        min: -VALOR_MAXIMO,
        max: VALOR_MAXIMO,
      }),
    };
  });

  if (contas.length === 0) {
    throw new ErroHttp(400, 'Nenhum banco foi conferido.', 'conferencia_vazia');
  }

  return {
    competencia: competencia(dados.competencia, 'o mês conferido'),
    // A data vem do aparelho: o relogio do servidor e UTC, e as 22h
    // do dia 1 no Brasil ja seriam dia 2 la.
    data: dataIso(dados.data, 'a data da conferência'),
    contas,
  };
}

/**
 * Confere a divisao de uma despesa entre perfis.
 *
 * Devolve null quando a despesa e de uma pessoa so -- o caso
 * comum, e o formato mais barato de guardar.
 *
 * As duas regras que o servidor NAO pode deixar passar:
 *
 *   1. a soma das partes bate exatamente com o valor. Se nao
 *      batesse, o dinheiro sumiria ou apareceria do nada na hora
 *      de somar os limites, e ninguem descobriria de onde veio.
 *   2. ninguem aparece duas vezes. Repetir um perfil dobraria a
 *      parte dele sem que a tela mostrasse isso em lugar nenhum.
 *
 * Nao se conserta uma divisao errada aqui: um arredondamento
 * silencioso viraria centavo trocado sem aviso. Recusa e explica.
 *
 * @param {unknown} bruto
 * @param {number} valor      centavos do lancamento inteiro
 * @param {string[]} perfisIds
 */
export function validarDivisao(bruto, valor, perfisIds) {
  if (bruto === undefined || bruto === null) return null;

  const partes = lista(bruto, 'a divisão', { max: 40, obrigatorio: false });
  if (!partes || partes.length === 0) return null;

  const vistos = new Set();

  const limpas = partes.map((parteBruta) => {
    const parte = corpoObjeto(parteBruta);
    const perfilId = referencia(parte.perfil_id, 'o perfil da divisão', perfisIds);

    if (vistos.has(perfilId)) {
      throw new ErroHttp(
        400,
        'A mesma pessoa apareceu duas vezes na divisão da despesa.',
        'divisao_repetida',
      );
    }
    vistos.add(perfilId);

    return {
      perfil_id: perfilId,
      valor: inteiro(parte.valor, 'o valor da parte', { min: 0, max: VALOR_MAXIMO }),
    };
  });

  // Uma pessoa so: e o mesmo que nao ter divisao nenhuma.
  if (limpas.length === 1) return null;

  const soma = limpas.reduce((total, parte) => total + parte.valor, 0);

  if (soma !== valor) {
    throw new ErroHttp(
      400,
      `As partes da divisão somam ${soma} centavos, mas a despesa é de ${valor}.`,
      'divisao_nao_bate',
    );
  }

  return limpas;
}

// ---------------------------------------------------------------
// Categoria
// ---------------------------------------------------------------

export function validarCategoria(bruto) {
  const dados = corpoObjeto(bruto);
  const tipo = opcao(dados.tipo, 'o tipo da categoria', TIPOS_DE_CATEGORIA, 'despesa');

  return {
    tipo,
    nome: texto(dados.nome, 'o nome da categoria', { min: 1, max: 40 }),
    icone: texto(dados.icone, 'o ícone', { max: 40, obrigatorio: false }) ?? 'alfinete',
    cor: corHex(dados.cor, 'a cor', '#7b8794'),
    /**
     * Natureza (essencial / desejo / investimento) so existe em
     * despesa — e o que alimenta a regra 50/30/20. Classificar
     * um salario como "desejo" nao significa nada.
     */
    natureza: tipo === 'receita' ? null : opcao(dados.natureza, 'a natureza', NATUREZAS, 'desejo'),
    ordem: inteiro(dados.ordem, 'a ordem', { min: 0, max: 999, padrao: 999 }),
  };
}

// ---------------------------------------------------------------
// Forma de pagamento
// ---------------------------------------------------------------

export function validarFormaPagamento(bruto, { estado, perfisIds }) {
  const dados = corpoObjeto(bruto);
  const tipo = opcao(dados.tipo, 'o tipo', TIPOS_DE_PAGAMENTO);

  /**
   * Para que esta forma serve: pagar, receber, ou os dois.
   *
   * O que da para marcar depende do tipo — cartao de credito so
   * aceita "pagamento", porque ninguem recebe salario por cartao
   * de credito. Marcacao vazia ou fora do permitido cai no padrao
   * do tipo, em vez de deixar uma forma que nao serve para nada.
   */
  const permitidos = usosPossiveis(tipo);
  const pedidos = lista(dados.usos, 'os usos', { max: 2 }).filter((uso) =>
    permitidos.includes(uso),
  );
  const usos = pedidos.length > 0 ? [...new Set(pedidos)] : usosPadrao(tipo);

  const comum = {
    tipo,
    nome: texto(dados.nome, 'o nome', { min: 1, max: 40 }),
    usos,
    // Vale para conta, cartao e PIX. Em dinheiro fica nulo, e
    // nao atrapalha ninguem.
    banco: texto(dados.banco, 'o banco', { max: 40, obrigatorio: false }),
    perfil_dono_id: referencia(dados.perfil_dono_id, 'o dono', perfisIds, { obrigatorio: false }),
    ativo: booleano(dados.ativo, true),
  };

  if (tipo === 'cartao_credito') {
    const diaFechamento = inteiro(dados.dia_fechamento, 'o dia de fechamento', { min: 1, max: 31 });
    const diaVencimento = inteiro(dados.dia_vencimento, 'o dia de vencimento', { min: 1, max: 31 });

    // Cartao adicional aponta para outro cartao do mesmo grupo, e
    // nunca para si mesmo (o que criaria um ciclo).
    const cartoesExistentes = idsDe(
      (estado.formas_pagamento ?? []).filter(
        (f) => f.tipo === 'cartao_credito' && !f.cartao_adicional_de,
      ),
    );

    return {
      ...comum,
      bandeira: opcao(dados.bandeira, 'a bandeira', BANDEIRAS, 'outro'),
      ultimos_digitos: (() => {
        const digitos = texto(dados.ultimos_digitos, 'os últimos dígitos', {
          max: 4,
          obrigatorio: false,
        });
        if (digitos && !/^\d{4}$/.test(digitos)) {
          throw new ErroHttp(400, 'Os últimos dígitos precisam ser 4 números.', 'digitos_invalidos');
        }
        return digitos;
      })(),
      dia_fechamento: diaFechamento,
      dia_vencimento: diaVencimento,
      limite_total: inteiro(dados.limite_total, 'o limite do cartão', {
        min: 0,
        max: VALOR_MAXIMO,
        padrao: 0,
      }),
      cartao_virtual: booleano(dados.cartao_virtual, false),
      cartao_adicional_de: referencia(
        dados.cartao_adicional_de,
        'o cartão titular',
        cartoesExistentes,
        { obrigatorio: false },
      ),
    };
  }

  if (tipo === 'pix') {
    return {
      ...comum,
      chave: texto(dados.chave, 'a chave PIX', { max: 80, obrigatorio: false }),
      tipo_chave: opcao(
        dados.tipo_chave,
        'o tipo da chave',
        ['cpf', 'cnpj', 'email', 'telefone', 'aleatoria'],
        'aleatoria',
      ),
    };
  }

  return comum;
}

// ---------------------------------------------------------------
// Meta
// ---------------------------------------------------------------

export function validarMeta(bruto, { perfisIds }) {
  const dados = corpoObjeto(bruto);

  const participantes =
    dados.perfis_participantes === 'todos'
      ? 'todos'
      : lista(dados.perfis_participantes, 'os participantes', { max: 50 }).map((id) =>
          referencia(id, 'um participante', perfisIds),
        );

  return {
    nome: texto(dados.nome, 'o nome da meta', { min: 1, max: 60 }),
    icone: texto(dados.icone, 'o ícone', { max: 40, obrigatorio: false }) ?? 'estrela',
    tipo: opcao(dados.tipo, 'o tipo da meta', TIPOS_DE_META, 'sonho'),
    valor_alvo: inteiro(dados.valor_alvo, 'o valor da meta', { min: 1, max: VALOR_MAXIMO }),
    valor_acumulado: inteiro(dados.valor_acumulado, 'o valor já guardado', {
      min: 0,
      max: VALOR_MAXIMO,
      padrao: 0,
    }),
    prazo_desejado: dataIso(dados.prazo_desejado, 'o prazo desejado', { obrigatorio: false }),
    perfis_participantes: participantes,
    concluida: booleano(dados.concluida, false),
    observacao: texto(dados.observacao, 'a observação', { max: 500, obrigatorio: false }),
  };
}

/** Um aporte a uma meta. */
export function validarAporte(bruto, { perfisIds }) {
  const dados = corpoObjeto(bruto);

  return {
    data: dataIso(dados.data, 'a data do aporte'),
    valor: inteiro(dados.valor, 'o valor do aporte', { min: 1, max: VALOR_MAXIMO }),
    perfil_id: referencia(dados.perfil_id, 'o perfil', perfisIds),
  };
}

// ---------------------------------------------------------------
// Patrimonio
// ---------------------------------------------------------------

export function validarPatrimonio(bruto, { perfisIds }) {
  const dados = corpoObjeto(bruto);

  /**
   * Responsaveis pelo bem, como no lancamento.
   *
   * Existia um dono unico com o valor especial "compartilhado" --
   * que nao era uma pessoa, era a ausencia de dono, e aparecia no
   * ranking ao lado das pessoas como se fosse uma. Agora o carro
   * do casal simplesmente tem as duas pessoas marcadas.
   */
  const responsaveis = validarResponsaveis(dados.responsaveis ?? dados.perfil_id, perfisIds);

  return {
    nome: texto(dados.nome, 'o nome do bem', { min: 1, max: 60 }),
    tipo: opcao(dados.tipo, 'o tipo', TIPOS_DE_PATRIMONIO),
    responsaveis,
    valor_atual: inteiro(dados.valor_atual, 'o valor atual', { min: 0, max: VALOR_MAXIMO }),
    data_aquisicao: dataIso(dados.data_aquisicao, 'a data de aquisição', { obrigatorio: false }),
    valor_aquisicao: inteiro(dados.valor_aquisicao, 'o valor de aquisição', {
      min: 0,
      max: VALOR_MAXIMO,
      obrigatorio: false,
    }),
    // Percentual ao ano: negativo deprecia (carro), positivo
    // valoriza (imovel). Limitado para nao gerar projecao absurda.
    taxa_variacao_anual: numero(dados.taxa_variacao_anual, 'a variação anual', {
      min: -100,
      max: 100,
      obrigatorio: false,
    }),
    observacao: texto(dados.observacao, 'a observação', { max: 500, obrigatorio: false }),
  };
}

/** Uma nova avaliacao de valor. */
export function validarAvaliacao(bruto) {
  const dados = corpoObjeto(bruto);

  return {
    data: dataIso(dados.data, 'a data da avaliação'),
    valor: inteiro(dados.valor, 'o valor', { min: 0, max: VALOR_MAXIMO }),
  };
}

// ---------------------------------------------------------------
// Emprestimo
// ---------------------------------------------------------------

/**
 * A contraparte de um emprestimo e so um nome.
 *
 * Existia um seletor "alguem do grupo / alguem de fora", e o
 * primeiro caso guardava o perfil_id. Ninguem consumia essa
 * ligacao: nenhuma tela cruza emprestimo com limite ou lancamento.
 * Era um campo estruturado que so custava tres cliques a mais na
 * hora de cadastrar.
 */
export function validarEmprestimo(bruto) {
  const dados = corpoObjeto(bruto);
  const contraparteBruta = corpoObjeto(dados.contraparte ?? {});

  const contraparte = {
    nome: texto(contraparteBruta.nome ?? dados.nome, 'o nome da pessoa', { min: 1, max: 60 }),
  };

  return {
    direcao: opcao(dados.direcao, 'a direção', DIRECOES_DE_EMPRESTIMO),
    contraparte,
    valor_original: inteiro(dados.valor_original, 'o valor', { min: 1, max: VALOR_MAXIMO }),
    data: dataIso(dados.data, 'a data'),
    prazo_acordado: dataIso(dados.prazo_acordado, 'o prazo combinado', { obrigatorio: false }),
    observacao: texto(dados.observacao, 'a observação', { max: 500, obrigatorio: false }),
  };
}

/** Um pagamento de emprestimo. */
export function validarPagamento(bruto) {
  const dados = corpoObjeto(bruto);

  return {
    data: dataIso(dados.data, 'a data do pagamento'),
    valor: inteiro(dados.valor, 'o valor pago', { min: 1, max: VALOR_MAXIMO }),
  };
}

/**
 * Lista de perfis responsaveis por um bem.
 *
 * Aceita tambem o formato antigo (um id so, ou "compartilhado"),
 * porque a mesma funcao valida o que vem de um backup restaurado.
 *
 * @param {unknown} bruto
 * @param {string[]} perfisIds
 * @returns {string[]}
 */
export function validarResponsaveis(bruto, perfisIds) {
  // Formato antigo: "compartilhado" queria dizer "de todo mundo".
  if (bruto === 'compartilhado' || bruto === null || bruto === undefined) {
    return [...perfisIds];
  }

  if (typeof bruto === 'string') {
    return [referencia(bruto, 'o responsável', perfisIds)];
  }

  const ids = lista(bruto, 'os responsáveis', { max: 40 });

  if (ids.length === 0) {
    throw new ErroHttp(400, 'Escolha ao menos um responsável.', 'sem_responsavel');
  }

  const vistos = new Set();

  for (const bruta of ids) {
    const id = referencia(bruta, 'o responsável', perfisIds);
    if (vistos.has(id)) {
      throw new ErroHttp(
        400,
        'A mesma pessoa apareceu duas vezes entre os responsáveis.',
        'responsavel_repetido',
      );
    }
    vistos.add(id);
  }

  return [...vistos];
}

// ---------------------------------------------------------------
// Configuracao versionada
// ---------------------------------------------------------------

export function validarConfigVersion(bruto, { perfisIds, metasIds }) {
  const dados = corpoObjeto(bruto);

  const alocacaoPorPerfil = lista(dados.alocacao_por_perfil, 'a divisão por perfil', {
    max: 50,
  }).map((item) => {
    const alocacao = corpoObjeto(item);
    return {
      perfil_id: referencia(alocacao.perfil_id, 'o perfil', perfisIds),
      percentual: numero(alocacao.percentual, 'o percentual do perfil', { min: 0, max: 100 }),
      renda_propria: inteiro(alocacao.renda_propria, 'a renda do perfil', {
        min: 0,
        max: VALOR_MAXIMO,
        obrigatorio: false,
      }),
    };
  });

  const alocacaoMetas = lista(dados.alocacao_metas, 'a divisão por meta', { max: 100 }).map(
    (item) => {
      const alocacao = corpoObjeto(item);
      return {
        meta_id: referencia(alocacao.meta_id, 'a meta', metasIds),
        percentual_da_renda: numero(alocacao.percentual_da_renda, 'o percentual da meta', {
          min: 0,
          max: 100,
        }),
      };
    },
  );

  const percentualGastoLivre = numero(dados.percentual_gasto_livre, 'o percentual de gasto livre', {
    min: 0,
    max: 100,
  });

  const modoDivisao = opcao(dados.modo_divisao, 'o modo de divisão', MODOS_DE_DIVISAO, 'percentual_fixo');

  // ---- As duas regras que nao podem ser furadas ----

  const totalMetas = alocacaoMetas.reduce((soma, a) => soma + a.percentual_da_renda, 0);
  const comprometido = Math.round((percentualGastoLivre + totalMetas) * 100) / 100;

  if (comprometido > 100) {
    throw new ErroHttp(
      400,
      `Você comprometeu ${comprometido}% da renda. A soma do gasto livre com as metas não pode passar de 100%.`,
      'renda_estourada',
    );
  }

  const totalPerfis = Math.round(alocacaoPorPerfil.reduce((soma, a) => soma + a.percentual, 0) * 100) / 100;

  if (totalPerfis > 100) {
    throw new ErroHttp(
      400,
      `A soma das fatias dos perfis chegou a ${totalPerfis}%. Ela não pode passar de 100% do limite de gastos.`,
      'perfis_estourados',
    );
  }

  if (modoDivisao === 'proporcional_renda') {
    const semRenda = alocacaoPorPerfil.some((a) => typeof a.renda_propria !== 'number');
    if (semRenda) {
      throw new ErroHttp(
        400,
        'No modo proporcional, cada perfil precisa ter a própria renda cadastrada.',
        'renda_propria_faltando',
      );
    }
  }

  return {
    vigente_a_partir_de: dataIso(dados.vigente_a_partir_de, 'a data de início da vigência'),
    renda_mensal_estimada: inteiro(dados.renda_mensal_estimada, 'a renda mensal', {
      min: 0,
      max: VALOR_MAXIMO,
    }),
    percentual_gasto_livre: percentualGastoLivre,
    regra_orcamento: opcao(dados.regra_orcamento, 'a regra de orçamento', REGRAS_DE_ORCAMENTO, '50-30-20'),
    modo_divisao: modoDivisao,
    alocacao_por_perfil: alocacaoPorPerfil,
    alocacao_metas: alocacaoMetas,
  };
}

// ---------------------------------------------------------------
// Grupo e perfil
// ---------------------------------------------------------------

export function validarGrupo(bruto) {
  const dados = corpoObjeto(bruto);

  return {
    nome: texto(dados.nome, 'o nome da família', { min: 2, max: 60 }),
    moeda: codigoMoeda(dados.moeda),
  };
}

/**
 * Note que "papel" NAO vem daqui.
 *
 * O grupo tem um administrador so, e virar administrador acontece
 * apenas pela transferencia — que exige confirmacao por passkey.
 * Se o papel fosse um campo comum de formulario, bastaria uma
 * requisicao para se promover.
 */
export function validarPerfil(bruto) {
  const dados = corpoObjeto(bruto);

  return {
    nome: texto(dados.nome, 'o nome', { min: 2, max: 40 }),
    avatar_cor: corHex(dados.avatar_cor, 'a cor', '#2a78d6'),
  };
}

/**
 * Foto de perfil: a data URL JPEG que o aparelho já reduziu (ver
 * lib/foto.js), ou null para tirar a foto.
 *
 * Só JPEG em base64, e com teto de tamanho: a foto viaja para o
 * grupo inteiro a cada abertura do app, e um texto qualquer aqui
 * viraria um <img src> nos aparelhos dos outros.
 */
export function validarFoto(bruto) {
  const foto = corpoObjeto(bruto).foto;
  if (foto === null || foto === undefined || foto === '') return null;

  const valida =
    typeof foto === 'string' &&
    foto.startsWith(PREFIXO_DA_FOTO) &&
    foto.length <= TAMANHO_MAXIMO_DA_FOTO &&
    /^[A-Za-z0-9+/]+=*$/.test(foto.slice(PREFIXO_DA_FOTO.length));

  if (!valida) {
    throw new ErroHttp(400, 'Essa foto não pôde ser usada. Tente outra.', 'foto_invalida');
  }
  return foto;
}

/**
 * Aparência do app (modo e cor de destaque) escolhida pela pessoa.
 * Lista fechada: um valor inventado seria gravado no perfil e
 * chegaria aos outros aparelhos dela.
 */
export function validarAparencia(bruto) {
  const dados = corpoObjeto(bruto);

  return {
    modo: opcao(dados.modo, 'o modo', Object.keys(MODOS)),
    destaque: opcao(dados.destaque, 'a cor de destaque', Object.keys(DESTAQUES)),
  };
}

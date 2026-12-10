/**
 * ===============================================================
 * Formas de pagamento e recebimento
 *
 * Uma lista so, com marcacao de uso.
 *
 * O motivo: "conta do Itau" e forma de pagamento (voce paga o
 * boleto por ela) e de recebimento (o salario cai nela). E a
 * mesma conta. Duas listas separadas obrigariam a cadastrar duas
 * vezes e a lembrar de renomear nos dois lugares.
 *
 * Cartao de credito e a excecao que confirma a regra: ninguem
 * recebe dinheiro por cartao de credito, entao ele nasce so como
 * pagamento e a marcacao nem aparece na tela.
 * ===============================================================
 */

export const USOS = ['pagamento', 'recebimento'];

/**
 * Os tipos, com o que cada um sabe fazer.
 *
 * "usosPossiveis" limita o que da para marcar; "usosPadrao" e o
 * que vem marcado ao cadastrar.
 */
export const TIPOS_DE_FORMA = {
  conta_corrente: {
    rotulo: 'Conta corrente',
    icone: 'banco',
    usosPossiveis: ['pagamento', 'recebimento'],
    usosPadrao: ['pagamento', 'recebimento'],
  },
  poupanca: {
    rotulo: 'Poupança',
    icone: 'cofrinho',
    usosPossiveis: ['pagamento', 'recebimento'],
    usosPadrao: ['pagamento', 'recebimento'],
  },
  cartao_credito: {
    rotulo: 'Cartão de crédito',
    icone: 'cartao',
    // Nao existe receber por cartao de credito.
    usosPossiveis: ['pagamento'],
    usosPadrao: ['pagamento'],
  },
  cartao_debito: {
    rotulo: 'Cartão de débito',
    icone: 'carteira',
    usosPossiveis: ['pagamento'],
    usosPadrao: ['pagamento'],
  },
  pix: {
    rotulo: 'PIX',
    icone: 'raio',
    usosPossiveis: ['pagamento', 'recebimento'],
    usosPadrao: ['pagamento', 'recebimento'],
  },
  dinheiro: {
    rotulo: 'Dinheiro',
    icone: 'cedulas',
    usosPossiveis: ['pagamento', 'recebimento'],
    usosPadrao: ['pagamento', 'recebimento'],
  },
  carteira_digital: {
    rotulo: 'Carteira digital',
    icone: 'celular',
    usosPossiveis: ['pagamento', 'recebimento'],
    usosPadrao: ['pagamento', 'recebimento'],
  },
  vale_refeicao: {
    rotulo: 'Vale-refeição',
    icone: 'talheres',
    // Voce recebe o vale e paga com ele.
    usosPossiveis: ['pagamento', 'recebimento'],
    usosPadrao: ['pagamento', 'recebimento'],
  },
  vale_alimentacao: {
    rotulo: 'Vale-alimentação',
    icone: 'carrinho',
    usosPossiveis: ['pagamento', 'recebimento'],
    usosPadrao: ['pagamento', 'recebimento'],
  },
};

export const CHAVES_DE_TIPO = Object.keys(TIPOS_DE_FORMA);

/** O que este tipo aceita marcar. */
export function usosPossiveis(tipo) {
  return TIPOS_DE_FORMA[tipo]?.usosPossiveis ?? ['pagamento'];
}

/** O que vem marcado ao cadastrar, e o que vale para dado antigo. */
export function usosPadrao(tipo) {
  return TIPOS_DE_FORMA[tipo]?.usosPadrao ?? ['pagamento'];
}

/** Filtra a lista pelo uso, para o formulario de lancamento. */
export function formasPara(formas, uso) {
  return (formas ?? []).filter(
    (forma) => !forma.arquivado && forma.ativo !== false && (forma.usos ?? []).includes(uso),
  );
}

/** O catalogo no formato que a tela usa. */
export function catalogoDeFormas() {
  return Object.entries(TIPOS_DE_FORMA).map(([chave, info]) => ({
    chave,
    rotulo: info.rotulo,
    icone: info.icone,
    usosPossiveis: info.usosPossiveis,
    usosPadrao: info.usosPadrao,
  }));
}

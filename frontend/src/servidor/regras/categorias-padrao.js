/**
 * ===============================================================
 * Categorias que todo grupo novo ja nasce tendo
 *
 * Separadas por tipo: categoria de despesa nao aparece num
 * lancamento de receita e vice-versa. Misturar as duas faz a
 * lista do formulario ficar com o dobro do tamanho, metade dela
 * sem sentido para o que a pessoa esta lancando.
 *
 * Tudo aqui e ponto de partida: da para renomear, trocar cor,
 * criar e arquivar depois.
 * ===============================================================
 */

/**
 * O campo "natureza" so existe em despesa — e o que alimenta a
 * regra 50/30/20:
 *   essencial     — o que voce paga mesmo num mes ruim
 *   desejo        — o que melhora a vida, mas da para cortar
 *   investimento  — o que vira patrimonio ou reserva
 */
export const CATEGORIAS_DE_DESPESA = [
  // ---- Essenciais ----
  { nome: 'Moradia', icone: 'casa', cor: '#4f7cac', natureza: 'essencial' },
  { nome: 'Alimentação / Mercado', icone: 'carrinho', cor: '#3f9d6d', natureza: 'essencial' },
  { nome: 'Transporte', icone: 'carro', cor: '#5a6b8c', natureza: 'essencial' },
  { nome: 'Saúde', icone: 'remedio', cor: '#c05c68', natureza: 'essencial' },
  { nome: 'Educação', icone: 'livro', cor: '#7a5ea8', natureza: 'essencial' },
  { nome: 'Contas', icone: 'lampada', cor: '#c99a3f', natureza: 'essencial' },
  { nome: 'Impostos', icone: 'calculadora', cor: '#7b8794', natureza: 'essencial' },
  { nome: 'Pet', icone: 'pata', cor: '#a1743f', natureza: 'essencial' },

  // ---- Desejos ----
  { nome: 'Lazer', icone: 'cinema', cor: '#3f8fa0', natureza: 'desejo' },
  { nome: 'Restaurantes', icone: 'restaurante', cor: '#c47b3f', natureza: 'desejo' },
  { nome: 'Compras', icone: 'sacola', cor: '#b05a8f', natureza: 'desejo' },
  { nome: 'Assinaturas', icone: 'tv', cor: '#6b6fb0', natureza: 'desejo' },
  { nome: 'Viagens', icone: 'aviao', cor: '#3f95c4', natureza: 'desejo' },
  { nome: 'Estética', icone: 'tesoura', cor: '#c05c9a', natureza: 'desejo' },
  { nome: 'Presentes', icone: 'presente', cor: '#c0603f', natureza: 'desejo' },
  { nome: 'Doações', icone: 'doacao', cor: '#4f9c8c', natureza: 'desejo' },
];

/** Receita nao tem natureza: dinheiro que entra nao e gasto. */
export const CATEGORIAS_DE_RECEITA = [
  { nome: 'Salário', icone: 'maleta', cor: '#3f9d6d' },
  { nome: 'Bônus / PLR', icone: 'alvo', cor: '#4f9c8c' },
  { nome: 'Décimo terceiro', icone: 'calendario', cor: '#4f7cac' },
  { nome: 'Férias', icone: 'praia', cor: '#3f95c4' },
  { nome: 'Renda extra / freelance', icone: 'ferramenta', cor: '#c99a3f' },
  { nome: 'Vale-refeição', icone: 'talheres', cor: '#c47b3f' },
  { nome: 'Vale-alimentação', icone: 'carrinho', cor: '#3f8fa0' },
  { nome: 'Rendimento de investimentos', icone: 'grafico', cor: '#7a5ea8' },
  { nome: 'Aluguel recebido', icone: 'predio', cor: '#5a6b8c' },
  { nome: 'Reembolso', icone: 'mao_moedas', cor: '#6b6fb0' },
  { nome: 'Venda de item', icone: 'etiqueta', cor: '#a1743f' },
  { nome: 'Restituição de imposto', icone: 'recibo', cor: '#7b8794' },
  { nome: 'Pensão / auxílio', icone: 'doacao', cor: '#b05a8f' },
  { nome: 'Presente', icone: 'presente', cor: '#c0603f' },
];

/** As duas listas juntas, ja com o tipo marcado. */
export const CATEGORIAS_PADRAO = [
  ...CATEGORIAS_DE_DESPESA.map((c) => ({ ...c, tipo: 'despesa' })),
  ...CATEGORIAS_DE_RECEITA.map((c) => ({ ...c, tipo: 'receita', natureza: null })),
];

/**
 * Cores que identificam cada pessoa nos avatares e nos graficos.
 *
 * NAO mexa na ordem sem revalidar.
 *
 * Estas cores nao foram escolhidas por gosto: elas passaram por
 * uma verificacao de separacao sob daltonismo (protanopia,
 * deuteranopia, tritanopia) e de contraste contra as superficies
 * clara e escura do app. Trocar duas de lugar, ou acrescentar uma
 * nona, pode fazer duas pessoas ficarem indistinguiveis no
 * grafico para quem tem visao de cores reduzida.
 *
 * A versao equivalente para o tema escuro esta em
 * frontend/src/lib/paleta.js, junto da explicacao completa.
 */
export const CORES_DE_AVATAR = [
  '#2a78d6', // azul
  '#eb6834', // laranja
  '#1baf7a', // agua
  '#eda100', // amarelo
  '#e87ba4', // magenta
  '#008300', // verde
  '#4a3aa7', // violeta
  '#e34948', // vermelho
];

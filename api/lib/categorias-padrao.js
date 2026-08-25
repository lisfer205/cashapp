/**
 * ===============================================================
 * Categorias que todo grupo novo ja nasce tendo
 *
 * O usuario pode renomear, trocar cor, criar e arquivar categorias
 * depois. Isto aqui e so um ponto de partida util, para ninguem
 * precisar cadastrar dezesseis categorias antes de lancar o
 * primeiro cafe.
 *
 * O campo "natureza" e o que alimenta a regra 50/30/20:
 *   essencial     — o que voce paga mesmo num mes ruim
 *   desejo        — o que melhora a vida, mas da para cortar
 *   investimento  — o que vira patrimonio ou reserva
 * ===============================================================
 */

export const CATEGORIAS_PADRAO = [
  // ---- Essenciais ----
  { nome: 'Moradia', icone: '🏠', cor: '#4f7cac', natureza: 'essencial' },
  { nome: 'Alimentação / Mercado', icone: '🛒', cor: '#3f9d6d', natureza: 'essencial' },
  { nome: 'Transporte', icone: '🚗', cor: '#5a6b8c', natureza: 'essencial' },
  { nome: 'Saúde', icone: '💊', cor: '#c05c68', natureza: 'essencial' },
  { nome: 'Educação', icone: '📚', cor: '#7a5ea8', natureza: 'essencial' },
  { nome: 'Contas', icone: '💡', cor: '#c99a3f', natureza: 'essencial' },
  { nome: 'Impostos', icone: '🧾', cor: '#7b8794', natureza: 'essencial' },
  { nome: 'Pet', icone: '🐾', cor: '#a1743f', natureza: 'essencial' },

  // ---- Desejos ----
  { nome: 'Lazer', icone: '🎬', cor: '#3f8fa0', natureza: 'desejo' },
  { nome: 'Restaurantes', icone: '🍽️', cor: '#c47b3f', natureza: 'desejo' },
  { nome: 'Compras', icone: '🛍️', cor: '#b05a8f', natureza: 'desejo' },
  { nome: 'Assinaturas', icone: '📺', cor: '#6b6fb0', natureza: 'desejo' },
  { nome: 'Viagens', icone: '✈️', cor: '#3f95c4', natureza: 'desejo' },
  { nome: 'Estética', icone: '💇', cor: '#c05c9a', natureza: 'desejo' },
  { nome: 'Presentes', icone: '🎁', cor: '#c0603f', natureza: 'desejo' },
  { nome: 'Doações', icone: '🤝', cor: '#4f9c8c', natureza: 'desejo' },
];

/**
 * Paleta de cores para o avatar dos perfis.
 *
 * Escolhidas para terem contraste suficiente com texto branco e
 * para continuarem distinguiveis entre si nos dois temas.
 */
export const CORES_DE_AVATAR = [
  '#0d7a56', // verde
  '#2f6fb0', // azul
  '#a8543f', // terracota
  '#7a5ea8', // roxo
  '#b8873f', // ambar
  '#3f8fa0', // petroleo
  '#b0527d', // magenta
  '#5a6b8c', // ardosia
];

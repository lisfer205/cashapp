/**
 * ===============================================================
 * Aparência: modo (claro, escuro...) e cor de destaque
 *
 * A escolha é de cada PESSOA e vale em todos os aparelhos dela:
 * fica no perfil, no GitHub (rota PATCH /api/eu/aparencia). Cada
 * aparelho guarda também uma cópia local, por dois motivos:
 *
 *   1. abrir já com as cores certas: o tema-inicial.js aplica a
 *      cópia antes da primeira pintura, sem esperar os dados;
 *   2. as telas de entrada (antes de existir perfil) também
 *      respeitam a escolha.
 *
 * Como chega na tela: três atributos no <html>, lidos pelo CSS
 * (estilos/global.css, seção 3):
 *
 *   data-tema     claro | escuro | preto | sepia  (já resolvido)
 *   data-base     claro | escuro  (família do tema, para o CSS e
 *                 os gráficos não repetirem regra por tema)
 *   data-destaque verde | azul | ...
 *
 * "Automático" não vira atributo próprio: é resolvido aqui para
 * claro ou escuro, e refeito quando o sistema muda.
 *
 * As cores de destaque passaram por verificação de contraste
 * (WCAG AA, 4,5:1) contra todas as superfícies de todos os temas:
 * texto do botão sobre o destaque, destaque como texto sobre a
 * superfície e sobre o próprio fundo-destaque.
 * ===============================================================
 */

/** Os modos, na ordem em que aparecem na tela. */
export const MODOS = {
  automatico: { rotulo: 'Automático', descricao: 'Segue o aparelho' },
  claro: { rotulo: 'Claro', base: 'claro' },
  escuro: { rotulo: 'Escuro', base: 'escuro' },
  preto: { rotulo: 'Preto', descricao: 'Economiza bateria em tela OLED', base: 'escuro' },
  sepia: { rotulo: 'Sépia', descricao: 'Tons de papel, cansa menos a vista', base: 'claro' },
};

/**
 * As cores de destaque. `amostra` é só para desenhar a bolinha do
 * seletor (o valor de verdade de cada tema está no CSS).
 * O vermelho ficou de fora de propósito: ele já significa
 * "limite estourado" e "excluir" no app.
 */
export const DESTAQUES = {
  verde: { rotulo: 'Verde', amostra: { claro: '#0d7a56', escuro: '#3ddc97' } },
  azul: { rotulo: 'Azul', amostra: { claro: '#1f62c9', escuro: '#6aa8ff' } },
  roxo: { rotulo: 'Roxo', amostra: { claro: '#6a48c2', escuro: '#b39dff' } },
  rosa: { rotulo: 'Rosa', amostra: { claro: '#bb2a68', escuro: '#ff8ab8' } },
  laranja: { rotulo: 'Laranja', amostra: { claro: '#b04f0a', escuro: '#ffa45c' } },
  petroleo: { rotulo: 'Petróleo', amostra: { claro: '#0e7280', escuro: '#4fd1dc' } },
  grafite: { rotulo: 'Grafite', amostra: { claro: '#3d4a56', escuro: '#c5d0da' } },
};

/** Fundo de cada tema: vai para a barra do navegador no celular. */
const FUNDO_DO_TEMA = {
  claro: '#f2f5f7',
  escuro: '#0e1216',
  preto: '#000000',
  sepia: '#f4ecdf',
};

export const APARENCIA_PADRAO = Object.freeze({ modo: 'automatico', destaque: 'verde' });

const CHAVE_LOCAL = 'cashapp:aparencia';
/** Chave antiga, de quando só havia claro/escuro. Ainda é lida. */
const CHAVE_ANTIGA = 'cashapp:tema';

/**
 * Qualquer coisa vira uma aparência válida. Valor desconhecido
 * (de uma versão futura do app, por exemplo) cai no padrão em vez
 * de quebrar a tela.
 */
export function normalizarAparencia(bruto) {
  const modo = Object.hasOwn(MODOS, bruto?.modo) ? bruto.modo : APARENCIA_PADRAO.modo;
  const destaque = Object.hasOwn(DESTAQUES, bruto?.destaque)
    ? bruto.destaque
    : APARENCIA_PADRAO.destaque;
  return { modo, destaque };
}

export function mesmaAparencia(a, b) {
  return a?.modo === b?.modo && a?.destaque === b?.destaque;
}

function sistemaEscuro() {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

/** O tema concreto que um modo dá agora. */
export function temaResolvido(modo) {
  if (modo === 'automatico' || !MODOS[modo]) return sistemaEscuro() ? 'escuro' : 'claro';
  return modo;
}

/** Claro ou escuro: a família do tema. */
export function baseDoTema(tema) {
  return MODOS[tema]?.base ?? 'claro';
}

// ---------------------------------------------------------------
// Cópia local
// ---------------------------------------------------------------

export function lerAparenciaLocal() {
  try {
    const salvo = localStorage.getItem(CHAVE_LOCAL);
    if (salvo) return normalizarAparencia(JSON.parse(salvo));

    // Quem escolheu claro/escuro na versão anterior continua igual.
    const antigo = localStorage.getItem(CHAVE_ANTIGA);
    if (antigo === 'claro' || antigo === 'escuro') return { ...APARENCIA_PADRAO, modo: antigo };
  } catch {
    // localStorage bloqueado ou JSON estragado: fica o padrão.
  }
  return { ...APARENCIA_PADRAO };
}

export function salvarAparenciaLocal(aparencia) {
  try {
    localStorage.setItem(CHAVE_LOCAL, JSON.stringify(normalizarAparencia(aparencia)));
    localStorage.removeItem(CHAVE_ANTIGA);
  } catch {
    // Sem localStorage a escolha só não sobrevive ao recarregar.
  }
}

// ---------------------------------------------------------------
// Aplicar no documento
// ---------------------------------------------------------------

let aparenciaAplicada = null;
let ouvindoSistema = false;

/**
 * Pinta o app com esta aparência. Idempotente: chamar de novo com
 * a mesma escolha não muda nada.
 */
export function aplicarAparencia(bruto) {
  const aparencia = normalizarAparencia(bruto);
  aparenciaAplicada = aparencia;

  const tema = temaResolvido(aparencia.modo);
  const raiz = document.documentElement;
  raiz.setAttribute('data-tema', tema);
  raiz.setAttribute('data-base', baseDoTema(tema));
  raiz.setAttribute('data-destaque', aparencia.destaque);

  // A barra do navegador (Android) acompanha o fundo do app.
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    meta.setAttribute('content', FUNDO_DO_TEMA[tema]);
  }

  // "Automático" precisa reagir quando o celular troca sozinho
  // (ex.: modo escuro ao anoitecer). Um ouvinte só, para sempre.
  if (!ouvindoSistema) {
    ouvindoSistema = true;
    try {
      window
        .matchMedia('(prefers-color-scheme: dark)')
        .addEventListener('change', () => {
          if (aparenciaAplicada?.modo === 'automatico') aplicarAparencia(aparenciaAplicada);
        });
    } catch {
      // Navegador sem matchMedia: automático vira claro, e pronto.
    }
  }

  return aparencia;
}

/** A aparência que está na tela agora. */
export function aparenciaAtual() {
  return aparenciaAplicada ?? lerAparenciaLocal();
}

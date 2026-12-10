/**
 * ===============================================================
 * Paleta dos gráficos
 *
 * As cores que identificam PESSOAS nos gráficos não podem ser
 * escolhidas por gosto. Elas precisam ser distinguíveis por quem
 * tem daltonismo, e ter contraste suficiente nos dois temas.
 *
 * A primeira paleta que eu tinha escrito reprovou na validação:
 * duas cores liam como cinza e duas outras ficavam a ΔE 2,6 uma
 * da outra sob protanopia — na prática, idênticas. Estas aqui
 * passaram em todas as verificações contra as superfícies deste
 * app (#ffffff no claro, #161d24 no escuro):
 *
 *   separação sob daltonismo ... ΔE 9,1 claro / 8,4 escuro (mín. 8)
 *   separação visão normal ..... ΔE 19,6 claro / 19,3 escuro (mín. 15)
 *   contraste com a superfície .. tudo acima de 3:1 no escuro
 *
 * A ORDEM importa: ela é o mecanismo de segurança, não enfeite.
 * Trocar dois slots de lugar pode quebrar a separação. Cores
 * novas nunca são inventadas no fim da lista — a nona pessoa de
 * um grupo reaproveita a primeira cor, e a identidade fica por
 * conta do nome escrito ao lado.
 *
 * No modo claro, três cores (aqua, amarelo e magenta) ficam
 * abaixo de 3:1 de contraste. A regra para isso é mostrar sempre
 * o rótulo junto da cor — o que este app faz em todo lugar: nome
 * ao lado do avatar, nome ao lado da barra.
 * ===============================================================
 */

import { useEffect, useState } from 'react';

/** Paleta categórica — modo claro. A ordem é a validação. */
export const CATEGORICA_CLARA = [
  '#2a78d6', // azul
  '#eb6834', // laranja
  '#1baf7a', // água
  '#eda100', // amarelo
  '#e87ba4', // magenta
  '#008300', // verde
  '#4a3aa7', // violeta
  '#e34948', // vermelho
];

/**
 * As MESMAS oito cores, redegrauadas para a superfície escura.
 *
 * Não é uma paleta diferente nem um "clarear automático": cada
 * passo foi escolhido para a faixa de luminosidade do tema
 * escuro e validado como conjunto.
 */
export const CATEGORICA_ESCURA = [
  '#3987e5',
  '#d95926',
  '#199e70',
  '#c98500',
  '#d55181',
  '#008300',
  '#9085e9',
  '#e66767',
];

/** Cores oferecidas na hora de criar um perfil. */
export const CORES_DE_PERFIL = CATEGORICA_CLARA;

/** De qual slot é esta cor? -1 se for uma cor de fora da paleta. */
function slotDaCor(hex) {
  return CATEGORICA_CLARA.indexOf((hex ?? '').toLowerCase());
}

/**
 * A cor de um perfil no tema atual.
 *
 * O banco guarda um hex só — o do tema claro. Aqui ele é
 * traduzido para o degrau equivalente no escuro. Cor que não
 * pertence à paleta (um perfil antigo, um backup de outra versão)
 * passa direto, sem tradução.
 */
export function corDoPerfil(perfil, tema) {
  const hex = perfil?.avatar_cor ?? CATEGORICA_CLARA[0];
  if (tema !== 'escuro') return hex;

  const slot = slotDaCor(hex);
  return slot === -1 ? hex : CATEGORICA_ESCURA[slot];
}

/** A n-ésima cor da série, sem nunca inventar cor nova. */
export function corDaSerie(indice, tema) {
  const paleta = tema === 'escuro' ? CATEGORICA_ESCURA : CATEGORICA_CLARA;
  return paleta[indice % paleta.length];
}

/**
 * Texto branco ou preto sobre uma cor?
 *
 * Calcula a luminância relativa (fórmula do WCAG) e escolhe o que
 * tiver mais contraste. Sem isto, texto branco sobre o amarelo da
 * paleta ficaria ilegível.
 */
export function corDeTextoSobre(fundo) {
  const hex = (fundo ?? '#000000').replace('#', '');
  const canais = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

  const linear = canais.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const luminancia = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];

  // Contraste contra branco versus contra quase-preto.
  const contrasteComBranco = 1.05 / (luminancia + 0.05);
  const contrasteComPreto = (luminancia + 0.05) / 0.05;

  return contrasteComBranco >= contrasteComPreto ? '#ffffff' : '#0b0b0b';
}

/**
 * Cores da moldura dos gráficos (eixos, grade, texto).
 *
 * Recharts recebe cor como atributo SVG, e atributo não resolve
 * `var(--token)`. Por isso `useMoldura` lê os tokens já resolvidos
 * do CSS (o que acompanha o tema e a cor de destaque escolhidos).
 * Esta tabela é só a reserva, para quando o CSS não está lá
 * (nos testes, por exemplo).
 */
export const MOLDURA = {
  claro: {
    grade: '#e6ebf0',
    eixo: '#c2ced9',
    tintaSuave: '#5a6b7a',
    superficie: '#ffffff',
    // Espelha o token --destaque do CSS.
    destaque: '#0d7a56',
  },
  escuro: {
    grade: '#242e37',
    eixo: '#3d4a56',
    tintaSuave: '#99a7b4',
    superficie: '#161d24',
    destaque: '#3ddc97',
  },
};

/**
 * Chama `aoMudar` quando a aparência do documento muda: os
 * atributos que src/lib/aparencia.js põe no <html>, ou o tema do
 * sistema (para quando nenhum atributo foi posto).
 */
function observarAparencia(aoMudar) {
  const observador = new MutationObserver(aoMudar);
  observador.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-tema', 'data-base', 'data-destaque'],
  });

  const consulta = window.matchMedia('(prefers-color-scheme: dark)');
  consulta.addEventListener('change', aoMudar);

  return () => {
    observador.disconnect();
    consulta.removeEventListener('change', aoMudar);
  };
}

/**
 * Diz se o tema em uso é da família clara ou escura, e reage
 * quando muda. Preto conta como escuro; Sépia, como claro.
 */
export function useTemaAtual() {
  const [tema, setTema] = useState(lerTema);
  useEffect(() => observarAparencia(() => setTema(lerTema())), []);
  return tema;
}

function lerTema() {
  const base = document.documentElement.getAttribute('data-base');
  if (base === 'claro' || base === 'escuro') return base;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
}

/** As cores da moldura dos gráficos no tema e destaque em uso. */
export function useMoldura() {
  const [moldura, setMoldura] = useState(lerMoldura);
  useEffect(() => observarAparencia(() => setMoldura(lerMoldura())), []);
  return moldura;
}

function lerMoldura() {
  const reserva = MOLDURA[lerTema()];
  const estilo = getComputedStyle(document.documentElement);
  const token = (nome, padrao) => estilo.getPropertyValue(nome).trim() || padrao;

  return {
    grade: token('--borda', reserva.grade),
    eixo: token('--borda-forte', reserva.eixo),
    tintaSuave: token('--texto-suave', reserva.tintaSuave),
    superficie: token('--superficie', reserva.superficie),
    destaque: token('--destaque', reserva.destaque),
  };
}

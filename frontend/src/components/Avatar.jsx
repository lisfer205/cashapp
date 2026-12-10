/**
 * A foto da pessoa, ou, sem foto, um círculo com a inicial na cor
 * daquela pessoa.
 *
 * Serve para bater o olho e saber de quem é cada lançamento sem
 * precisar ler o nome.
 *
 * Dois cuidados que não são óbvios:
 *
 *   - a cor muda de degrau no tema escuro. É a mesma cor, ajustada
 *     para a superfície escura — não um clareamento automático
 *   - a letra é branca ou quase preta conforme o contraste. Texto
 *     branco sobre o amarelo da paleta seria ilegível
 */

import { corDeTextoSobre, corDoPerfil, useTemaAtual } from '../lib/paleta.js';

export default function Avatar({ perfil, tamanho = 'pequeno' }) {
  const tema = useTemaAtual();
  const inicial = (perfil?.nome ?? '?').trim().charAt(0).toUpperCase();
  const fundo = corDoPerfil(perfil, tema);

  if (perfil?.foto) {
    return (
      <img
        className={`avatar avatar--foto avatar--${tamanho}`}
        src={perfil.foto}
        alt=""
        aria-hidden="true"
        draggable={false}
      />
    );
  }

  return (
    <span
      className={`avatar avatar--${tamanho}`}
      style={{ background: fundo, color: corDeTextoSobre(fundo) }}
      // O nome aparece escrito ao lado em todo lugar em que o
      // avatar é usado, então para leitor de tela ele é decoração.
      aria-hidden="true"
    >
      {inicial}
    </span>
  );
}

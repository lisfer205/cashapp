/**
 * Folha de edição.
 *
 * No celular sobe de baixo, como um app nativo; no computador
 * vira uma janela centralizada. É onde acontece todo cadastro e
 * toda edição do app.
 *
 * Cuidados de acessibilidade que fazem diferença de verdade:
 *   - Esc fecha
 *   - clicar no fundo escuro fecha
 *   - o foco vai para dentro da folha ao abrir, e volta para o
 *     botão que a abriu ao fechar
 *   - a página atrás para de rolar (senão, no celular, o dedo
 *     rola o fundo em vez do formulário)
 */

import { useEffect, useRef } from 'react';
import Icone from './Icone.jsx';

export default function Folha({ titulo, aoFechar, children, rodape }) {
  const painel = useRef(null);
  const focoAnterior = useRef(null);

  useEffect(() => {
    focoAnterior.current = document.activeElement;

    // Trava a rolagem do fundo.
    const overflowOriginal = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Leva o foco para dentro: o primeiro campo, ou o painel.
    const primeiroCampo = painel.current?.querySelector(
      'input, select, textarea, button:not(.folha__fechar)',
    );
    (primeiroCampo ?? painel.current)?.focus();

    function aoTeclar(evento) {
      if (evento.key === 'Escape') {
        evento.stopPropagation();
        aoFechar();
      }
    }

    document.addEventListener('keydown', aoTeclar);

    return () => {
      document.removeEventListener('keydown', aoTeclar);
      document.body.style.overflow = overflowOriginal;
      // Devolve o foco para quem abriu.
      if (focoAnterior.current instanceof HTMLElement) focoAnterior.current.focus();
    };
  }, [aoFechar]);

  return (
    <div
      className="folha-fundo"
      // Só fecha quando o clique começou E terminou no fundo —
      // senão, arrastar de dentro para fora fecharia sem querer.
      onMouseDown={(evento) => {
        if (evento.target === evento.currentTarget) aoFechar();
      }}
    >
      <div
        className="folha"
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        tabIndex={-1}
        ref={painel}
      >
        <div className="folha__puxador" aria-hidden="true" />

        <div className="folha__cabecalho">
          <h2 className="folha__titulo">{titulo}</h2>
          <button type="button" className="folha__fechar" onClick={aoFechar} aria-label="Fechar">
            <Icone nome="fechar" tamanho={18} />
          </button>
        </div>

        {children}

        {rodape && <div style={{ marginTop: 20 }}>{rodape}</div>}
      </div>
    </div>
  );
}

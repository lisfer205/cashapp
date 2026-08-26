/**
 * Campo de dinheiro.
 *
 * Aceita as formas que aparecem de verdade num teclado — "45,90",
 * "45.90", "1.234,56", "R$ 20" — e entrega centavos inteiros para
 * quem usa o componente.
 *
 * Detalhes que importam no celular:
 *   - inputMode="decimal" abre o teclado numérico
 *   - o texto continua sendo o que a pessoa digitou enquanto ela
 *     digita; só ao sair do campo é que ele se reformata. Formatar
 *     a cada tecla faz o cursor pular e é enlouquecedor
 */

import { useEffect, useState } from 'react';

import { analisarValor, formatar } from '../lib/dinheiro.js';
import { simboloDaMoeda } from '../lib/formato.js';
import Campo from './Campo.jsx';

export default function CampoValor({
  id,
  rotulo,
  dica,
  erro,
  valor,
  aoMudar,
  moeda = 'BRL',
  autoFocus = false,
  desabilitado = false,
  placeholder = '0,00',
}) {
  const [texto, setTexto] = useState(() =>
    typeof valor === 'number' ? formatar(valor, { comSimbolo: false }) : '',
  );

  // Se o valor vier de fora (ao abrir a folha para editar), o
  // texto acompanha — mas nunca enquanto a pessoa está digitando.
  const [emEdicao, setEmEdicao] = useState(false);

  useEffect(() => {
    if (emEdicao) return;
    setTexto(typeof valor === 'number' ? formatar(valor, { comSimbolo: false }) : '');
  }, [valor, emEdicao]);

  function digitou(evento) {
    const novo = evento.target.value;
    setTexto(novo);
    aoMudar(analisarValor(novo));
  }

  function saiu() {
    setEmEdicao(false);
    const centavos = analisarValor(texto);
    setTexto(centavos === null ? '' : formatar(centavos, { comSimbolo: false }));
  }

  return (
    <Campo id={id} rotulo={rotulo} dica={dica} erro={erro}>
      <div style={{ position: 'relative' }}>
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: 13,
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--texto-suave)',
            fontSize: 15,
            pointerEvents: 'none',
          }}
        >
          {simboloDaMoeda(moeda)}
        </span>

        <input
          id={id}
          className="entrada"
          style={{ paddingLeft: 46, fontVariantNumeric: 'tabular-nums' }}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={texto}
          placeholder={placeholder}
          onChange={digitou}
          onFocus={() => setEmEdicao(true)}
          onBlur={saiu}
          autoFocus={autoFocus}
          disabled={desabilitado}
        />
      </div>
    </Campo>
  );
}

/**
 * Caixa de aviso ou de erro.
 *
 * Erros usam role="alert" para que leitores de tela anunciem a
 * mensagem assim que ela aparece — quem nao enxerga a tela nao
 * pode simplesmente "notar" que surgiu uma caixa vermelha.
 */

import Icone from './Icone.jsx';

export default function Aviso({ tipo = 'informacao', children }) {
  const ehErro = tipo === 'erro';

  return (
    <div className={`aviso aviso--${tipo}`} role={ehErro ? 'alert' : undefined}>
      <span className="aviso__icone" aria-hidden="true">
        <Icone nome={ehErro ? 'alerta' : 'informacao'} tamanho={18} />
      </span>
      <div>{children}</div>
    </div>
  );
}

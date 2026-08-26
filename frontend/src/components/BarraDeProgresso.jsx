/**
 * Barra de progresso com rótulo e cor por situação.
 *
 * Usada no limite de gastos, nas metas e no limite do cartão.
 * A cor sai do nível calculado em lib/limites.js — verde até 70%,
 * amarelo até 90%, vermelho depois disso.
 */

const TOM_POR_NIVEL = {
  tranquilo: 'sucesso',
  atencao: 'alerta',
  critico: 'perigo',
  estourado: 'perigo',
};

export default function BarraDeProgresso({
  rotulo,
  valor,
  percentual,
  nivel,
  tom,
  rodapeEsquerda,
  rodapeDireita,
}) {
  const tomFinal = tom ?? TOM_POR_NIVEL[nivel] ?? 'destaque';
  const largura = Math.max(0, Math.min(percentual ?? 0, 100));

  return (
    <div className="barra">
      {(rotulo || valor) && (
        <div className="barra__topo">
          {rotulo && <span className="barra__rotulo">{rotulo}</span>}
          {valor && <span className="barra__valor">{valor}</span>}
        </div>
      )}

      <div
        className="barra__trilho"
        role="progressbar"
        aria-valuenow={Math.round(largura)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={rotulo}
      >
        <div
          className={`barra__preenchimento barra__preenchimento--${tomFinal}`}
          style={{ width: `${largura}%` }}
        />
      </div>

      {(rodapeEsquerda || rodapeDireita) && (
        <div className="barra__rodape">
          <span>{rodapeEsquerda}</span>
          <span>{rodapeDireita}</span>
        </div>
      )}
    </div>
  );
}

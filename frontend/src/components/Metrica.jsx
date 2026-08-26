/**
 * Número grande com rótulo. Os quatro do topo dos resumos.
 */
export default function Metrica({ rotulo, valor, detalhe, tom }) {
  const classeDoValor =
    tom === 'positivo'
      ? 'metrica__valor metrica__valor--positivo'
      : tom === 'negativo'
        ? 'metrica__valor metrica__valor--negativo'
        : 'metrica__valor';

  return (
    <div className="metrica">
      <div className="metrica__rotulo">{rotulo}</div>
      <div className={classeDoValor}>{valor}</div>
      {detalhe && <div className="metrica__detalhe">{detalhe}</div>}
    </div>
  );
}

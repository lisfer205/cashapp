/**
 * Rótulo + campo + dica, no mesmo espaçamento em todo o app.
 *
 * Existe para o `htmlFor` do rótulo nunca ficar solto: um rótulo
 * desconectado do campo faz o leitor de tela anunciar "caixa de
 * texto, sem nome", e faz o toque no rótulo não focar o campo.
 */
export default function Campo({ id, rotulo, dica, erro, children }) {
  return (
    <div className="campo">
      {rotulo && (
        <label className="campo__rotulo" htmlFor={id}>
          {rotulo}
        </label>
      )}

      {children}

      {erro ? (
        <span className="campo__dica" style={{ color: 'var(--perigo)' }} role="alert">
          {erro}
        </span>
      ) : (
        dica && <span className="campo__dica">{dica}</span>
      )}
    </div>
  );
}

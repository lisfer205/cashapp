/**
 * Circulo com a inicial do perfil, na cor escolhida por ele.
 *
 * Serve para bater o olho e saber de quem e cada lancamento sem
 * precisar ler o nome.
 */
export default function Avatar({ perfil, tamanho = 'pequeno' }) {
  const inicial = (perfil?.nome ?? '?').trim().charAt(0).toUpperCase();

  return (
    <span
      className={`avatar avatar--${tamanho}`}
      style={{ background: perfil?.avatar_cor ?? 'var(--destaque)' }}
      // O nome ja aparece escrito ao lado em todo lugar que usamos
      // o avatar, entao para leitor de tela ele e decoracao.
      aria-hidden="true"
    >
      {inicial}
    </span>
  );
}

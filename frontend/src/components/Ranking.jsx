/**
 * Lista ordenada com barras proporcionais.
 *
 * A forma certa para "onde foi parar o dinheiro": o trabalho do
 * leitor é comparar tamanhos, e barra ordenada faz isso melhor do
 * que qualquer pizza — ainda mais com dezesseis categorias, onde
 * uma pizza vira um mosaico ilegível.
 *
 * Uma cor só para todas as barras, de propósito. Pintar cada uma
 * de um tom diferente gastaria o canal de cor repetindo o que o
 * comprimento já diz, e a partir de sete tons as cores vizinhas
 * deixam de ser distinguíveis.
 *
 * A exceção é quando as linhas são PESSOAS: aí a cor carrega
 * identidade de verdade, e vem da paleta validada — por isso
 * `cor` pode vir preenchida item a item.
 *
 * Cada linha traz nome, valor e percentual escritos. Isso torna a
 * lista a própria "visão de tabela": nenhum número depende de
 * passar o mouse para ser lido.
 */

import Icone from './Icone.jsx';

export default function Ranking({ itens, total, formatarValor, vazio }) {
  if (itens.length === 0) {
    return <p className="campo__dica">{vazio ?? 'Nada neste período.'}</p>;
  }

  // A barra é proporcional ao MAIOR item, não ao total: com muitas
  // categorias pequenas, proporção ao total deixaria quase todas
  // invisíveis.
  const maior = Math.max(...itens.map((i) => i.valor), 1);

  return (
    <div className="ranking">
      {itens.map((item) => (
        <div className="ranking__linha" key={item.chave}>
          <div className="ranking__topo">
            <span className="ranking__nome">
              {item.icone && (
                <Icone nome={item.icone} tamanho={16} cor={item.corDoIcone} className="ranking__icone" />
              )}
              {item.nome}
            </span>
            <span className="ranking__valor">{formatarValor(item.valor)}</span>
            <span className="ranking__percentual">
              {total > 0 ? `${Math.round((item.valor / total) * 100)}%` : '—'}
            </span>
          </div>

          {item.detalhe && <div className="ranking__detalhe">{item.detalhe}</div>}

          <div className="ranking__trilho">
            <div
              className="ranking__marca"
              style={{
                width: `${Math.max((item.valor / maior) * 100, 1.5)}%`,
                ...(item.cor ? { background: item.cor } : {}),
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

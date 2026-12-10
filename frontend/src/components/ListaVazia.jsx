/**
 * O que aparece quando ainda não há nada.
 *
 * Nunca só "nenhum registro": um estado vazio bom explica o que
 * aquela tela faz e como colocar o primeiro item lá.
 */

import Icone from './Icone.jsx';

export default function ListaVazia({ icone = 'lista', titulo, texto, acao }) {
  return (
    <div className="vazio">
      <div className="vazio__icone" aria-hidden="true">
        <Icone nome={icone} tamanho={36} traco={1.6} />
      </div>
      <div className="vazio__titulo">{titulo}</div>
      {texto && <p className="vazio__texto">{texto}</p>}
      {acao && <div style={{ marginTop: 18 }}>{acao}</div>}
    </div>
  );
}

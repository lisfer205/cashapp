/**
 * Porteiro das telas restritas.
 *
 * O item já não aparece no menu, mas o endereço continua
 * existindo — e alguém pode chegar nele por um link antigo, pelo
 * histórico do navegador ou digitando na barra. Em vez de uma
 * tela quebrada ou vazia, mostra o que aconteceu.
 *
 * Isto é cortesia, não tranca: quem barra de verdade é o
 * servidor, que nem manda os dados dessas áreas para quem não
 * pode vê-los.
 */

import { Link } from 'react-router-dom';

import { podeFazer, useDados } from '../store/dados.js';
import ListaVazia from './ListaVazia.jsx';

export default function ExigePermissao({ chave, children }) {
  const estado = useDados();

  if (podeFazer(estado, chave)) return children;

  return (
    <ListaVazia
      icone="cadeado"
      titulo="Você não tem acesso a esta área"
      texto="Peça a quem administra o grupo para liberar, se precisar."
      acao={
        <Link to="/" className="botao botao--destaque" style={{ textDecoration: 'none' }}>
          Voltar ao início
        </Link>
      }
    />
  );
}

import { Link } from 'react-router-dom';

import ListaVazia from '../components/ListaVazia.jsx';

export default function NaoEncontrada() {
  return (
    <ListaVazia
      icone="bussola"
      titulo="Página não encontrada"
      texto="O endereço que você tentou abrir não existe neste app."
      acao={
        <Link to="/" className="botao botao--destaque" style={{ textDecoration: 'none' }}>
          Voltar ao início
        </Link>
      }
    />
  );
}

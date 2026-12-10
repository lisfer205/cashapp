/**
 * Cabeçalho de tela: título, subtítulo e ações à direita.
 *
 * O <h1> fica aqui, e é único por tela — a estrutura de títulos é
 * como quem navega por leitor de tela se localiza.
 */

import { useNavigate } from 'react-router-dom';
import Icone from './Icone.jsx';

export default function TelaCabecalho({ titulo, subtitulo, acoes, voltarPara }) {
  const navegar = useNavigate();

  return (
    <header className="tela-cabecalho">
      {voltarPara && (
        <button
          type="button"
          className="botao"
          style={{ width: 40, padding: 0 }}
          onClick={() => navegar(voltarPara)}
          aria-label="Voltar"
        >
          <Icone nome="voltar" tamanho={18} />
        </button>
      )}

      <div className="tela-cabecalho__texto">
        <h1 className="tela-cabecalho__titulo">{titulo}</h1>
        {subtitulo && <div className="tela-cabecalho__subtitulo">{subtitulo}</div>}
      </div>

      {acoes && <div className="tela-cabecalho__acoes">{acoes}</div>}
    </header>
  );
}

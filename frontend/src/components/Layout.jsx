/**
 * Esqueleto de todas as telas depois do login.
 *
 * O botão de novo lançamento fica aqui, e não em cada tela, por
 * um motivo do briefing: registrar um gasto tem que caber em três
 * toques, de onde quer que a pessoa esteja. Ele acompanha o app
 * inteiro.
 */

import { useState } from 'react';
import { Outlet } from 'react-router-dom';

import FolhaDeLancamento from './FolhaDeLancamento.jsx';
import { AvisoDeAtualizacao, AvisosDeEnvio, SeloDeEnvio } from './IndicadorDeEnvio.jsx';
import NavegacaoInferior from './NavegacaoInferior.jsx';

export default function Layout() {
  const [lancando, setLancando] = useState(false);

  return (
    <div className="app">
      <NavegacaoInferior />

      <main className="app__conteudo">
        <AvisoDeAtualizacao />
        <AvisosDeEnvio />
        <Outlet />
      </main>

      <SeloDeEnvio />

      <button type="button" className="fab" onClick={() => setLancando(true)}>
        <span className="fab__mais" aria-hidden="true">
          +
        </span>
        Lançar
      </button>

      {lancando && <FolhaDeLancamento aoFechar={() => setLancando(false)} />}
    </div>
  );
}

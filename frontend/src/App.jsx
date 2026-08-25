/**
 * ===============================================================
 * Raiz da aplicacao
 *
 * Decide qual tela mostrar a partir do estado da sessao. Ainda
 * nao usa React Router: enquanto so existem tres telas mutuamente
 * exclusivas (cadastro, entrada, dentro), rotas seriam cerimonia
 * sem beneficio. Elas entram na Fase 4, quando o app passa a ter
 * navegacao de verdade.
 * ===============================================================
 */

import { useEffect } from 'react';

import Aviso from './components/Aviso.jsx';
import BotaoTema from './components/BotaoTema.jsx';
import Entrar from './pages/Entrar.jsx';
import Inicio from './pages/Inicio.jsx';
import PrimeiroAcesso from './pages/PrimeiroAcesso.jsx';
import { useSessao } from './store/sessao.js';

export default function App() {
  const { estado, erro, iniciar } = useSessao();

  // Pergunta ao servidor quem somos assim que o app abre. E o que
  // faz a sessao sobreviver ao F5.
  useEffect(() => {
    iniciar();
  }, [iniciar]);

  if (estado === 'carregando') {
    return (
      <div className="tela-central">
        <div className="tela-central__conteudo" style={{ textAlign: 'center' }}>
          <img src="/icone.svg" alt="" style={{ width: 48, margin: '0 auto 16px' }} />
          <p className="texto-suave">Carregando…</p>
        </div>
      </div>
    );
  }

  if (estado === 'falha') {
    return (
      <div className="tela-central">
        <div className="tela-central__conteudo">
          <div className="cartao">
            <div className="cartao__titulo">Sem conexão com o servidor</div>
            <Aviso tipo="erro">{erro}</Aviso>
            <p className="campo__dica" style={{ marginTop: '14px' }}>
              Confira se a janela do terminal onde você rodou <code>npm run dev</code> continua
              aberta.
            </p>
            <button
              type="button"
              className="botao botao--destaque"
              style={{ marginTop: '14px' }}
              onClick={iniciar}
            >
              Tentar de novo
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (estado === 'logado') {
    return <Inicio />;
  }

  // Cadastro e entrada sao telas centralizadas, sem cabecalho
  // proprio — por isso o botao de tema fica flutuando no canto.
  return (
    <>
      <BotaoTema flutuante />
      {estado === 'primeiro-acesso' ? <PrimeiroAcesso /> : <Entrar />}
    </>
  );
}

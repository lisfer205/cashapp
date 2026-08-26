/**
 * ===============================================================
 * Raiz da aplicação
 *
 * Três camadas, nesta ordem:
 *
 *   1. sessão   quem é você? (ou: precisa cadastrar / entrar)
 *   2. dados    carrega tudo do grupo numa chamada
 *   3. rotas    as telas em si
 *
 * Cada camada só monta depois que a anterior resolveu, o que
 * evita telas piscando com dado pela metade.
 * ===============================================================
 */

import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';

import Aviso from './components/Aviso.jsx';
import BotaoTema from './components/BotaoTema.jsx';
import ExigePermissao from './components/ExigePermissao.jsx';
import Layout from './components/Layout.jsx';
import Cartoes from './pages/Cartoes.jsx';
import Configuracoes from './pages/Configuracoes.jsx';
import Emprestimos from './pages/Emprestimos.jsx';
import Entrar from './pages/Entrar.jsx';
import Inicio from './pages/Inicio.jsx';
import Lancamentos from './pages/Lancamentos.jsx';
import Mais from './pages/Mais.jsx';
import Metas from './pages/Metas.jsx';
import NaoEncontrada from './pages/NaoEncontrada.jsx';
import PrimeiroAcesso from './pages/PrimeiroAcesso.jsx';
import Resumos from './pages/Resumos.jsx';
import { useDados } from './store/dados.js';
import { useSessao } from './store/sessao.js';

/**
 * Patrimônio é a única tela que usa a biblioteca de gráficos, e
 * ela sozinha responde por cerca de dois terços do JavaScript do
 * app. Carregada sob demanda, quem só quer lançar um gasto não
 * baixa nada disso — o que importa bastante no 4G do celular.
 */
const Patrimonio = lazy(() => import('./pages/Patrimonio.jsx'));

export default function App() {
  const { estado, erro, iniciar } = useSessao();

  useEffect(() => {
    iniciar();
  }, [iniciar]);

  if (estado === 'carregando') {
    return <Carregando mensagem="Carregando…" />;
  }

  if (estado === 'falha') {
    return (
      <div className="tela-central">
        <div className="tela-central__conteudo">
          <div className="cartao">
            <div className="cartao__titulo">Sem conexão com o servidor</div>
            <Aviso tipo="erro">{erro}</Aviso>
            <p className="campo__dica" style={{ marginTop: 14 }}>
              Confira se a janela do terminal onde você rodou <code>npm run dev</code> continua
              aberta.
            </p>
            <button
              type="button"
              className="botao botao--destaque"
              style={{ marginTop: 14 }}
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
    return <ComDados />;
  }

  return (
    <>
      <BotaoTema flutuante />
      {estado === 'primeiro-acesso' ? <PrimeiroAcesso /> : <Entrar />}
    </>
  );
}

/** Carrega os dados do grupo antes de montar as telas. */
function ComDados() {
  const { carregado, erro, carregar } = useDados();

  useEffect(() => {
    carregar().catch(() => {
      // O erro já ficou guardado na store; a tela abaixo mostra.
    });
  }, [carregar]);

  if (!carregado) {
    if (erro) {
      return (
        <div className="tela-central">
          <div className="tela-central__conteudo">
            <div className="cartao">
              <div className="cartao__titulo">Não foi possível carregar</div>
              <Aviso tipo="erro">{erro}</Aviso>
              <button
                type="button"
                className="botao botao--destaque"
                style={{ marginTop: 14 }}
                onClick={() => carregar()}
              >
                Tentar de novo
              </button>
            </div>
          </div>
        </div>
      );
    }

    return <Carregando mensagem="Carregando suas finanças…" />;
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Inicio />} />
          <Route path="lancamentos" element={<Lancamentos />} />
          <Route path="resumos" element={<Resumos />} />
          <Route path="metas" element={<Metas />} />
          <Route path="mais" element={<Mais />} />
          <Route path="cartoes" element={<Cartoes />} />
          <Route
            path="patrimonio"
            element={
              <ExigePermissao chave="ver_patrimonio">
                <Suspense fallback={<Carregando mensagem="Carregando gráficos…" />}>
                  <Patrimonio />
                </Suspense>
              </ExigePermissao>
            }
          />
          <Route
            path="emprestimos"
            element={
              <ExigePermissao chave="ver_emprestimos">
                <Emprestimos />
              </ExigePermissao>
            }
          />
          <Route path="configuracoes" element={<Configuracoes />} />
          <Route path="*" element={<NaoEncontrada />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

function Carregando({ mensagem }) {
  return (
    <div className="tela-central">
      <div className="tela-central__conteudo" style={{ textAlign: 'center' }}>
        <img src="/icone.svg" alt="" style={{ width: 48, margin: '0 auto 16px' }} />
        <p className="texto-suave">{mensagem}</p>
      </div>
    </div>
  );
}

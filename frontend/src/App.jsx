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

import { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';

import Aviso from './components/Aviso.jsx';
import BotaoTema from './components/BotaoTema.jsx';
import ExigePermissao from './components/ExigePermissao.jsx';
import Layout from './components/Layout.jsx';
import Cartoes from './pages/Cartoes.jsx';
import Configuracoes from './pages/Configuracoes.jsx';
import Emprestimos from './pages/Emprestimos.jsx';
import BoasVindas from './pages/BoasVindas.jsx';
import ConfirmarConvite from './pages/ConfirmarConvite.jsx';
import GuardarChave from './pages/GuardarChave.jsx';
import Inicio from './pages/Inicio.jsx';
import Lancamentos from './pages/Lancamentos.jsx';
import Mais from './pages/Mais.jsx';
import Metas from './pages/Metas.jsx';
import NaoEncontrada from './pages/NaoEncontrada.jsx';
import Resumos from './pages/Resumos.jsx';
import { useAparencia } from './store/aparencia.js';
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
    return <Falha erro={erro} aoTentarDeNovo={iniciar} />;
  }

  if (estado === 'logado') {
    return <ComDados />;
  }

  return (
    <>
      <BotaoTema flutuante />
      {estado === 'guardar-chave' && <GuardarChave />}
      {estado === 'convite' && <ConfirmarConvite />}
      {estado === 'boas-vindas' && <BoasVindas />}
    </>
  );
}

/**
 * Nao deu para abrir os dados.
 *
 * O caso comum e falta de internet: "Tentar de novo" resolve. O
 * outro e a chave de acesso do GitHub ter sido trocada ou
 * revogada: ai so um convite novo resolve, e a pessoa precisa de
 * uma saida desta tela para colar esse convite.
 */
function Falha({ erro, aoTentarDeNovo }) {
  const { desconectar } = useSessao();
  const [confirmando, setConfirmando] = useState(false);

  return (
    <div className="tela-central">
      <div className="tela-central__conteudo">
        <div className="cartao">
          <div className="cartao__titulo">Não foi possível abrir os dados</div>
          <Aviso tipo="erro">{erro}</Aviso>
          <p className="campo__dica" style={{ marginTop: 14 }}>
            Os dados ficam no GitHub. Confira a internet e tente de novo.
          </p>
          <button
            type="button"
            className="botao botao--destaque"
            style={{ marginTop: 14, width: '100%' }}
            onClick={aoTentarDeNovo}
          >
            Tentar de novo
          </button>

          {confirmando ? (
            <div style={{ marginTop: 18 }}>
              <Aviso tipo="informacao">
                Este aparelho sai do grupo, e você entra de novo com o convite novo. Quem
                administra e criou uma chave de acesso nova entra por “Recuperar acesso com a
                chave”. O que estava esperando envio continua guardado aqui e sai quando você
                voltar para o mesmo grupo.
              </Aviso>
              <div className="linha-botoes" style={{ marginTop: 12 }}>
                <button type="button" className="botao" onClick={desconectar}>
                  Continuar
                </button>
                <button
                  type="button"
                  className="botao botao--fantasma"
                  onClick={() => setConfirmando(false)}
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="botao botao--fantasma"
              style={{ marginTop: 8, width: '100%' }}
              onClick={() => setConfirmando(true)}
            >
              Tenho um convite novo ou uma chave de acesso nova
            </button>
          )}
        </div>
      </div>
    </div>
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

  // As cores escolhidas no perfil (talvez em outro aparelho) valem
  // aqui também. Depende dos dois campos, não do objeto: cada
  // recarga traz um objeto novo com o mesmo conteúdo.
  const modoDoPerfil = useDados((s) => s.perfil?.aparencia?.modo);
  const destaqueDoPerfil = useDados((s) => s.perfil?.aparencia?.destaque);
  useEffect(() => {
    if (!modoDoPerfil) return;
    useAparencia.getState().sincronizar({ modo: modoDoPerfil, destaque: destaqueDoPerfil });
  }, [modoDoPerfil, destaqueDoPerfil]);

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
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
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
        <img src={`${import.meta.env.BASE_URL}icone.svg`} alt="" style={{ width: 48, margin: '0 auto 16px' }} />
        <p className="texto-suave">{mensagem}</p>
      </div>
    </div>
  );
}

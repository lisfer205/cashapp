/**
 * ===============================================================
 * Tela provisoria da Fase 1
 *
 * Existe para provar tres coisas de uma vez:
 *   1. o React esta rodando
 *   2. o tema claro/escuro funciona e fica salvo
 *   3. o frontend consegue falar com a API pela mesma origem
 *      (o teste que realmente importa, porque e disso que as
 *       passkeys vao depender na Fase 2)
 *
 * Nas fases seguintes ela e substituida pelas telas de verdade.
 * ===============================================================
 */

import { useCallback, useEffect, useState } from 'react';

/** Descobre qual tema esta valendo agora. */
function lerTemaAtual() {
  const escolhido = document.documentElement.getAttribute('data-tema');
  if (escolhido === 'claro' || escolhido === 'escuro') return escolhido;
  // Nenhuma escolha salva: seguimos o sistema operacional.
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
}

/** Formata a data/hora que a API devolveu, no fuso do aparelho. */
function formatarHorario(iso) {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'medium',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function App() {
  const [tema, setTema] = useState(lerTemaAtual);
  const [saude, setSaude] = useState({ estado: 'carregando' });

  // Aplica e memoriza a escolha de tema.
  useEffect(() => {
    document.documentElement.setAttribute('data-tema', tema);
    try {
      localStorage.setItem('cashapp:tema', tema);
    } catch {
      // Sem localStorage o tema simplesmente nao persiste. Segue o jogo.
    }
  }, [tema]);

  // Consulta a API.
  const consultarApi = useCallback((sinal) => {
    setSaude({ estado: 'carregando' });

    fetch('/api/saude', { signal: sinal })
      .then((resposta) => {
        if (!resposta.ok) throw new Error(`A API respondeu ${resposta.status}`);
        return resposta.json();
      })
      .then((dados) => setSaude({ estado: 'ok', dados }))
      .catch((erro) => {
        if (erro.name === 'AbortError') return;
        setSaude({ estado: 'erro', mensagem: erro.message });
      });
  }, []);

  useEffect(() => {
    const controle = new AbortController();
    consultarApi(controle.signal);
    return () => controle.abort();
  }, [consultarApi]);

  return (
    <div className="pagina">
      <header className="cabecalho">
        <div className="cabecalho__marca">
          <img className="cabecalho__icone" src="/icone.svg" alt="" />
          <span className="cabecalho__nome">Cashapp</span>
        </div>

        <button
          type="button"
          className="botao"
          onClick={() => setTema(tema === 'escuro' ? 'claro' : 'escuro')}
          aria-label={`Mudar para o tema ${tema === 'escuro' ? 'claro' : 'escuro'}`}
        >
          {tema === 'escuro' ? '☀️ Claro' : '🌙 Escuro'}
        </button>
      </header>

      <main>
        <div className="cartao">
          <h1 style={{ fontSize: '26px', marginBottom: '8px' }}>Olá! 👋</h1>
          <p className="texto-suave">
            O esqueleto do Cashapp está de pé. A partir daqui construímos a autenticação por
            passkey, os cálculos e as telas de verdade.
          </p>
        </div>

        <div className="cartao">
          <div className="cartao__titulo">Conexão com a API</div>
          <EstadoDaApi saude={saude} />

          {saude.estado === 'ok' && (
            <dl className="detalhes">
              <dt>Versão</dt>
              <dd>{saude.dados.versao}</dd>

              <dt>Ambiente</dt>
              <dd>{saude.dados.ambiente}</dd>

              <dt>Fuso horário</dt>
              <dd>{saude.dados.fusoHorario}</dd>

              <dt>Horário do servidor</dt>
              <dd>{formatarHorario(saude.dados.horario)}</dd>

              <dt>Chave mestra</dt>
              <dd>{saude.dados.chaveMestraConfigurada ? 'configurada' : 'ainda não'}</dd>
            </dl>
          )}

          {saude.estado === 'erro' && (
            <>
              <p className="texto-suave" style={{ fontSize: '14px', marginTop: '12px' }}>
                O site carregou, mas não conseguiu falar com a API. Normalmente é porque ela não
                está rodando. Verifique se o terminal onde você deu <code>npm run dev</code>{' '}
                continua aberto.
              </p>
              <button
                type="button"
                className="botao botao--destaque"
                style={{ marginTop: '14px' }}
                onClick={() => consultarApi()}
              >
                Tentar de novo
              </button>
            </>
          )}
        </div>

        <div className="cartao">
          <div className="cartao__titulo">Andamento do projeto</div>
          <ol className="etapas">
            <Etapa feito>Fase 0 — Preparação do ambiente</Etapa>
            <Etapa feito>Fase 1 — Esqueleto</Etapa>
            <Etapa>Fase 2 — Backend e login por passkey</Etapa>
            <Etapa>Fase 3 — Cálculos e testes</Etapa>
            <Etapa>Fase 4 — Telas do aplicativo</Etapa>
            <Etapa>Fase 5 — Instalável como app (PWA)</Etapa>
            <Etapa>Fase 6 — APK Android</Etapa>
            <Etapa>Fase 7 — Documentação final</Etapa>
          </ol>
        </div>
      </main>

      <footer className="rodape">
        Seus dados ficam no seu servidor. Nenhuma conexão com serviços de terceiros.
      </footer>
    </div>
  );
}

/** Bolinha colorida + texto descrevendo o estado da API. */
function EstadoDaApi({ saude }) {
  if (saude.estado === 'carregando') {
    return (
      <span className="selo selo--carregando">
        <span className="selo__ponto" />
        Conectando…
      </span>
    );
  }

  if (saude.estado === 'erro') {
    return (
      <span className="selo selo--erro">
        <span className="selo__ponto" />
        Sem resposta — {saude.mensagem}
      </span>
    );
  }

  return (
    <span className="selo selo--ok">
      <span className="selo__ponto" />
      Conectado
    </span>
  );
}

/** Item da lista de fases. */
function Etapa({ feito = false, children }) {
  return (
    <li>
      <span className={`etapas__marca ${feito ? 'etapas__marca--feito' : 'etapas__marca--proximo'}`}>
        {feito ? '✓' : ''}
      </span>
      <span className={feito ? undefined : 'texto-suave'}>{children}</span>
    </li>
  );
}

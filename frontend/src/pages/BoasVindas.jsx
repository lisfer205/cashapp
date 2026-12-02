/**
 * ===============================================================
 * Boas-vindas
 *
 * A tela de um aparelho que ainda nao pertence a nenhum grupo.
 * Tres caminhos, do mais comum ao mais raro:
 *
 *   - "Tenho um convite": quase todo mundo chega por aqui, mas
 *     normalmente nem ve esta tela -- tocar no link do convite ja
 *     abre direto a confirmacao. Colar o link e para quando o link
 *     nao abre no navegador certo.
 *   - "Criar um grupo": uma vez na vida, por quem administra.
 *   - "Recuperar acesso": quando todos os aparelhos se perderam e
 *     sobrou a chave guardada.
 * ===============================================================
 */

import { useState } from 'react';

import Aviso from '../components/Aviso.jsx';
import Campo from '../components/Campo.jsx';
import { lerConvite, montarCredenciais } from '../servidor/acesso.js';
import { modoSimulado, zerarGitHubSimulado } from '../servidor/conectar.js';
import { useSessao } from '../store/sessao.js';

const MOEDAS = [
  { codigo: 'BRL', rotulo: 'Real (R$)' },
  { codigo: 'USD', rotulo: 'Dólar (US$)' },
  { codigo: 'EUR', rotulo: 'Euro (€)' },
];

export default function BoasVindas() {
  const { erro, limparErro } = useSessao();
  const [passo, setPasso] = useState('inicio');

  function ir(proximo) {
    limparErro();
    setPasso(proximo);
  }

  return (
    <div className="tela-central">
      <div className="tela-central__conteudo">
        <div className="marca-grande">
          <img src={`${import.meta.env.BASE_URL}icone.svg`} alt="" />
          <h1>Cashapp</h1>
          <p>As finanças da família, guardadas num cofre só de vocês.</p>
        </div>

        {modoSimulado() && <AvisoDeTeste />}

        <div className="cartao">
          {passo === 'inicio' && (
            <div className="formulario">
              {erro && <Aviso tipo="erro">{erro}</Aviso>}

              <button
                type="button"
                className="botao botao--destaque botao--grande"
                onClick={() => ir('convite')}
              >
                Tenho um convite
              </button>
              <button type="button" className="botao botao--grande" onClick={() => ir('criar')}>
                Criar um grupo novo
              </button>
              <button type="button" className="botao botao--fantasma" onClick={() => ir('recuperar')}>
                Recuperar acesso com a chave
              </button>

              <p className="campo__dica">
                Alguém da família já usa o Cashapp? Peça a essa pessoa um convite: é um link que
                ela gera em Configurações → Pessoas.
              </p>
            </div>
          )}

          {passo === 'convite' && <ColarConvite aoVoltar={() => ir('inicio')} />}
          {passo === 'criar' && <CriarGrupo aoVoltar={() => ir('inicio')} />}
          {passo === 'recuperar' && <Recuperar aoVoltar={() => ir('inicio')} />}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------
// Tenho um convite
// ---------------------------------------------------------------

function ColarConvite({ aoVoltar }) {
  const { analisarConvite, ocupado, erro } = useSessao();
  const [texto, setTexto] = useState('');
  const [invalido, setInvalido] = useState(false);

  function enviar(evento) {
    evento.preventDefault();
    const convite = lerConvite(texto);
    setInvalido(!convite);
    if (convite) analisarConvite(convite);
  }

  return (
    <form className="formulario" onSubmit={enviar}>
      <Campo
        id="link-convite"
        rotulo="Link do convite"
        dica="Cole aqui o link inteiro que você recebeu."
        erro={invalido ? 'Isto não parece um convite do Cashapp. Confira se copiou o link inteiro.' : null}
      >
        <textarea
          id="link-convite"
          className="entrada"
          rows={3}
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setInvalido(false);
          }}
          placeholder="https://…#convite=…"
          autoComplete="off"
          spellCheck={false}
          autoFocus
          required
        />
      </Campo>

      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      <button
        type="submit"
        className="botao botao--destaque botao--grande"
        disabled={ocupado || texto.trim().length === 0}
      >
        {ocupado ? <Ocupado texto="Abrindo o grupo…" /> : 'Continuar'}
      </button>
      <button type="button" className="botao botao--fantasma" onClick={aoVoltar}>
        Voltar
      </button>
    </form>
  );
}

// ---------------------------------------------------------------
// Criar um grupo
// ---------------------------------------------------------------

function CriarGrupo({ aoVoltar }) {
  const { criarGrupo, ocupado, erro, coresDisponiveis } = useSessao();
  const simulado = modoSimulado();

  const [repositorio, setRepositorio] = useState('');
  const [token, setToken] = useState('');
  const [nomeGrupo, setNomeGrupo] = useState('');
  const [nomePerfil, setNomePerfil] = useState('');
  const [moeda, setMoeda] = useState('BRL');
  const [cor, setCor] = useState(coresDisponiveis[0]);

  const camposDoGitHub = simulado || (repositorio.trim() && token.trim());
  const podeEnviar =
    camposDoGitHub && nomeGrupo.trim().length >= 2 && nomePerfil.trim().length >= 2 && !ocupado;

  function enviar(evento) {
    evento.preventDefault();
    criarGrupo({
      repositorio: repositorio.trim(),
      token: token.trim(),
      nomeGrupo: nomeGrupo.trim(),
      nomePerfil: nomePerfil.trim(),
      moeda,
      cor,
    });
  }

  return (
    <form className="formulario" onSubmit={enviar}>
      {!simulado && (
        <>
          <ComoPrepararOGitHub />

          <Campo
            id="repositorio"
            rotulo="Repositório"
            dica="O endereço do repositório privado que você criou."
          >
            <input
              id="repositorio"
              className="entrada"
              value={repositorio}
              onChange={(e) => setRepositorio(e.target.value)}
              placeholder="github.com/seu-usuario/cashapp-dados"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              disabled={ocupado}
              required
            />
          </Campo>

          <Campo id="token" rotulo="Chave de acesso do GitHub" dica='Começa com "github_pat_".'>
            <input
              id="token"
              className="entrada"
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="github_pat_…"
              autoComplete="off"
              spellCheck={false}
              disabled={ocupado}
              required
              style={{ fontFamily: 'var(--fonte-numeros)' }}
            />
          </Campo>
        </>
      )}

      <Campo id="nome-grupo" rotulo="Nome da família" dica="Dá para mudar depois.">
        <input
          id="nome-grupo"
          className="entrada"
          value={nomeGrupo}
          onChange={(e) => setNomeGrupo(e.target.value)}
          placeholder="Ex.: Casa dos Barbosa"
          maxLength={60}
          autoComplete="off"
          disabled={ocupado}
          required
        />
      </Campo>

      <Campo
        id="nome-perfil"
        rotulo="Seu nome"
        dica="Você entra como administrador e convida as outras pessoas depois."
      >
        <input
          id="nome-perfil"
          className="entrada"
          value={nomePerfil}
          onChange={(e) => setNomePerfil(e.target.value)}
          placeholder="Ex.: Luis"
          maxLength={40}
          autoComplete="given-name"
          disabled={ocupado}
          required
        />
      </Campo>

      <Campo id="moeda" rotulo="Moeda">
        <select
          id="moeda"
          className="entrada"
          value={moeda}
          onChange={(e) => setMoeda(e.target.value)}
          disabled={ocupado}
        >
          {MOEDAS.map((m) => (
            <option key={m.codigo} value={m.codigo}>
              {m.rotulo}
            </option>
          ))}
        </select>
      </Campo>

      <div className="campo">
        <span className="campo__rotulo" id="rotulo-cor">
          Sua cor
        </span>
        <div className="cores" role="group" aria-labelledby="rotulo-cor">
          {coresDisponiveis.map((opcao) => (
            <button
              key={opcao}
              type="button"
              className="cores__opcao"
              style={{ background: opcao }}
              aria-pressed={cor === opcao}
              aria-label={`Cor ${opcao}`}
              onClick={() => setCor(opcao)}
              disabled={ocupado}
            />
          ))}
        </div>
      </div>

      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      <button type="submit" className="botao botao--destaque botao--grande" disabled={!podeEnviar}>
        {ocupado ? <Ocupado texto="Preparando o repositório…" /> : 'Criar o grupo'}
      </button>
      <button type="button" className="botao botao--fantasma" onClick={aoVoltar} disabled={ocupado}>
        Voltar
      </button>
    </form>
  );
}

/**
 * O passo a passo do GitHub, dentro da propria tela.
 *
 * Fechado por padrao para nao assustar quem ja sabe; aberto, e o
 * suficiente para quem nunca criou um token na vida.
 */
function ComoPrepararOGitHub() {
  return (
    <details className="guia">
      <summary>Antes: prepare o GitHub (passo a passo)</summary>

      <ol>
        <li>
          <strong>Crie o repositório</strong> em{' '}
          <a href="https://github.com/new" target="_blank" rel="noreferrer">
            github.com/new
          </a>
          . Nome: <code>cashapp-dados</code>. Marque <strong>Private</strong>. O resto, deixe
          como está.
        </li>
        <li>
          <strong>Crie a chave de acesso</strong> em{' '}
          <a
            href="https://github.com/settings/personal-access-tokens/new"
            target="_blank"
            rel="noreferrer"
          >
            github.com/settings/personal-access-tokens/new
          </a>
          :
          <ul>
            <li>
              <em>Token name</em>: <code>Cashapp</code>
            </li>
            <li>
              <em>Expiration</em>: <strong>No expiration</strong>. Se escolher uma data, o app
              para de salvar nesse dia, até você trocar a chave.
            </li>
            <li>
              <em>Repository access</em>: <strong>Only select repositories</strong> e escolha{' '}
              <code>cashapp-dados</code>
            </li>
            <li>
              <em>Permissions</em> → <em>Repository permissions</em> → <em>Contents</em>:{' '}
              <strong>Read and write</strong>
            </li>
          </ul>
        </li>
        <li>
          Toque em <strong>Generate token</strong> e copie a chave. Ela aparece uma vez só.
        </li>
      </ol>

      <p className="campo__dica">
        A chave de acesso só abre esse repositório, e mais nada da sua conta. Ela vai nos
        convites: todo aparelho da família usa a mesma.
      </p>
    </details>
  );
}

// ---------------------------------------------------------------
// Recuperar acesso com a chave
// ---------------------------------------------------------------

function Recuperar({ aoVoltar }) {
  const { analisarConvite, ocupado, erro } = useSessao();
  const simulado = modoSimulado();

  const [repositorio, setRepositorio] = useState('');
  const [token, setToken] = useState('');
  const [chave, setChave] = useState('');
  const [erroLocal, setErroLocal] = useState(null);

  function enviar(evento) {
    evento.preventDefault();
    setErroLocal(null);

    let credenciais;
    try {
      credenciais = montarCredenciais({ repositorio, token, chave: chave.trim() });
    } catch (falha) {
      setErroLocal(falha.message);
      return;
    }

    analisarConvite({ credenciais });
  }

  return (
    <form className="formulario" onSubmit={enviar}>
      <Aviso tipo="informacao">
        Para quando nenhum aparelho do grupo funciona mais. Você precisa da chave de criptografia
        que foi guardada ao criar o grupo. Se outra pessoa da família ainda tem o app, é mais
        fácil pedir um convite a ela.
      </Aviso>

      {!simulado && (
        <>
          <Campo id="rec-repositorio" rotulo="Repositório">
            <input
              id="rec-repositorio"
              className="entrada"
              value={repositorio}
              onChange={(e) => setRepositorio(e.target.value)}
              placeholder="github.com/seu-usuario/cashapp-dados"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              required
            />
          </Campo>

          <Campo
            id="rec-token"
            rotulo="Chave de acesso do GitHub"
            dica="Se não tiver mais a antiga, crie uma nova do mesmo jeito (o passo a passo está em “Criar um grupo novo”)."
          >
            <input
              id="rec-token"
              className="entrada"
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="github_pat_…"
              autoComplete="off"
              spellCheck={false}
              required
              style={{ fontFamily: 'var(--fonte-numeros)' }}
            />
          </Campo>
        </>
      )}

      <Campo id="rec-chave" rotulo="Chave de criptografia">
        <input
          id="rec-chave"
          className="entrada"
          value={chave}
          onChange={(e) => setChave(e.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          required
          style={{ fontFamily: 'var(--fonte-numeros)' }}
        />
      </Campo>

      {(erroLocal || erro) && <Aviso tipo="erro">{erroLocal ?? erro}</Aviso>}

      <button
        type="submit"
        className="botao botao--destaque botao--grande"
        disabled={ocupado || !chave.trim() || (!simulado && (!repositorio.trim() || !token.trim()))}
      >
        {ocupado ? <Ocupado texto="Abrindo o grupo…" /> : 'Continuar'}
      </button>
      <button type="button" className="botao botao--fantasma" onClick={aoVoltar} disabled={ocupado}>
        Voltar
      </button>
    </form>
  );
}

// ---------------------------------------------------------------
// Pecas pequenas
// ---------------------------------------------------------------

function Ocupado({ texto }) {
  return (
    <>
      <span className="girando" aria-hidden="true" />
      {texto}
    </>
  );
}

/** So em desenvolvimento: deixa claro que nada aqui e de verdade. */
function AvisoDeTeste() {
  return (
    <div className="aviso-topo">
      <Aviso tipo="informacao">
        <strong>Modo de teste.</strong> O GitHub é simulado e mora neste navegador; nada vai para
        a internet.{' '}
        <button
          type="button"
          className="botao botao--fantasma"
          style={{ padding: '2px 8px', fontSize: 12.5 }}
          onClick={() => {
            zerarGitHubSimulado();
            window.location.reload();
          }}
        >
          Zerar o GitHub simulado
        </button>
      </Aviso>
    </div>
  );
}

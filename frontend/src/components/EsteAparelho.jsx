/**
 * ===============================================================
 * Este aparelho
 *
 * Tudo o que diz respeito a ESTE aparelho, e nao ao grupo:
 *
 *   - usar o app em outro aparelho seu (gera um convite para si)
 *   - ver a chave de criptografia (para guardar, se ainda nao
 *     guardou)
 *   - trocar a chave de acesso do GitHub (venceu ou vazou)
 *   - desconectar
 * ===============================================================
 */

import { useState } from 'react';

import { lerAparelho, modoSimulado, pendentesNoAparelho } from '../servidor/conectar.js';
import { montarConvite } from '../servidor/acesso.js';
import { ehAdmin, useDados } from '../store/dados.js';
import { useSessao } from '../store/sessao.js';
import Aviso from './Aviso.jsx';
import Campo from './Campo.jsx';
import Folha from './Folha.jsx';
import FolhaDeConvite from './FolhaDeConvite.jsx';
import Icone from './Icone.jsx';

export default function EsteAparelho() {
  const estado = useDados();
  const { gerarConvite } = estado;
  const configuracao = lerAparelho();

  const [aberto, setAberto] = useState(null);
  const [link, setLink] = useState(null);
  const [erro, setErro] = useState(null);

  if (!configuracao) return null;

  const administrador = ehAdmin(estado);
  const onde = configuracao.modo === 'simulado' ? 'GitHub simulado (teste)' : `${configuracao.dono}/${configuracao.repositorio}`;

  async function outroAparelho() {
    setErro(null);
    try {
      await gerarConvite(estado.perfil.id);
      setLink(montarConvite(configuracao, estado.perfil.id));
    } catch (falha) {
      setErro(falha.message);
    }
  }

  return (
    <div className="cartao">
      <div className="cartao__titulo">Este aparelho</div>

      <p className="campo__dica" style={{ marginTop: 0 }}>
        Ligado ao grupo como <strong>{estado.perfil.nome}</strong>. Dados em{' '}
        <code>{onde}</code>, criptografados.
      </p>

      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      <nav className="menu">
        <button type="button" className="menu__item" onClick={outroAparelho}>
          <span className="menu__icone" aria-hidden="true"><Icone nome="celular" /></span>
          <span style={{ flex: 1 }}>
            <span style={{ display: 'block' }}>Usar em outro aparelho</span>
            <span className="dispositivos__detalhe">gera um link que entra como você</span>
          </span>
          <span className="menu__seta" aria-hidden="true"><Icone nome="seta" tamanho={18} /></span>
        </button>

        {administrador && (
          <button type="button" className="menu__item" onClick={() => setAberto('chave')}>
            <span className="menu__icone" aria-hidden="true"><Icone nome="cadeado" /></span>
            <span style={{ flex: 1 }}>
              <span style={{ display: 'block' }}>Chave de criptografia</span>
              <span className="dispositivos__detalhe">para guardar fora dos aparelhos</span>
            </span>
            <span className="menu__seta" aria-hidden="true"><Icone nome="seta" tamanho={18} /></span>
          </button>
        )}

        {administrador && !modoSimulado() && (
          <button type="button" className="menu__item" onClick={() => setAberto('token')}>
            <span className="menu__icone" aria-hidden="true"><Icone nome="chave" /></span>
            <span style={{ flex: 1 }}>
              <span style={{ display: 'block' }}>Trocar a chave de acesso do GitHub</span>
              <span className="dispositivos__detalhe">quando venceu ou um convite vazou</span>
            </span>
            <span className="menu__seta" aria-hidden="true"><Icone nome="seta" tamanho={18} /></span>
          </button>
        )}

        <button type="button" className="menu__item" onClick={() => setAberto('desconectar')}>
          <span className="menu__icone" aria-hidden="true"><Icone nome="sair" /></span>
          <span style={{ flex: 1 }}>
            <span style={{ display: 'block' }}>Desconectar este aparelho</span>
            <span className="dispositivos__detalhe">para voltar, só com um convite</span>
          </span>
          <span className="menu__seta" aria-hidden="true"><Icone nome="seta" tamanho={18} /></span>
        </button>
      </nav>

      {link && (
        <FolhaDeConvite nome={estado.perfil.nome} link={link} ehVoce aoFechar={() => setLink(null)} />
      )}
      {aberto === 'chave' && <FolhaDaChave chave={configuracao.chave} aoFechar={() => setAberto(null)} />}
      {aberto === 'token' && <FolhaDoToken aoFechar={() => setAberto(null)} />}
      {aberto === 'desconectar' && <FolhaDeDesconectar aoFechar={() => setAberto(null)} />}
    </div>
  );
}

function FolhaDaChave({ chave, aoFechar }) {
  const [visivel, setVisivel] = useState(false);

  return (
    <Folha titulo="Chave de criptografia" aoFechar={aoFechar}>
      <div className="formulario">
        <Aviso tipo="erro">
          <strong>Sem esta chave, ninguém abre os dados</strong> se todos os aparelhos se
          perderem. Ela não fica no GitHub. Guarde em dois lugares fora dos aparelhos — e não a
          mostre a ninguém.
        </Aviso>

        {visivel ? (
          <>
            <div className="chave-mostrada">{chave}</div>
            <button type="button" className="botao" onClick={() => navigator.clipboard?.writeText(chave)}>
              Copiar a chave
            </button>
          </>
        ) : (
          <button type="button" className="botao" onClick={() => setVisivel(true)}>
            Mostrar a chave
          </button>
        )}

        <button type="button" className="botao botao--fantasma" onClick={aoFechar}>
          Fechar
        </button>
      </div>
    </Folha>
  );
}

function FolhaDoToken({ aoFechar }) {
  const { trocarToken } = useSessao();
  const [token, setToken] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState(null);

  async function enviar(evento) {
    evento.preventDefault();
    setOcupado(true);
    setErro(null);
    try {
      // Reabre o app com a chave nova; esta folha some junto.
      await trocarToken(token.trim());
    } catch (falha) {
      setErro(falha.message);
      setOcupado(false);
    }
  }

  return (
    <Folha titulo="Trocar a chave de acesso" aoFechar={aoFechar}>
      <form className="formulario" onSubmit={enviar}>
        <ol style={{ margin: 0, paddingLeft: 20, fontSize: 14, lineHeight: 1.6 }}>
          <li>
            Crie uma chave nova no GitHub, do mesmo jeito da primeira (repositório só o de dados;{' '}
            <em>Contents</em>: <strong>Read and write</strong>).
          </li>
          <li>Cole aqui. O app confere se ela abre o grupo antes de trocar.</li>
          <li>
            Gere um convite novo para cada pessoa, em Pessoas e permissões. Os outros aparelhos
            continuam com a chave antiga até usarem o convite novo.
          </li>
          <li>
            Se a troca foi porque um convite vazou: depois que todos tiverem entrado de novo,{' '}
            <strong>apague a chave antiga</strong> no GitHub. Só então os links antigos deixam de
            funcionar.
          </li>
        </ol>

        <Campo id="token-novo" rotulo="Chave de acesso nova">
          <input
            id="token-novo"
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

        {erro && <Aviso tipo="erro">{erro}</Aviso>}

        <button type="submit" className="botao botao--destaque" disabled={ocupado || !token.trim()}>
          {ocupado ? 'Conferindo…' : 'Trocar'}
        </button>
        <button type="button" className="botao botao--fantasma" onClick={aoFechar} disabled={ocupado}>
          Cancelar
        </button>
      </form>
    </Folha>
  );
}

export function FolhaDeDesconectar({ aoFechar }) {
  const { desconectar } = useSessao();
  const pendentes = pendentesNoAparelho();

  return (
    <Folha titulo="Desconectar este aparelho" aoFechar={aoFechar}>
      <div className="formulario">
        {pendentes > 0 ? (
          <Aviso tipo="erro">
            <strong>
              {pendentes === 1
                ? 'Uma alteração ainda não foi enviada.'
                : `${pendentes} alterações ainda não foram enviadas.`}
            </strong>{' '}
            Ela fica guardada neste aparelho e só sai quando ele voltar para este mesmo grupo.
            Se possível, espere a internet voltar antes de desconectar.
          </Aviso>
        ) : (
          <Aviso tipo="informacao">
            Os dados continuam no GitHub; só este aparelho deixa de acessá-los. Para voltar, use um
            convite novo.
          </Aviso>
        )}

        <button
          type="button"
          className="botao botao--grande"
          style={{ color: 'var(--perigo)' }}
          onClick={desconectar}
        >
          Desconectar
        </button>
        <button type="button" className="botao botao--fantasma" onClick={aoFechar}>
          Cancelar
        </button>
      </div>
    </Folha>
  );
}

/**
 * ===============================================================
 * Confirmar o convite
 *
 * Antes de ligar o aparelho a um grupo, mostra QUAL grupo e QUEM a
 * pessoa vai ser nele. Um link de convite encaminhado para a
 * pessoa errada, ou aberto no aparelho errado, para aqui.
 *
 * Na recuperacao com a chave nao ha perfil no convite: a pessoa
 * escolhe quem e na lista.
 * ===============================================================
 */

import { useState } from 'react';

import Aviso from '../components/Aviso.jsx';
import Avatar from '../components/Avatar.jsx';
import { useSessao } from '../store/sessao.js';

export default function ConfirmarConvite() {
  const { convite, aceitarConvite, cancelarConvite, ocupado, erro } = useSessao();
  const [escolhido, setEscolhido] = useState(convite?.perfilId ?? null);

  if (!convite) return null;

  const { grupo, perfis, perfilId } = convite;
  const doConvite = perfis.find((p) => p.id === perfilId);

  return (
    <div className="tela-central">
      <div className="tela-central__conteudo">
        <div className="marca-grande">
          <h1>{grupo.nome}</h1>
          <p>{doConvite ? 'Você foi convidado para este grupo.' : 'Quem vai usar este aparelho?'}</p>
        </div>

        <div className="cartao formulario">
          {doConvite ? (
            <div className="convite-perfil">
              <Avatar perfil={doConvite} tamanho="grande" />
              <div>
                <div style={{ fontSize: 17, fontWeight: 600 }}>{doConvite.nome}</div>
                <div className="dispositivos__detalhe">
                  {doConvite.papel === 'admin' ? 'Administrador' : 'Membro'}
                </div>
              </div>
            </div>
          ) : (
            <div className="pilha--apertada" role="radiogroup" aria-label="Perfis do grupo" style={{ display: 'grid', gap: 8 }}>
              {perfis.map((perfil) => (
                <label key={perfil.id} className="caixa caixa--linha">
                  <input
                    type="radio"
                    name="perfil"
                    checked={escolhido === perfil.id}
                    onChange={() => setEscolhido(perfil.id)}
                  />
                  <span className="caixa__titulo">
                    {perfil.nome}
                    {perfil.papel === 'admin' ? ' · administrador' : ''}
                  </span>
                </label>
              ))}
            </div>
          )}

          {doConvite && (
            <p className="campo__dica">
              Não é você? Cancele e avise quem mandou o link: cada convite é de uma pessoa.
            </p>
          )}

          {erro && <Aviso tipo="erro">{erro}</Aviso>}

          <button
            type="button"
            className="botao botao--destaque botao--grande"
            disabled={!escolhido || ocupado}
            onClick={() => aceitarConvite(escolhido)}
          >
            {ocupado ? (
              <>
                <span className="girando" aria-hidden="true" />
                Entrando…
              </>
            ) : doConvite ? (
              `Sou ${doConvite.nome}, entrar`
            ) : (
              'Entrar'
            )}
          </button>
          <button
            type="button"
            className="botao botao--fantasma"
            onClick={cancelarConvite}
            disabled={ocupado}
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}

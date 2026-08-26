/**
 * ===============================================================
 * Tela de entrada
 *
 * Um botão. Nada de campo de usuário, nada de senha.
 *
 * Isso é possível porque a passkey é "descobrível": o próprio
 * aparelho sabe a qual conta ela pertence. Efeito colateral bom
 * para a segurança — o servidor não precisa contar a ninguém
 * quais perfis existem antes de a pessoa se identificar.
 *
 * O segundo caminho é o convite: quem foi cadastrado pelo
 * administrador ainda não tem passkey nenhuma, então precisa de
 * um código para provar quem é, uma vez só.
 * ===============================================================
 */

import { useState } from 'react';

import Aviso from '../components/Aviso.jsx';
import Campo from '../components/Campo.jsx';
import { passkeySuportada } from '../lib/passkey.js';
import { useSessao } from '../store/sessao.js';

export default function Entrar() {
  const { entrar, entrarComConvite, ocupado, erro, limparErro } = useSessao();
  const [usandoConvite, setUsandoConvite] = useState(false);
  const [codigo, setCodigo] = useState('');

  const codigoValido = codigo.trim().length >= 12;

  function enviarConvite(evento) {
    evento.preventDefault();
    entrarComConvite(codigo);
  }

  return (
    <div className="tela-central">
      <div className="tela-central__conteudo">
        <div className="marca-grande">
          <img src="/icone.svg" alt="" />
          <h1>Cashapp</h1>
          <p>Suas finanças, no seu servidor.</p>
        </div>

        <div className="cartao">
          {!passkeySuportada() ? (
            <Aviso tipo="erro">
              Este navegador não trabalha com passkeys. Use uma versão recente do Chrome, Edge,
              Firefox ou Safari.
            </Aviso>
          ) : usandoConvite ? (
            <form className="formulario" onSubmit={enviarConvite}>
              <Campo
                id="codigo-convite"
                rotulo="Código do convite"
                dica="Peça a quem administra o grupo. O código vale por 72 horas e só pode ser usado uma vez."
              >
                <input
                  id="codigo-convite"
                  className="entrada"
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value.toUpperCase())}
                  placeholder="XXXX-XXXX-XXXX"
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  style={{ fontFamily: 'var(--fonte-numeros)', letterSpacing: '0.08em' }}
                  maxLength={20}
                  autoFocus
                  required
                />
              </Campo>

              {erro && <Aviso tipo="erro">{erro}</Aviso>}

              <button
                type="submit"
                className="botao botao--destaque botao--grande"
                disabled={!codigoValido || ocupado}
              >
                {ocupado ? (
                  <>
                    <span className="girando" aria-hidden="true" />
                    Aguardando confirmação…
                  </>
                ) : (
                  'Continuar'
                )}
              </button>

              <Aviso tipo="informacao">
                Depois de conferir o código, seu aparelho vai pedir a digital, o rosto ou o PIN.
                É assim que você entra daqui em diante — sem senha.
              </Aviso>

              <button
                type="button"
                className="botao botao--fantasma"
                onClick={() => {
                  setUsandoConvite(false);
                  limparErro();
                }}
              >
                Voltar
              </button>
            </form>
          ) : (
            <div className="formulario">
              <button
                type="button"
                className="botao botao--destaque botao--grande"
                onClick={entrar}
                disabled={ocupado}
              >
                {ocupado ? (
                  <>
                    <span className="girando" aria-hidden="true" />
                    Aguardando confirmação…
                  </>
                ) : (
                  '🔓 Entrar'
                )}
              </button>

              {erro && <Aviso tipo="erro">{erro}</Aviso>}

              <Aviso tipo="informacao">
                Seu aparelho vai pedir a digital, o rosto ou o PIN. Se você cadastrou o acesso em
                outro dispositivo, escolha a opção de usar o celular quando o navegador perguntar.
              </Aviso>

              <button
                type="button"
                className="botao botao--fantasma"
                onClick={() => {
                  setUsandoConvite(true);
                  limparErro();
                }}
              >
                Primeira vez? Tenho um convite
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * ===============================================================
 * Tela de entrada
 *
 * Um botao. Nada de campo de usuario, nada de senha.
 *
 * Isso e possivel porque a passkey e "descobrivel": o proprio
 * aparelho sabe a qual conta ela pertence. Efeito colateral bom
 * para a seguranca — o servidor nao precisa contar a ninguem
 * quais perfis existem antes de a pessoa se identificar.
 * ===============================================================
 */

import Aviso from '../components/Aviso.jsx';
import { passkeySuportada } from '../lib/passkey.js';
import { useSessao } from '../store/sessao.js';

export default function Entrar() {
  const { entrar, ocupado, erro } = useSessao();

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
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

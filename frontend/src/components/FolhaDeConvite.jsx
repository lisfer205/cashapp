/**
 * ===============================================================
 * O link do convite
 *
 * O link leva junto a chave de acesso e a chave de criptografia do
 * grupo. Quem tem o link entra -- por isso esta tela insiste em
 * duas coisas: mandar so para a pessoa certa, e por mensagem
 * particular.
 * ===============================================================
 */

import { useState } from 'react';

import Aviso from './Aviso.jsx';
import Folha from './Folha.jsx';

/**
 * @param {{nome: string, link: string, ehVoce: boolean, aoFechar: () => void}} props
 */
export default function FolhaDeConvite({ nome, link, ehVoce, aoFechar }) {
  const [copiado, setCopiado] = useState(false);
  const podeCompartilhar = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
    } catch {
      // Sem area de transferencia: o link continua na tela para
      // selecionar na mao.
    }
  }

  async function compartilhar() {
    try {
      await navigator.share({
        title: 'Convite do Cashapp',
        text: ehVoce ? 'Link para abrir o Cashapp neste aparelho.' : `${nome}, este é o seu convite para o Cashapp da família.`,
        url: link,
      });
    } catch {
      // A pessoa fechou a janela de compartilhar. Nada a fazer.
    }
  }

  return (
    <Folha titulo={ehVoce ? 'Usar em outro aparelho' : `Convite para ${nome}`} aoFechar={aoFechar}>
      <div className="formulario">
        <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.55 }}>
          {ehVoce ? (
            <>Abra este link no outro aparelho (celular, computador). Ele entra como você.</>
          ) : (
            <>
              Mande este link para <strong>{nome}</strong>. Ao tocar nele, o Cashapp abre já no
              grupo, como {nome}.
            </>
          )}
        </p>

        <div className="chave-mostrada" style={{ fontSize: 12.5, textAlign: 'left' }}>
          {link}
        </div>

        <div className="linha-botoes">
          {podeCompartilhar && (
            <button type="button" className="botao botao--destaque" onClick={compartilhar}>
              Compartilhar
            </button>
          )}
          <button type="button" className={podeCompartilhar ? 'botao' : 'botao botao--destaque'} onClick={copiar}>
            {copiado ? 'Copiado ✓' : 'Copiar link'}
          </button>
        </div>

        <Aviso tipo="erro">
          <strong>Este link é a chave da casa.</strong> Quem tiver o link entra no grupo e vê
          tudo. Mande {ehVoce ? 'só para você mesmo' : `só para ${nome}`}, por mensagem particular
          — nunca num grupo, numa rede social ou por e-mail aberto.
        </Aviso>

        <p className="campo__dica">
          O link não expira. Se ele cair em mãos erradas, quem administra o grupo troca a chave de
          acesso do GitHub (em Configurações → Este aparelho) e manda convites novos para todo
          mundo — o link antigo deixa de funcionar.
        </p>

        <button type="button" className="botao botao--fantasma" onClick={aoFechar}>
          Pronto
        </button>
      </div>
    </Folha>
  );
}

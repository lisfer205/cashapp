/**
 * ===============================================================
 * Guardar a chave
 *
 * Aparece uma vez, logo depois de criar o grupo. E a tela mais
 * importante do app, e a unica que nao deixa passar sem
 * confirmacao: perdeu a chave, perdeu os dados. O GitHub nunca a
 * viu, e nao existe "esqueci minha senha".
 *
 * Os convites ja levam a chave dentro, entao a familia nao precisa
 * dela no dia a dia. Ela serve para o pior caso: todos os
 * aparelhos perdidos de uma vez.
 * ===============================================================
 */

import { useState } from 'react';

import Aviso from '../components/Aviso.jsx';
import { useSessao } from '../store/sessao.js';

export default function GuardarChave() {
  const { chaveNova, concluirCriacao, ocupado } = useSessao();
  const [copiada, setCopiada] = useState(false);
  const [guardou, setGuardou] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(chaveNova);
      setCopiada(true);
    } catch {
      // Sem acesso a area de transferencia: a pessoa seleciona a
      // chave na tela e copia na mao.
    }
  }

  return (
    <div className="tela-central">
      <div className="tela-central__conteudo">
        <div className="marca-grande">
          <h1>Guarde esta chave</h1>
          <p>O grupo foi criado. Falta um passo, e ele é o mais importante.</p>
        </div>

        <div className="cartao formulario">
          <div className="chave-mostrada" aria-label="Chave de criptografia">
            {chaveNova}
          </div>

          <button type="button" className="botao" onClick={copiar}>
            {copiada ? 'Copiada ✓' : 'Copiar a chave'}
          </button>

          <Aviso tipo="erro">
            <strong>Sem esta chave, ninguém abre os dados — nem você.</strong> Ela não fica no
            GitHub, e não tem como recuperar. Guarde em <strong>dois lugares</strong> fora deste
            aparelho: um gerenciador de senhas e um papel guardado em casa, por exemplo.
          </Aviso>

          <p className="campo__dica">
            As pessoas da família não precisam dela: os convites já levam a chave. Ela serve para
            o pior caso — todos os aparelhos perdidos de uma vez — em “Recuperar acesso com a
            chave”.
          </p>

          <label className="caixa">
            <input type="checkbox" checked={guardou} onChange={(e) => setGuardou(e.target.checked)} />
            <span>
              <span className="caixa__titulo">Guardei a chave em dois lugares</span>
            </span>
          </label>

          <button
            type="button"
            className="botao botao--destaque botao--grande"
            disabled={!guardou || ocupado}
            onClick={concluirCriacao}
          >
            Começar a usar
          </button>
        </div>
      </div>
    </div>
  );
}

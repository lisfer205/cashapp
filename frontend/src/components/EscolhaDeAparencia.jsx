/**
 * Configurações → Aparência: modo e cor de destaque.
 *
 * Cada modo aparece como uma miniatura da tela, nas cores dele, e
 * já com a cor de destaque escolhida — a pessoa vê o resultado
 * antes de tocar. A troca é na hora; não há botão "Salvar".
 *
 * A escolha é da pessoa, não do aparelho: grava no perfil e vale
 * nos outros aparelhos dela (ver store/aparencia.js).
 */

import { DESTAQUES, MODOS, baseDoTema } from '../lib/aparencia.js';
import { useTemaAtual } from '../lib/paleta.js';
import { useAparencia } from '../store/aparencia.js';
import Icone from './Icone.jsx';

/**
 * Cores das miniaturas. Fixas, e não os tokens do CSS: a miniatura
 * do Escuro precisa parecer escura mesmo com o app no Claro.
 * Espelham os tokens de estilos/global.css.
 */
const MINIATURA = {
  claro: { fundo: '#f2f5f7', superficie: '#ffffff', linha: '#dde5eb' },
  escuro: { fundo: '#0e1216', superficie: '#161d24', linha: '#29333d' },
  preto: { fundo: '#000000', superficie: '#0b0b0c', linha: '#222427' },
  sepia: { fundo: '#f4ecdf', superficie: '#fbf6ee', linha: '#e2d6c2' },
};

function Miniatura({ tema, destaque }) {
  const cores = MINIATURA[tema];
  const acento = DESTAQUES[destaque].amostra[baseDoTema(tema)];

  return (
    <span className="miniatura" style={{ background: cores.fundo }} aria-hidden="true">
      <span className="miniatura__cartao" style={{ background: cores.superficie }}>
        <span className="miniatura__linha" style={{ background: acento, width: '55%' }} />
        <span className="miniatura__linha" style={{ background: cores.linha, width: '80%' }} />
        <span className="miniatura__linha" style={{ background: cores.linha, width: '40%' }} />
      </span>
      <span className="miniatura__botao" style={{ background: acento }} />
    </span>
  );
}

export default function EscolhaDeAparencia() {
  const { aparencia, escolher } = useAparencia();
  const base = useTemaAtual();

  return (
    <div className="cartao">
      <div className="cartao__titulo">Aparência</div>

      <div className="aparencia__rotulo" id="rotulo-modo">
        Tema
      </div>
      <div className="modos" role="group" aria-labelledby="rotulo-modo">
        {Object.entries(MODOS).map(([chave, modo]) => (
          <button
            key={chave}
            type="button"
            className="modo"
            aria-pressed={aparencia.modo === chave}
            onClick={() => escolher({ modo: chave })}
          >
            {chave === 'automatico' ? (
              // Meio claro, meio escuro: "depende do aparelho".
              <span className="miniatura miniatura--dupla" aria-hidden="true">
                <Miniatura tema="claro" destaque={aparencia.destaque} />
                <Miniatura tema="escuro" destaque={aparencia.destaque} />
              </span>
            ) : (
              <Miniatura tema={chave} destaque={aparencia.destaque} />
            )}
            <span className="modo__nome">{modo.rotulo}</span>
            {modo.descricao && <span className="modo__descricao">{modo.descricao}</span>}
          </button>
        ))}
      </div>

      <div className="aparencia__rotulo" id="rotulo-destaque">
        Cor de destaque
      </div>
      <div className="destaques" role="group" aria-labelledby="rotulo-destaque">
        {Object.entries(DESTAQUES).map(([chave, destaque]) => {
          const ativo = aparencia.destaque === chave;
          return (
            <button
              key={chave}
              type="button"
              className="destaque"
              aria-pressed={ativo}
              onClick={() => escolher({ destaque: chave })}
            >
              <span
                className="destaque__bolinha"
                style={{ background: destaque.amostra[base] }}
                aria-hidden="true"
              >
                {ativo && (
                  <Icone
                    nome="confirmado"
                    tamanho={18}
                    traco={2.6}
                    cor={base === 'escuro' ? '#0b0b0b' : '#ffffff'}
                  />
                )}
              </span>
              <span className="destaque__nome">{destaque.rotulo}</span>
            </button>
          );
        })}
      </div>

      <p className="campo__dica" style={{ marginTop: 14 }}>
        Vale só para você, em todos os seus aparelhos. Cada pessoa do grupo escolhe a sua.
      </p>
    </div>
  );
}

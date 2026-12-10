/**
 * Grade para escolher o ícone de uma categoria ou meta.
 *
 * Substitui o antigo campo "digite um emoji": no celular achar o
 * emoji certo era uma caça no teclado, e cada aparelho desenhava
 * o resultado de um jeito. Aqui são só os ícones do app, já na
 * cor que a categoria vai ter.
 *
 * Funciona como um grupo de botões de rádio: setas não, mas Tab
 * percorre e Enter/Espaço escolhe, e o escolhido é anunciado como
 * "pressionado" pelo leitor de tela.
 */

import Icone, { GRUPOS_DE_ICONES, resolverIcone } from './Icone.jsx';

export default function SeletorDeIcone({ valor, aoEscolher, cor, rotulo = 'Ícone' }) {
  const escolhido = resolverIcone(valor);

  return (
    <fieldset className="seletor-icone">
      <legend className="campo__rotulo">{rotulo}</legend>

      {GRUPOS_DE_ICONES.map((grupo) => (
        <div key={grupo.rotulo} className="seletor-icone__grupo">
          <div className="seletor-icone__titulo">{grupo.rotulo}</div>
          <div className="seletor-icone__grade">
            {Object.entries(grupo.icones).map(([nome, [, nomeLegivel]]) => {
              const ativo = nome === escolhido;
              return (
                <button
                  key={nome}
                  type="button"
                  className="seletor-icone__opcao"
                  aria-pressed={ativo}
                  aria-label={nomeLegivel}
                  title={nomeLegivel}
                  onClick={() => aoEscolher(nome)}
                  style={ativo && cor ? { color: cor, borderColor: cor } : undefined}
                >
                  <Icone nome={nome} tamanho={20} />
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </fieldset>
  );
}

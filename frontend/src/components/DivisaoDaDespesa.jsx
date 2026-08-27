/**
 * ===============================================================
 * Divisão de uma despesa entre pessoas
 *
 * O caso que isto resolve: duas pessoas jantam fora, a conta dá
 * R$ 200, e cada uma deve sentir R$ 100 no próprio limite. O
 * lançamento continua sendo um só — quem divide é este campo.
 *
 * São dois níveis, e o segundo fica escondido de propósito:
 *
 *   1. marcar quem participou → divide igualmente
 *   2. ligar "valores diferentes" → digitar quanto cada um pagou
 *
 * O nível 2 é o caso raro (um bebeu, o outro não). Deixá-lo
 * sempre visível cobraria atenção de todo mundo por causa de uma
 * minoria dos lançamentos.
 *
 * A soma das partes tem que bater com o valor no centavo. Quando
 * não bate, este componente diz quanto falta ou quanto sobra e
 * avisa quem chamou para bloquear o salvamento — em vez de deixar
 * o servidor recusar depois, sem a pessoa entender o motivo.
 * ===============================================================
 */

import { useEffect, useMemo } from 'react';

import { ratear } from '../lib/dinheiro.js';
import { dinheiro } from '../lib/formato.js';
import CampoValor from './CampoValor.jsx';

/**
 * Calcula as partes de cada participante.
 *
 * Exportada para quem salva o lançamento usar exatamente a mesma
 * conta que a tela mostrou — nada pior que ver R$ 66,67 na tela e
 * gravar R$ 66,66.
 *
 * @returns {{perfil_id: string, valor: number}[] | null}
 *          null quando é de uma pessoa só
 */
export function montarDivisao({ participantes, valor, manual, valoresManuais }) {
  if (!Array.isArray(participantes) || participantes.length <= 1) return null;

  if (manual) {
    return participantes.map((perfilId) => ({
      perfil_id: perfilId,
      valor: valoresManuais[perfilId] ?? 0,
    }));
  }

  const partes = ratear(valor ?? 0, participantes.length);
  return participantes.map((perfilId, indice) => ({
    perfil_id: perfilId,
    valor: partes[indice],
  }));
}

/** Quanto falta (positivo) ou sobra (negativo) para fechar o valor. */
export function diferencaDaDivisao(divisao, valor) {
  if (!divisao) return 0;
  const soma = divisao.reduce((total, parte) => total + parte.valor, 0);
  return (valor ?? 0) - soma;
}

export default function DivisaoDaDespesa({
  perfis,
  moeda,
  valor,
  participantes,
  aoMudarParticipantes,
  manual,
  aoMudarManual,
  valoresManuais,
  aoMudarValoresManuais,
}) {
  const divisao = useMemo(
    () => montarDivisao({ participantes, valor, manual, valoresManuais }),
    [participantes, valor, manual, valoresManuais],
  );

  const diferenca = diferencaDaDivisao(divisao, valor);

  /**
   * Ao ligar o ajuste manual, começa da divisão igual em vez de
   * campos vazios. Assim mexer em uma pessoa só é um toque, e não
   * um formulário inteiro para redigitar.
   */
  useEffect(() => {
    if (!manual) return;
    const faltaAlguem = participantes.some((id) => valoresManuais[id] === undefined);
    if (!faltaAlguem) return;

    const iguais = ratear(valor ?? 0, Math.max(participantes.length, 1));
    const inicial = {};
    participantes.forEach((id, indice) => {
      inicial[id] = valoresManuais[id] ?? iguais[indice];
    });
    aoMudarValoresManuais(inicial);
  }, [manual, participantes, valor, valoresManuais, aoMudarValoresManuais]);

  function alternarParticipante(perfilId) {
    const jaEsta = participantes.includes(perfilId);

    // Ninguém pode ficar de fora de tudo: sem participante, não
    // existe despesa. Desmarcar o último não faz nada.
    if (jaEsta && participantes.length === 1) return;

    aoMudarParticipantes(
      jaEsta ? participantes.filter((id) => id !== perfilId) : [...participantes, perfilId],
    );
  }

  const dividindo = participantes.length > 1;

  return (
    <div className="divisao">
      <div className="campo__rotulo">Dividir esta despesa com</div>

      <div className="divisao__pessoas">
        {perfis.map((perfil) => {
          const marcado = participantes.includes(perfil.id);
          return (
            <label key={perfil.id} className="caixa caixa--linha">
              <input
                type="checkbox"
                checked={marcado}
                onChange={() => alternarParticipante(perfil.id)}
              />
              <span className="caixa__titulo">{perfil.nome}</span>
              {marcado && !manual && dividindo && (
                <span className="divisao__parte">
                  {dinheiro(
                    divisao.find((p) => p.perfil_id === perfil.id)?.valor ?? 0,
                    moeda,
                  )}
                </span>
              )}
            </label>
          );
        })}
      </div>

      {!dividindo ? (
        <p className="campo__dica">
          Só você marcado: a despesa desconta inteira do seu limite.
        </p>
      ) : (
        <>
          <label className="caixa">
            <input
              type="checkbox"
              checked={manual}
              onChange={(e) => aoMudarManual(e.target.checked)}
            />
            <span>
              <span className="caixa__titulo">Valores diferentes para cada um</span>
              <span className="caixa__dica">
                Sem isto, o valor é dividido em partes iguais.
              </span>
            </span>
          </label>

          {manual && (
            <div className="divisao__valores">
              {participantes.map((perfilId) => {
                const perfil = perfis.find((p) => p.id === perfilId);
                return (
                  <CampoValor
                    key={perfilId}
                    id={`parte-${perfilId}`}
                    rotulo={perfil?.nome ?? 'Perfil'}
                    moeda={moeda}
                    valor={valoresManuais[perfilId] ?? null}
                    aoMudar={(novo) =>
                      aoMudarValoresManuais({ ...valoresManuais, [perfilId]: novo ?? 0 })
                    }
                  />
                );
              })}

              {diferenca !== 0 && (
                <p className="campo__erro">
                  {diferenca > 0
                    ? `Faltam ${dinheiro(diferenca, moeda)} para fechar o valor da despesa.`
                    : `Passou ${dinheiro(-diferenca, moeda)} do valor da despesa.`}
                </p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

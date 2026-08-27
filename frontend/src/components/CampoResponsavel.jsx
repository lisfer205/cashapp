/**
 * ===============================================================
 * Responsável por um lançamento
 *
 * Um campo só, no lugar dos dois que existiam antes ("de quem é
 * este lançamento" e "dividir esta despesa com"). Eles diziam
 * quase a mesma coisa por caminhos diferentes, e quem preenchia
 * precisava adivinhar qual usar.
 *
 * DESPESA aceita várias pessoas: a conta do restaurante é de quem
 * jantou. O valor divide igualmente entre as marcadas, e o botão
 * "valores diferentes" abre o caso raro (um bebeu, o outro não).
 *
 * RECEITA aceita uma pessoa só. Não existe limite de receber,
 * então dividir não mudaria nenhum número — só daria trabalho.
 *
 * QUEM PODE MARCAR OUTRA PESSOA
 *
 * Só quem tem "lancar_por_outros". Sem a permissão, o campo nem
 * aparece: a pessoa lança para si mesma e pronto. Com ela, marca
 * quem quiser — inclusive sem se incluir, que é lançar em nome de
 * outra pessoa.
 *
 * A soma das partes bate com o valor no centavo. Quando não bate,
 * este componente diz quanto falta e avisa quem chamou para
 * travar o salvamento, em vez de deixar o servidor recusar depois
 * sem a pessoa entender o motivo.
 * ===============================================================
 */

import { useEffect, useMemo } from 'react';

import { ratear } from '../lib/dinheiro.js';
import { dinheiro } from '../lib/formato.js';
import Campo from './Campo.jsx';
import CampoValor from './CampoValor.jsx';

/**
 * Calcula as partes de cada responsável.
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

export default function CampoResponsavel({
  tipo,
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
  const varias = tipo === 'despesa';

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

  function alternar(perfilId) {
    // Receita: trocar de responsável, nunca acumular.
    if (!varias) {
      aoMudarParticipantes([perfilId]);
      return;
    }

    const jaEsta = participantes.includes(perfilId);

    // Ninguém pode ficar de fora de tudo: lançamento sem
    // responsável não existe. Desmarcar o último não faz nada.
    if (jaEsta && participantes.length === 1) return;

    aoMudarParticipantes(
      jaEsta ? participantes.filter((id) => id !== perfilId) : [...participantes, perfilId],
    );
  }

  const dividindo = varias && participantes.length > 1;

  return (
    <Campo
      id="responsavel"
      rotulo={varias ? 'Responsáveis' : 'Responsável'}
      dica={
        varias
          ? 'Marque todas as pessoas que participaram. O valor divide entre elas.'
          : 'De quem é esta receita.'
      }
    >
      <div className="responsavel__pessoas">
        {perfis.map((perfil) => {
          const marcado = participantes.includes(perfil.id);
          return (
            <label key={perfil.id} className="caixa caixa--linha">
              <input
                type={varias ? 'checkbox' : 'radio'}
                name="responsavel"
                checked={marcado}
                onChange={() => alternar(perfil.id)}
              />
              <span className="caixa__titulo">{perfil.nome}</span>
              {marcado && !manual && dividindo && (
                <span className="responsavel__parte">
                  {dinheiro(divisao.find((p) => p.perfil_id === perfil.id)?.valor ?? 0, moeda)}
                </span>
              )}
            </label>
          );
        })}
      </div>

      {dividindo && (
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
            <div className="responsavel__valores">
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
    </Campo>
  );
}

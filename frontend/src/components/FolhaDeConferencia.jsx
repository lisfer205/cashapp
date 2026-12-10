/**
 * Conferir os saldos: para cada banco, "o app diz X, o banco diz
 * ___". Se não bate, a diferença vira um lançamento de ajuste com
 * categoria (juros, tarifa) e o saldo fecha no centavo.
 *
 * Serve para a conferência do mês (todos os bancos, e registra o
 * mês como conferido) e para corrigir um banco só, a qualquer hora
 * (competencia = null: só lança o ajuste).
 */

import { useMemo, useState } from 'react';

import { categoriaDoAjuste, montarAjuste, rotuloDoMes } from '../lib/conferencia.js';
import { hoje as hojeDeVerdade } from '../lib/datas.js';
import { dinheiro } from '../lib/formato.js';
import { valorEm } from '../lib/patrimonio.js';
import { categoriasDe, useDados } from '../store/dados.js';
import Aviso from './Aviso.jsx';
import Campo from './Campo.jsx';
import CampoValor from './CampoValor.jsx';
import Folha from './Folha.jsx';
import Icone from './Icone.jsx';

/**
 * @param {{contas: object[], competencia: string|null, aoFechar: () => void}} props
 *   contas já com os movimentos (comMovimentos), para o saldo do app
 */
export default function FolhaDeConferencia({ contas, competencia, aoFechar }) {
  const estado = useDados();
  const { concluirConferencia, salvando } = estado;
  const moeda = estado.grupo?.moeda ?? 'BRL';
  const hoje = hojeDeVerdade();

  const categorias = useMemo(
    () => ({ receita: categoriasDe(estado, 'receita'), despesa: categoriasDe(estado, 'despesa') }),
    [estado],
  );

  // O saldo do app é tirado uma vez, quando a tela abre: é ele que
  // a pessoa está comparando com o do banco.
  const [linhas, setLinhas] = useState(() =>
    contas.map((conta) => ({
      conta,
      saldoApp: valorEm(conta, hoje),
      saldoBanco: null,
      categoriaId: { receita: '', despesa: '' },
    })),
  );
  const [erro, setErro] = useState(null);

  const mudar = (indice, mudanca) =>
    setLinhas((atuais) => atuais.map((l, i) => (i === indice ? { ...l, ...mudanca } : l)));

  const comDiferenca = linhas.map((linha) => {
    const diferenca = typeof linha.saldoBanco === 'number' ? linha.saldoBanco - linha.saldoApp : null;
    const tipo = diferenca > 0 ? 'receita' : 'despesa';
    const escolhida = linha.categoriaId[tipo];
    return {
      ...linha,
      diferenca,
      tipo,
      categoria: escolhida || categoriaDoAjuste(categorias[tipo], tipo),
    };
  });

  const tudoPreenchido = comDiferenca.every((l) => l.diferenca !== null);
  const semCategoria = comDiferenca.some((l) => l.diferenca && !l.categoria);
  const podeConcluir = tudoPreenchido && !semCategoria && !salvando;

  async function concluir() {
    setErro(null);
    const ajustes = comDiferenca
      .filter((l) => l.diferenca !== 0)
      .map((l) =>
        montarAjuste({
          contaId: l.conta.id,
          diferenca: l.diferenca,
          categoriaId: l.categoria,
          data: hoje,
          perfilId: estado.perfil.id,
          competencia,
        }),
      );

    const conferencia = competencia
      ? {
          competencia,
          data: hoje,
          contas: comDiferenca.map((l) => ({
            conta_id: l.conta.id,
            saldo_app: l.saldoApp,
            saldo_banco: l.saldoBanco,
          })),
        }
      : null;

    try {
      await concluirConferencia({ ajustes, conferencia });
      aoFechar();
    } catch (falha) {
      setErro(falha.message);
    }
  }

  const titulo = competencia
    ? `Conferir ${rotuloDoMes(competencia).toLowerCase()}`
    : `Conferir ${contas[0]?.nome ?? 'saldo'}`;

  return (
    <Folha titulo={titulo} aoFechar={aoFechar}>
      <div className="formulario">
        <p className="campo__dica" style={{ marginTop: 0 }}>
          Abra o app do banco e digite o saldo de hoje. Se não bater, a diferença vira um
          lançamento de ajuste (juros que caíram, uma tarifa) e o saldo fica exato.
        </p>

        {comDiferenca.map((linha, indice) => (
          <div className="conferencia" key={linha.conta.id}>
            <div className="conferencia__topo">
              <strong>{linha.conta.nome}</strong>
              <span className="texto-suave">No app: {dinheiro(linha.saldoApp, moeda)}</span>
            </div>

            <CampoValor
              id={`banco-${linha.conta.id}`}
              rotulo={`Saldo no banco hoje (${linha.conta.nome})`}
              valor={linha.saldoBanco}
              aoMudar={(valor) => mudar(indice, { saldoBanco: valor })}
              moeda={moeda}
            />

            {linha.diferenca === null ? (
              <button
                type="button"
                className="link-botao"
                onClick={() => mudar(indice, { saldoBanco: linha.saldoApp })}
              >
                Está igual
              </button>
            ) : linha.diferenca === 0 ? (
              <div className="conferencia__ok">
                <Icone nome="confirmado" tamanho={17} /> Bate certinho
              </div>
            ) : (
              <div className="conferencia__diferenca">
                <div>
                  {linha.diferenca > 0 ? 'Tem a mais no banco: ' : 'Tem a menos no banco: '}
                  <strong className="numero">{dinheiro(Math.abs(linha.diferenca), moeda)}</strong>
                </div>
                <Campo
                  id={`categoria-${linha.conta.id}`}
                  rotulo={
                    linha.tipo === 'receita'
                      ? 'Entra como receita em'
                      : 'Sai como despesa em'
                  }
                  dica={
                    linha.tipo === 'despesa'
                      ? 'Não conta no limite de gastos: não foi compra de ninguém.'
                      : undefined
                  }
                >
                  <select
                    id={`categoria-${linha.conta.id}`}
                    className="entrada"
                    value={linha.categoria}
                    onChange={(e) =>
                      mudar(indice, {
                        categoriaId: { ...linha.categoriaId, [linha.tipo]: e.target.value },
                      })
                    }
                  >
                    <option value="">Escolha uma categoria</option>
                    {categorias[linha.tipo].map((categoria) => (
                      <option key={categoria.id} value={categoria.id}>
                        {categoria.nome}
                      </option>
                    ))}
                  </select>
                </Campo>
              </div>
            )}
          </div>
        ))}

        {erro && <Aviso tipo="erro">{erro}</Aviso>}

        <button
          type="button"
          className="botao botao--destaque botao--grande"
          onClick={concluir}
          disabled={!podeConcluir}
        >
          {salvando ? 'Salvando…' : 'Concluir conferência'}
        </button>
      </div>
    </Folha>
  );
}

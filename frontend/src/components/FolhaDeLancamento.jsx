/**
 * ===============================================================
 * Cadastro e edição de lançamento
 *
 * A tela mais usada do app inteiro — e por isso a que mais
 * merece cuidado com o número de toques.
 *
 * O caminho curto é: abrir, digitar o valor, digitar a descrição,
 * salvar. Data, perfil, categoria e forma de pagamento já vêm
 * preenchidos com o mais provável, e só aparecem para quem quiser
 * mexer.
 *
 * Parcelamento: quem divide o valor e calcula as datas é
 * lib/cartao.js — o mesmo código coberto por testes. Aqui a gente
 * só chama e manda o lote para o servidor.
 * ===============================================================
 */

import { useMemo, useState } from 'react';

import { gerarParcelas } from '../lib/cartao.js';
import { hoje as hojeDeVerdade } from '../lib/datas.js';
import { formatar } from '../lib/dinheiro.js';
import {
  cartoesDeCredito,
  categoriasDe,
  formasDeUso,
  perfisAtivos,
  podeFazer,
  useDados,
} from '../store/dados.js';
import Aviso from './Aviso.jsx';
import Campo from './Campo.jsx';
import CampoValor from './CampoValor.jsx';
import Folha from './Folha.jsx';

export default function FolhaDeLancamento({ aoFechar, lancamento }) {
  const estado = useDados();
  const { criar, atualizar, criarLote, arquivar, salvando } = estado;

  const editando = Boolean(lancamento);
  const moeda = estado.grupo?.moeda ?? 'BRL';
  const hoje = hojeDeVerdade();

  const [tipo, setTipo] = useState(lancamento?.tipo ?? 'despesa');

  // Receita e despesa têm listas próprias: categoria de salário
  // não serve para gasto, e não se recebe por cartão de crédito.
  const categorias = useMemo(() => categoriasDe(estado, tipo), [estado, tipo]);
  const formas = useMemo(
    () => formasDeUso(estado, tipo === 'receita' ? 'recebimento' : 'pagamento'),
    [estado, tipo],
  );
  const cartoes = useMemo(() => cartoesDeCredito(estado), [estado]);
  const perfis = useMemo(() => perfisAtivos(estado), [estado]);

  const [valor, setValor] = useState(lancamento?.valor ?? null);
  const [descricao, setDescricao] = useState(lancamento?.descricao ?? '');
  const [data, setData] = useState(lancamento?.data ?? hoje);
  const [categoriaId, setCategoriaId] = useState(lancamento?.categoria_id ?? '');
  const [formaId, setFormaId] = useState(lancamento?.forma_pagamento_id ?? '');
  const [perfilId, setPerfilId] = useState(lancamento?.perfil_id ?? estado.perfil?.id ?? '');
  const [compartilhado, setCompartilhado] = useState(lancamento?.compartilhado ?? false);
  const [parcelas, setParcelas] = useState(lancamento?.parcelas?.total ?? 1);
  const [observacao, setObservacao] = useState(lancamento?.observacao ?? '');
  const [mostrarMais, setMostrarMais] = useState(false);
  const [erro, setErro] = useState(null);
  const [confirmandoArquivar, setConfirmandoArquivar] = useState(false);

  async function arquivarLancamento() {
    setErro(null);
    try {
      await arquivar('lancamentos', lancamento.id);
      aoFechar();
    } catch (falha) {
      setErro(falha.message);
    }
  }

  const ehCartaoDeCredito = cartoes.some((c) => c.id === formaId);
  const podeParcelar = tipo === 'despesa' && ehCartaoDeCredito && !editando;
  const parcelando = podeParcelar && parcelas > 1;

  // Escolher outra pessoa é uma permissão à parte.
  const podeEscolherPerfil = podeFazer(estado, 'lancar_por_outros') && perfis.length > 1;

  /**
   * Trocar de tipo invalida o que já estava escolhido.
   *
   * Sem isso, marcar "receita" depois de escolher a categoria
   * "Mercado" mandaria para o servidor uma combinação que ele
   * recusa — e o erro apareceria só no fim, sem explicação.
   */
  function trocarTipo(novo) {
    if (novo === tipo) return;
    setTipo(novo);
    setCategoriaId('');
    setFormaId('');
    setParcelas(1);
    if (novo === 'receita') setCompartilhado(false);
  }

  const valorValido = typeof valor === 'number' && valor > 0;
  const podeSalvar = valorValido && descricao.trim().length > 0 && !salvando;

  async function enviar(evento) {
    evento.preventDefault();
    setErro(null);

    const base = {
      tipo,
      valor,
      data,
      descricao: descricao.trim(),
      perfil_id: perfilId,
      categoria_id: categoriaId || null,
      forma_pagamento_id: formaId || null,
      compartilhado: tipo === 'despesa' ? compartilhado : false,
      observacao: observacao.trim() || null,
    };

    try {
      if (editando) {
        await atualizar('lancamentos', lancamento.id, {
          ...base,
          // O parcelamento de um lançamento existente não muda
          // por aqui: mexer nele significaria recriar o grupo
          // inteiro de parcelas.
          parcelas: lancamento.parcelas ?? null,
        });
      } else if (parcelando) {
        const gerados = gerarParcelas({
          valorTotal: valor,
          quantidade: Number(parcelas),
          dataDaCompra: data,
          idGrupo: `p-${Date.now()}`,
          modelo: base,
        });

        // O servidor gera os ids de verdade; os do modelo servem
        // só para a chave do React na lista.
        await criarLote(gerados.map(({ id, ...resto }) => resto));
      } else {
        await criar('lancamentos', { ...base, parcelas: null });
      }

      aoFechar();
    } catch (falha) {
      setErro(falha.message);
    }
  }

  return (
    <Folha titulo={editando ? 'Editar lançamento' : 'Novo lançamento'} aoFechar={aoFechar}>
      <form className="formulario" onSubmit={enviar}>
        {/* ---- Despesa ou receita ---- */}
        <div className="segmentos" role="group" aria-label="Tipo do lançamento">
          <button
            type="button"
            className="segmento"
            aria-pressed={tipo === 'despesa'}
            onClick={() => trocarTipo('despesa')}
          >
            Despesa
          </button>
          <button
            type="button"
            className="segmento"
            aria-pressed={tipo === 'receita'}
            onClick={() => trocarTipo('receita')}
          >
            Receita
          </button>
        </div>

        <CampoValor
          id="valor"
          rotulo="Valor"
          valor={valor}
          aoMudar={setValor}
          moeda={moeda}
          autoFocus
        />

        <Campo id="descricao" rotulo="Descrição">
          <input
            id="descricao"
            className="entrada"
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder={tipo === 'despesa' ? 'Ex.: Mercado' : 'Ex.: Salário'}
            maxLength={120}
            autoComplete="off"
            required
          />
        </Campo>

        <Campo id="data" rotulo="Data">
          <input
            id="data"
            className="entrada"
            type="date"
            value={data}
            max="2200-12-31"
            onChange={(e) => setData(e.target.value)}
            required
          />
        </Campo>

        <Campo id="categoria" rotulo="Categoria">
          <select
            id="categoria"
            className="entrada"
            value={categoriaId}
            onChange={(e) => setCategoriaId(e.target.value)}
          >
            <option value="">Sem categoria</option>
            {categorias.map((categoria) => (
              <option key={categoria.id} value={categoria.id}>
                {categoria.icone} {categoria.nome}
              </option>
            ))}
          </select>
        </Campo>

        <Campo
          id="forma"
          rotulo={tipo === 'receita' ? 'Forma de recebimento' : 'Forma de pagamento'}
          dica={
            formas.length === 0
              ? tipo === 'receita'
                ? 'Nenhuma forma marcada para receber. Cadastre em Contas e cartões.'
                : 'Nenhuma forma marcada para pagar. Cadastre em Contas e cartões.'
              : undefined
          }
        >
          <select
            id="forma"
            className="entrada"
            value={formaId}
            onChange={(e) => {
              setFormaId(e.target.value);
              // Trocar para uma forma que não é cartão desfaz o
              // parcelamento, senão ficaria um estado impossível.
              if (!cartoes.some((c) => c.id === e.target.value)) setParcelas(1);
            }}
          >
            <option value="">Não informada</option>
            {formas.map((forma) => (
              <option key={forma.id} value={forma.id}>
                {forma.nome}
              </option>
            ))}
          </select>
        </Campo>

        {/* ---- Parcelamento ---- */}
        {podeParcelar && (
          <Campo
            id="parcelas"
            rotulo="Parcelas"
            dica={
              parcelando && valorValido
                ? `${parcelas}x de ${formatar(Math.floor(valor / parcelas), { moeda })} ` +
                  `(a primeira absorve os centavos que sobram)`
                : 'Compra à vista fica em 1x.'
            }
          >
            <select
              id="parcelas"
              className="entrada"
              value={parcelas}
              onChange={(e) => setParcelas(Number(e.target.value))}
            >
              {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}x
                </option>
              ))}
            </select>
          </Campo>
        )}

        {/* ---- Despesa compartilhada ---- */}
        {tipo === 'despesa' && (
          <label className="caixa">
            <input
              type="checkbox"
              checked={compartilhado}
              onChange={(e) => setCompartilhado(e.target.checked)}
            />
            <span>
              <span className="caixa__titulo">Despesa compartilhada</span>
              <span className="caixa__dica">
                Mercado, luz, aluguel — sai do bolso comum, e não do seu limite pessoal.
              </span>
            </span>
          </label>
        )}

        {/* ---- Campos menos usados ---- */}
        {!mostrarMais ? (
          <button
            type="button"
            className="botao botao--fantasma"
            onClick={() => setMostrarMais(true)}
          >
            Mais opções
          </button>
        ) : (
          <>
            {podeEscolherPerfil && (
              <Campo id="perfil" rotulo="De quem é este lançamento">
                <select
                  id="perfil"
                  className="entrada"
                  value={perfilId}
                  onChange={(e) => setPerfilId(e.target.value)}
                >
                  {perfis.map((perfil) => (
                    <option key={perfil.id} value={perfil.id}>
                      {perfil.nome}
                    </option>
                  ))}
                </select>
              </Campo>
            )}

            <Campo id="observacao" rotulo="Observação">
              <textarea
                id="observacao"
                className="entrada"
                rows={3}
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                maxLength={500}
                placeholder="Opcional"
              />
            </Campo>
          </>
        )}

        {erro && <Aviso tipo="erro">{erro}</Aviso>}

        <button type="submit" className="botao botao--destaque botao--grande" disabled={!podeSalvar}>
          {salvando
            ? 'Salvando…'
            : parcelando
              ? `Salvar ${parcelas} parcelas`
              : editando
                ? 'Salvar alterações'
                : 'Salvar'}
        </button>

        {/* ---- Arquivar ---- */}
        {editando &&
          (confirmandoArquivar ? (
            <Aviso tipo="informacao">
              <strong>Arquivar este lançamento?</strong>
              <p style={{ margin: '6px 0 12px', fontSize: 13.5 }}>
                Ele sai das listas, mas continua guardado — os resumos dos meses anteriores
                precisam continuar batendo com o que você já leu.
              </p>
              <div className="linha-botoes">
                <button
                  type="button"
                  className="botao"
                  onClick={arquivarLancamento}
                  disabled={salvando}
                  style={{ color: 'var(--perigo)' }}
                >
                  Sim, arquivar
                </button>
                <button
                  type="button"
                  className="botao botao--fantasma"
                  onClick={() => setConfirmandoArquivar(false)}
                >
                  Cancelar
                </button>
              </div>
            </Aviso>
          ) : (
            <button
              type="button"
              className="botao botao--fantasma"
              style={{ color: 'var(--perigo)' }}
              onClick={() => setConfirmandoArquivar(true)}
              disabled={salvando}
            >
              Arquivar lançamento
            </button>
          ))}
      </form>
    </Folha>
  );
}

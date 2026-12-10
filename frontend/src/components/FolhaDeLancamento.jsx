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
import { formatar, ratearPorPesos } from '../lib/dinheiro.js';
import { contasDoPatrimonio } from '../lib/patrimonio.js';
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
import CampoResponsavel, {
  diferencaDaDivisao,
  montarDivisao,
} from './CampoResponsavel.jsx';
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
  /**
   * Quem sente esta despesa no limite. Comeca com o dono; editar
   * um lancamento ja dividido reabre com as mesmas pessoas.
   */
  const [participantes, setParticipantes] = useState(() =>
    Array.isArray(lancamento?.divisao) && lancamento.divisao.length > 0
      ? lancamento.divisao.map((parte) => parte.perfil_id)
      : [lancamento?.perfil_id ?? estado.perfil?.id ?? ''].filter(Boolean),
  );
  const [divisaoManual, setDivisaoManual] = useState(() => {
    if (!Array.isArray(lancamento?.divisao) || lancamento.divisao.length < 2) return false;
    // Reabre no modo manual so se as partes nao eram iguais.
    const primeira = lancamento.divisao[0].valor;
    return lancamento.divisao.some((parte) => Math.abs(parte.valor - primeira) > 1);
  });
  const [valoresManuais, setValoresManuais] = useState(() =>
    Object.fromEntries((lancamento?.divisao ?? []).map((parte) => [parte.perfil_id, parte.valor])),
  );
  const [parcelas, setParcelas] = useState(lancamento?.parcelas?.total ?? 1);
  const [observacao, setObservacao] = useState(lancamento?.observacao ?? '');

  /**
   * De qual banco sai (despesa) ou em qual entra (receita).
   *
   * No lançamento novo, vem marcado o banco que esta pessoa usou da
   * última vez para o mesmo tipo — na maioria das vezes é só
   * conferir. `undefined` quer dizer "ainda não mexeu: use a
   * sugestão"; '' é a escolha explícita de nenhum banco.
   */
  const contas = useMemo(() => contasDoPatrimonio(estado.patrimonio), [estado.patrimonio]);
  const [contaEscolhida, setContaEscolhida] = useState(
    editando ? (lancamento.conta_id ?? '') : undefined,
  );
  const contaSugerida = useMemo(
    () => sugerirConta(estado.lancamentos, contas, tipo, estado.perfil?.id),
    [estado.lancamentos, contas, tipo, estado.perfil?.id],
  );
  const contaId = contaEscolhida !== undefined ? contaEscolhida : contaSugerida;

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
    // O banco de receber costuma ser outro: volta para a sugestao.
    if (!editando) setContaEscolhida(undefined);
    // Receita nao se divide entre limites: entra inteira.
    if (novo === 'receita') setParticipantes([perfilId].filter(Boolean));
  }

  /**
   * Trocar o dono leva a participacao junto.
   *
   * Sem isto, lancar em nome da outra pessoa deixaria a despesa
   * descontando do limite de quem digitou — exatamente o oposto
   * do que o campo promete.
   */
  function trocarDono(novo) {
    setParticipantes((atuais) =>
      atuais.includes(novo)
        ? atuais
        : [novo, ...atuais.filter((id) => id !== perfilId)],
    );
    setPerfilId(novo);
  }

  const valorValido = typeof valor === 'number' && valor > 0;

  const divisao =
    tipo === 'despesa'
      ? montarDivisao({ participantes, valor, manual: divisaoManual, valoresManuais })
      : null;

  // Divisao manual que nao soma o valor exato nao pode ser salva:
  // o servidor recusaria, e o erro chegaria sem explicacao.
  const divisaoFecha = diferencaDaDivisao(divisao, valor) === 0;

  /**
   * O que e obrigatorio, e por que a tela checa antes do servidor.
   *
   * O servidor recusa de qualquer jeito -- essa e a garantia de
   * verdade. Aqui a checagem existe so para o botao ficar cinza
   * em vez de a pessoa preencher tudo, salvar e levar um erro
   * generico de volta.
   */
  const podeSalvar =
    valorValido &&
    descricao.trim().length > 0 &&
    Boolean(data) &&
    Boolean(categoriaId) &&
    Boolean(formaId) &&
    participantes.length > 0 &&
    divisaoFecha &&
    !salvando;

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
      // Cartao de credito nao mexe no banco na compra: so quando a
      // fatura for paga.
      conta_id: ehCartaoDeCredito ? null : contaId || null,
      divisao: tipo === 'despesa' ? divisao : null,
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

        /**
         * Cada parcela precisa da PRÓPRIA divisão.
         *
         * O modelo carrega a divisão do valor cheio: repeti-la em
         * 12 parcelas faria cada uma somar doze vezes mais que o
         * próprio valor, e o servidor recusaria o lote inteiro.
         * Aqui as proporções são mantidas e reaplicadas sobre o
         * valor de cada parcela, sem perder centavo.
         */
        const comDivisao = gerados.map(({ id, ...parcela }) => {
          if (!divisao) return parcela;

          const partes = ratearPorPesos(
            parcela.valor,
            divisao.map((p) => p.valor),
          );

          return {
            ...parcela,
            divisao: divisao.map((parte, indice) => ({
              perfil_id: parte.perfil_id,
              valor: partes[indice],
            })),
          };
        });

        // O servidor gera os ids de verdade; os do modelo servem
        // só para a chave do React na lista.
        await criarLote(comDivisao);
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
        {/*
          Categoria e forma passaram a ser obrigatórias. Sem
          nenhuma cadastrada, o botão Salvar ficaria cinza para
          sempre e ninguém descobriria o motivo.
        */}
        {(categorias.length === 0 || formas.length === 0) && (
          <Aviso tipo="informacao">
            <strong>Falta um cadastro antes de lançar.</strong>
            <p style={{ margin: '6px 0 0', fontSize: 13.5 }}>
              {categorias.length === 0 &&
                `Nenhuma categoria de ${tipo}. Cadastre em Configurações → Categorias. `}
              {formas.length === 0 &&
                `Nenhuma forma marcada para ${tipo === 'receita' ? 'receber' : 'pagar'}. ` +
                  'Cadastre em Contas e cartões.'}
            </p>
          </Aviso>
        )}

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
            <option value="">Escolha uma categoria</option>
            {categorias.map((categoria) => (
              <option key={categoria.id} value={categoria.id}>
                {categoria.nome}
              </option>
            ))}
          </select>
        </Campo>

        <Campo
          id="forma"
          rotulo={tipo === 'receita' ? 'Forma de recebimento' : 'Forma de pagamento'}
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
            <option value="">Escolha uma forma</option>
            {formas.map((forma) => (
              <option key={forma.id} value={forma.id}>
                {forma.nome}
              </option>
            ))}
          </select>
        </Campo>

        {/* ---- Banco ---- */}
        {contas.length > 0 &&
          (ehCartaoDeCredito ? (
            <p className="campo__dica" style={{ marginTop: -6 }}>
              No cartão de crédito, o dinheiro sai do banco quando a fatura é paga.
            </p>
          ) : (
            <Campo
              id="conta"
              rotulo={tipo === 'receita' ? 'Entra em' : 'Sai de'}
              dica="O saldo deste banco no Patrimônio muda sozinho."
            >
              <select
                id="conta"
                className="entrada"
                value={contaId}
                onChange={(e) => setContaEscolhida(e.target.value)}
              >
                <option value="">Nenhum banco (não mexe no saldo)</option>
                {contas.map((conta) => (
                  <option key={conta.id} value={conta.id}>
                    {conta.nome}
                  </option>
                ))}
              </select>
            </Campo>
          ))}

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

        {/* ---- Responsável ---- */}
        {podeEscolherPerfil && (
          <CampoResponsavel
            tipo={tipo}
            perfis={perfis}
            moeda={moeda}
            valor={valor}
            participantes={participantes}
            aoMudarParticipantes={setParticipantes}
            manual={divisaoManual}
            aoMudarManual={setDivisaoManual}
            valoresManuais={valoresManuais}
            aoMudarValoresManuais={setValoresManuais}
          />
        )}

        <Campo id="observacao" rotulo="Observação" dica="Opcional.">
          <textarea
            id="observacao"
            className="entrada"
            rows={3}
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
            maxLength={500}
          />
        </Campo>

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

/**
 * O banco que vem marcado num lançamento novo.
 *
 * O último que esta pessoa usou para o mesmo tipo (despesa ou
 * receita), se ele ainda existir. Sem histórico e com um banco só,
 * é ele. Sem histórico e com vários, nenhum: chutar errado seria
 * pior do que deixar a pessoa escolher.
 */
function sugerirConta(lancamentos, contas, tipo, perfilId) {
  const ids = new Set(contas.map((c) => c.id));

  const ultimo = (lancamentos ?? [])
    .filter(
      (l) => !l.arquivado && l.tipo === tipo && ids.has(l.conta_id) && l.perfil_id === perfilId,
    )
    .sort((a, b) => ((a.criado_em ?? '') < (b.criado_em ?? '') ? 1 : -1))[0];

  if (ultimo) return ultimo.conta_id;
  return contas.length === 1 ? contas[0].id : '';
}

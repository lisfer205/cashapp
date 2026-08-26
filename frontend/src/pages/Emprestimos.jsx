/**
 * ===============================================================
 * Empréstimos
 *
 * Duas abas: quem me deve e a quem eu devo.
 *
 * Empréstimo não é despesa nem receita — emprestar R$ 500 não te
 * deixou mais pobre, trocou dinheiro por um crédito. Por isso ele
 * não aparece no limite de gastos do mês; só no patrimônio.
 * ===============================================================
 */

import { useMemo, useState } from 'react';

import Aviso from '../components/Aviso.jsx';
import BarraDeProgresso from '../components/BarraDeProgresso.jsx';
import Campo from '../components/Campo.jsx';
import CampoValor from '../components/CampoValor.jsx';
import Folha from '../components/Folha.jsx';
import ListaVazia from '../components/ListaVazia.jsx';
import Metrica from '../components/Metrica.jsx';
import TelaCabecalho from '../components/TelaCabecalho.jsx';
import { hoje as hojeDeVerdade } from '../lib/datas.js';
import {
  SITUACOES,
  nomeDaContraparte,
  totaisDeEmprestimos,
} from '../lib/emprestimos.js';
import { dinheiro, formatarData, percentual } from '../lib/formato.js';
import { ativos, perfisAtivos, podeFazer, useDados } from '../store/dados.js';

export default function Emprestimos() {
  const estado = useDados();
  const hoje = hojeDeVerdade();
  const moeda = estado.grupo?.moeda ?? 'BRL';
  const admin = podeFazer(estado, 'gerenciar_emprestimos');

  const [aba, setAba] = useState('emprestei');
  const [cadastrando, setCadastrando] = useState(false);
  const [editando, setEditando] = useState(null);
  const [pagando, setPagando] = useState(null);

  const lista = useMemo(() => ativos(estado.emprestimos), [estado.emprestimos]);
  const totais = useMemo(() => totaisDeEmprestimos(lista, hoje), [lista, hoje]);

  const visiveis = aba === 'emprestei' ? totais.meDevem : totais.euDevo;

  return (
    <>
      <TelaCabecalho
        titulo="Empréstimos"
        voltarPara="/mais"
        acoes={
          admin && (
            <button type="button" className="botao" onClick={() => setCadastrando(true)}>
              + Novo
            </button>
          )
        }
      />

      <div className="metricas" style={{ marginBottom: 18 }}>
        <Metrica
          rotulo="Me devem"
          valor={dinheiro(totais.aReceber, moeda)}
          tom={totais.aReceber > 0 ? 'positivo' : undefined}
        />
        <Metrica
          rotulo="Eu devo"
          valor={dinheiro(totais.aPagar, moeda)}
          tom={totais.aPagar > 0 ? 'negativo' : undefined}
        />
      </div>

      {totais.atrasados.length > 0 && (
        <div className="aviso-topo">
          <Aviso tipo="erro">
            {totais.atrasados.length === 1
              ? 'Um empréstimo passou do prazo combinado.'
              : `${totais.atrasados.length} empréstimos passaram do prazo combinado.`}
          </Aviso>
        </div>
      )}

      <div className="abas" role="tablist">
        <button
          type="button"
          role="tab"
          className="aba"
          aria-selected={aba === 'emprestei'}
          onClick={() => setAba('emprestei')}
        >
          Me devem ({totais.meDevem.length})
        </button>
        <button
          type="button"
          role="tab"
          className="aba"
          aria-selected={aba === 'peguei_emprestado'}
          onClick={() => setAba('peguei_emprestado')}
        >
          Eu devo ({totais.euDevo.length})
        </button>
      </div>

      {visiveis.length === 0 ? (
        <ListaVazia
          icone="🤝"
          titulo={aba === 'emprestei' ? 'Ninguém te deve nada' : 'Você não deve nada'}
          texto="Registre um empréstimo para não depender da memória depois."
          acao={
            admin && (
              <button
                type="button"
                className="botao botao--destaque"
                onClick={() => setCadastrando(true)}
              >
                Registrar empréstimo
              </button>
            )
          }
        />
      ) : (
        <div className="pilha">
          {visiveis.map((detalhe) => (
            <CartaoDeEmprestimo
              key={detalhe.emprestimo.id}
              detalhe={detalhe}
              perfis={estado.perfis}
              moeda={moeda}
              admin={admin}
              aoEditar={() => setEditando(detalhe.emprestimo)}
              aoPagar={() => setPagando(detalhe.emprestimo)}
            />
          ))}
        </div>
      )}

      {(cadastrando || editando) && (
        <FolhaDeEmprestimo
          emprestimo={editando}
          direcaoInicial={aba}
          aoFechar={() => {
            setCadastrando(false);
            setEditando(null);
          }}
        />
      )}

      {pagando && <FolhaDePagamento emprestimo={pagando} aoFechar={() => setPagando(null)} />}
    </>
  );
}

function CartaoDeEmprestimo({ detalhe, perfis, moeda, admin, aoEditar, aoPagar }) {
  const { emprestimo, pago, saldo, percentualPago, situacao, atrasado } = detalhe;
  const nome = nomeDaContraparte(emprestimo, perfis);

  return (
    <div className="cartao">
      <div className="entre" style={{ marginBottom: 14 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 16, fontWeight: 600 }}>{nome}</div>
          <div className="dispositivos__detalhe">
            {formatarData(emprestimo.data)} · {SITUACOES[situacao]?.rotulo ?? situacao}
            {atrasado ? ' · atrasado' : ''}
          </div>
        </div>

        {admin && (
          <button
            type="button"
            className="botao botao--fantasma"
            style={{ padding: '6px 10px' }}
            onClick={aoEditar}
            aria-label={`Editar empréstimo de ${nome}`}
          >
            ✎
          </button>
        )}
      </div>

      <BarraDeProgresso
        rotulo="Pago"
        valor={`${dinheiro(pago, moeda)} de ${dinheiro(emprestimo.valor_original, moeda)}`}
        percentual={percentualPago}
        tom={situacao === 'quitado' ? 'sucesso' : atrasado ? 'perigo' : 'destaque'}
        rodapeEsquerda={percentual(percentualPago)}
        rodapeDireita={saldo > 0 ? `${dinheiro(saldo, moeda)} em aberto` : 'quitado'}
      />

      {emprestimo.prazo_acordado && (
        <div className="linhas" style={{ marginTop: 14 }}>
          <div className="linha">
            <span className="linha__rotulo">Prazo combinado</span>
            <span className="linha__valor">{formatarData(emprestimo.prazo_acordado)}</span>
          </div>
        </div>
      )}

      {emprestimo.observacao && (
        <p className="campo__dica" style={{ marginTop: 12 }}>
          {emprestimo.observacao}
        </p>
      )}

      {saldo > 0 && admin && (
        <button type="button" className="botao" style={{ marginTop: 16 }} onClick={aoPagar}>
          Registrar pagamento
        </button>
      )}

      {(emprestimo.pagamentos ?? []).length > 0 && (
        <ul className="lista" style={{ marginTop: 12 }}>
          {[...emprestimo.pagamentos].reverse().map((pagamento, indice) => (
            <li key={`${pagamento.data}-${indice}`}>
              <div className="item" style={{ padding: '8px 10px' }}>
                <span className="item__texto">
                  <span className="item__titulo" style={{ fontSize: 13.5 }}>
                    {formatarData(pagamento.data)}
                  </span>
                </span>
                <span className="item__valor">{dinheiro(pagamento.valor, moeda)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FolhaDeEmprestimo({ emprestimo, direcaoInicial, aoFechar }) {
  const estado = useDados();
  const { criar, atualizar, arquivar, salvando } = estado;
  const moeda = estado.grupo?.moeda ?? 'BRL';
  const hoje = hojeDeVerdade();
  const perfis = perfisAtivos(estado);

  const editando = Boolean(emprestimo);

  const [direcao, setDirecao] = useState(emprestimo?.direcao ?? direcaoInicial ?? 'emprestei');
  const [tipoContraparte, setTipoContraparte] = useState(
    emprestimo?.contraparte?.tipo ?? 'externo',
  );
  const [nomeExterno, setNomeExterno] = useState(emprestimo?.contraparte?.nome ?? '');
  const [perfilId, setPerfilId] = useState(emprestimo?.contraparte?.perfil_id ?? perfis[0]?.id ?? '');
  const [valor, setValor] = useState(emprestimo?.valor_original ?? null);
  const [data, setData] = useState(emprestimo?.data ?? hoje);
  const [prazo, setPrazo] = useState(emprestimo?.prazo_acordado ?? '');
  const [observacao, setObservacao] = useState(emprestimo?.observacao ?? '');
  const [erro, setErro] = useState(null);
  const [confirmando, setConfirmando] = useState(false);

  const podeSalvar =
    typeof valor === 'number' &&
    valor > 0 &&
    (tipoContraparte === 'perfil' ? Boolean(perfilId) : nomeExterno.trim().length > 0) &&
    !salvando;

  async function enviar(evento) {
    evento.preventDefault();
    setErro(null);

    const dados = {
      direcao,
      contraparte:
        tipoContraparte === 'perfil'
          ? { tipo: 'perfil', perfil_id: perfilId }
          : { tipo: 'externo', nome: nomeExterno.trim() },
      valor_original: valor,
      data,
      prazo_acordado: prazo || null,
      observacao: observacao.trim() || null,
    };

    try {
      if (editando) await atualizar('emprestimos', emprestimo.id, dados);
      else await criar('emprestimos', dados);
      aoFechar();
    } catch (falha) {
      setErro(falha.message);
    }
  }

  return (
    <Folha titulo={editando ? 'Editar empréstimo' : 'Novo empréstimo'} aoFechar={aoFechar}>
      <form className="formulario" onSubmit={enviar}>
        <div className="segmentos" role="group" aria-label="Direção do empréstimo">
          <button
            type="button"
            className="segmento"
            aria-pressed={direcao === 'emprestei'}
            onClick={() => setDirecao('emprestei')}
          >
            Eu emprestei
          </button>
          <button
            type="button"
            className="segmento"
            aria-pressed={direcao === 'peguei_emprestado'}
            onClick={() => setDirecao('peguei_emprestado')}
          >
            Peguei emprestado
          </button>
        </div>

        <CampoValor
          id="valor-emprestimo"
          rotulo="Valor"
          valor={valor}
          aoMudar={setValor}
          moeda={moeda}
          autoFocus
        />

        {perfis.length > 1 && (
          <Campo id="tipo-contraparte" rotulo="Com quem">
            <select
              id="tipo-contraparte"
              className="entrada"
              value={tipoContraparte}
              onChange={(e) => setTipoContraparte(e.target.value)}
            >
              <option value="externo">Alguém de fora do grupo</option>
              <option value="perfil">Alguém do grupo</option>
            </select>
          </Campo>
        )}

        {tipoContraparte === 'perfil' ? (
          <Campo id="perfil-contraparte" rotulo="Quem">
            <select
              id="perfil-contraparte"
              className="entrada"
              value={perfilId}
              onChange={(e) => setPerfilId(e.target.value)}
            >
              {perfis.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </Campo>
        ) : (
          <Campo id="nome-contraparte" rotulo="Nome">
            <input
              id="nome-contraparte"
              className="entrada"
              value={nomeExterno}
              onChange={(e) => setNomeExterno(e.target.value)}
              placeholder="Ex.: João"
              maxLength={60}
              required
            />
          </Campo>
        )}

        <Campo id="data-emprestimo" rotulo="Data">
          <input
            id="data-emprestimo"
            className="entrada"
            type="date"
            value={data}
            onChange={(e) => setData(e.target.value)}
            required
          />
        </Campo>

        <Campo id="prazo-emprestimo" rotulo="Prazo combinado" dica="Opcional.">
          <input
            id="prazo-emprestimo"
            className="entrada"
            type="date"
            value={prazo}
            onChange={(e) => setPrazo(e.target.value)}
          />
        </Campo>

        <Campo id="obs-emprestimo" rotulo="Observação">
          <textarea
            id="obs-emprestimo"
            className="entrada"
            rows={2}
            value={observacao}
            onChange={(e) => setObservacao(e.target.value)}
            maxLength={500}
            placeholder="Opcional"
          />
        </Campo>

        <Aviso tipo="informacao">
          Empréstimo não conta como gasto no seu limite do mês. Ele entra no patrimônio: como valor
          a receber ou como dívida.
        </Aviso>

        {erro && <Aviso tipo="erro">{erro}</Aviso>}

        <button type="submit" className="botao botao--destaque botao--grande" disabled={!podeSalvar}>
          {salvando ? 'Salvando…' : editando ? 'Salvar alterações' : 'Registrar'}
        </button>

        {editando &&
          (confirmando ? (
            <Aviso tipo="informacao">
              <strong>Arquivar este empréstimo?</strong>
              <div className="linha-botoes" style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="botao"
                  style={{ color: 'var(--perigo)' }}
                  disabled={salvando}
                  onClick={async () => {
                    await arquivar('emprestimos', emprestimo.id);
                    aoFechar();
                  }}
                >
                  Sim, arquivar
                </button>
                <button
                  type="button"
                  className="botao botao--fantasma"
                  onClick={() => setConfirmando(false)}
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
              onClick={() => setConfirmando(true)}
            >
              Arquivar
            </button>
          ))}
      </form>
    </Folha>
  );
}

function FolhaDePagamento({ emprestimo, aoFechar }) {
  const estado = useDados();
  const { pagarEmprestimo, salvando } = estado;
  const moeda = estado.grupo?.moeda ?? 'BRL';
  const hoje = hojeDeVerdade();

  const pago = (emprestimo.pagamentos ?? []).reduce((soma, p) => soma + p.valor, 0);
  const saldo = Math.max(emprestimo.valor_original - pago, 0);

  const [valor, setValor] = useState(saldo);
  const [data, setData] = useState(hoje);
  const [erro, setErro] = useState(null);

  const podeSalvar = typeof valor === 'number' && valor > 0 && !salvando;

  async function enviar(evento) {
    evento.preventDefault();
    setErro(null);

    try {
      await pagarEmprestimo(emprestimo.id, { data, valor });
      aoFechar();
    } catch (falha) {
      setErro(falha.message);
    }
  }

  return (
    <Folha titulo="Registrar pagamento" aoFechar={aoFechar}>
      <form className="formulario" onSubmit={enviar}>
        <p className="campo__dica">Saldo em aberto: {dinheiro(saldo, moeda)}.</p>

        <CampoValor
          id="valor-pagamento"
          rotulo="Valor pago"
          valor={valor}
          aoMudar={setValor}
          moeda={moeda}
          autoFocus
        />

        <Campo id="data-pagamento" rotulo="Data">
          <input
            id="data-pagamento"
            className="entrada"
            type="date"
            value={data}
            onChange={(e) => setData(e.target.value)}
            required
          />
        </Campo>

        {erro && <Aviso tipo="erro">{erro}</Aviso>}

        <button type="submit" className="botao botao--destaque botao--grande" disabled={!podeSalvar}>
          {salvando ? 'Salvando…' : 'Registrar'}
        </button>
      </form>
    </Folha>
  );
}

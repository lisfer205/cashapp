/**
 * ===============================================================
 * Patrimônio
 *
 * O que você tem, como numa planilha: quanto há em cada banco, os
 * investimentos, os bens e os objetos de valor. Uma linha por coisa,
 * agrupadas por tipo, com o total de cada grupo e o total geral.
 *
 * Cadastrar pede três coisas: o tipo, o nome e quanto vale. Para
 * atualizar o saldo, toca no item e muda o valor; o histórico é
 * guardado sozinho (é ele que desenha o gráfico de evolução).
 *
 * Saíram da tela, de propósito, para ficar simples: data e preço de
 * compra, variação anual automática e "de quem é" (é tudo do
 * grupo). Bens antigos que já tinham esses dados continuam com
 * eles: editar não apaga nada.
 *
 * Formas escolhidas para o que sobrou:
 *   - o total é um NÚMERO, não um gráfico
 *   - a evolução é uma linha de uma série só, sem legenda
 * ===============================================================
 */

import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import Aviso from '../components/Aviso.jsx';
import CampoValor from '../components/CampoValor.jsx';
import FolhaDeConferencia from '../components/FolhaDeConferencia.jsx';
import Campo from '../components/Campo.jsx';
import Folha from '../components/Folha.jsx';
import Icone from '../components/Icone.jsx';
import ListaVazia from '../components/ListaVazia.jsx';
import TelaCabecalho from '../components/TelaCabecalho.jsx';
import { adicionarMeses, fimDoMes, formatarData, hoje as hojeDeVerdade } from '../lib/datas.js';
import { conferenciaPendente, ultimaConferencia } from '../lib/conferencia.js';
import { totaisDeEmprestimos } from '../lib/emprestimos.js';
import { dinheiro, dinheiroCurto, formatarCompetencia } from '../lib/formato.js';
import { useMoldura } from '../lib/paleta.js';
import {
  TIPOS_DE_PATRIMONIO,
  TIPOS_SIMPLES,
  bensPorGrupo,
  comMovimentos,
  grupoDoTipo,
  patrimonioLiquido,
  valorEhEstimado,
  valorEm,
} from '../lib/patrimonio.js';
import { ativos, podeFazer, useDados } from '../store/dados.js';

/** Saldo em aberto dos empréstimos numa data passada. */
function emprestimosEm(emprestimos, data) {
  let aReceber = 0;
  let aPagar = 0;

  for (const emprestimo of emprestimos) {
    if (emprestimo.arquivado || emprestimo.data > data) continue;

    const pago = (emprestimo.pagamentos ?? [])
      .filter((p) => p.data <= data)
      .reduce((soma, p) => soma + p.valor, 0);

    const saldo = Math.max(emprestimo.valor_original - pago, 0);
    if (emprestimo.direcao === 'emprestei') aReceber += saldo;
    else aPagar += saldo;
  }

  return { aReceber, aPagar };
}

export default function Patrimonio() {
  const estado = useDados();
  const hoje = hojeDeVerdade();
  const moeda = estado.grupo?.moeda ?? 'BRL';
  const admin = podeFazer(estado, 'gerenciar_patrimonio');

  // null = fechado; 'novo' = cadastrando; um bem = editando.
  const [aberto, setAberto] = useState(null);
  // A conferência aberta: {contas, competencia} ou null.
  const [conferindo, setConferindo] = useState(null);

  // Os bancos já com o que os lançamentos tiraram e puseram.
  const bens = useMemo(
    () => comMovimentos(ativos(estado.patrimonio), estado.lancamentos, estado.formas_pagamento),
    [estado.patrimonio, estado.lancamentos, estado.formas_pagamento],
  );

  const emprestimosHoje = useMemo(
    () => totaisDeEmprestimos(ativos(estado.emprestimos), hoje),
    [estado.emprestimos, hoje],
  );

  const liquido = useMemo(
    () => patrimonioLiquido(bens, emprestimosHoje, hoje),
    [bens, emprestimosHoje, hoje],
  );

  const grupos = useMemo(() => bensPorGrupo(bens, hoje), [bens, hoje]);

  /** Últimos doze fechamentos de mês. */
  const serie = useMemo(() => {
    const pontos = [];

    for (let atras = 11; atras >= 0; atras -= 1) {
      const data = atras === 0 ? hoje : fimDoMes(adicionarMeses(hoje, -atras));
      const emprestimos = emprestimosEm(estado.emprestimos, data);
      const naData = patrimonioLiquido(bens, emprestimos, data);
      pontos.push({ competencia: data.slice(0, 7), liquido: naData.liquido });
    }

    return pontos;
  }, [bens, estado.emprestimos, hoje]);

  const cores = useMoldura();
  const temEmprestimos = liquido.aReceber > 0 || liquido.dividas > 0;

  return (
    <>
      <TelaCabecalho
        titulo="Patrimônio"
        voltarPara="/mais"
        acoes={
          admin && (
            <button type="button" className="botao" onClick={() => setAberto('novo')}>
              <Icone nome="mais_um" tamanho={16} /> Novo
            </button>
          )
        }
      />

      {bens.length === 0 && !temEmprestimos ? (
        <ListaVazia
          icone="cofrinho"
          titulo="Nada cadastrado ainda"
          texto="Anote quanto você tem em cada banco, seus investimentos e objetos de valor. Uma linha para cada, como numa planilha."
          acao={
            admin && (
              <button
                type="button"
                className="botao botao--destaque"
                onClick={() => setAberto('novo')}
              >
                Cadastrar o primeiro
              </button>
            )
          }
        />
      ) : (
        <div className="pilha">
          {/* ---- O total ---- */}
          <div className="cartao">
            <div className="hero__rotulo">Total</div>
            <div
              className="hero"
              style={{ color: liquido.liquido >= 0 ? 'var(--texto)' : 'var(--perigo)' }}
            >
              {dinheiro(liquido.liquido, moeda)}
            </div>

            {/* Empréstimos só entram na conversa se existirem. */}
            {temEmprestimos && (
              <p className="campo__dica" style={{ marginTop: 8 }}>
                {dinheiro(liquido.bens, moeda)} em bens
                {liquido.aReceber > 0 && ` + ${dinheiro(liquido.aReceber, moeda)} a receber`}
                {liquido.dividas > 0 && ` − ${dinheiro(liquido.dividas, moeda)} de dívidas`}
              </p>
            )}
          </div>

          {/* ---- Um bloco por tipo ---- */}
          {grupos.map((grupo) => (
            <div className="cartao" key={grupo.grupo}>
              <div className="entre" style={{ marginBottom: 6 }}>
                <div className="cartao__titulo" style={{ margin: 0 }}>
                  {grupo.rotulo}
                </div>
                <span className="numero" style={{ fontWeight: 650 }}>
                  {dinheiro(grupo.total, moeda)}
                </span>
              </div>

              {grupo.grupo === 'conta' && (
                <ConferenciaDosBancos
                  bancos={grupo.itens.map((item) => item.bem)}
                  admin={admin}
                  aoConferir={setConferindo}
                />
              )}

              <ul className="lista">
                {grupo.itens.map(({ bem, valor }) => (
                  <li key={bem.id}>
                    <button
                      type="button"
                      className="item"
                      onClick={() => admin && setAberto(bem)}
                      disabled={!admin}
                    >
                      <span className="item__icone">
                        <Icone
                          nome={TIPOS_DE_PATRIMONIO[bem.tipo]?.icone ?? grupo.icone}
                          tamanho={22}
                        />
                      </span>
                      <span className="item__texto">
                        <span className="item__titulo">{bem.nome}</span>
                      </span>
                      <span className="item__valor">
                        {valorEhEstimado(bem, hoje) ? '~' : ''}
                        {dinheiro(valor, moeda)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {/* ---- Evolução ---- */}
          {bens.length > 0 && (
            <div className="cartao">
              <div className="cartao__titulo">Evolução nos últimos 12 meses</div>

              <div className="grafico">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={serie} margin={{ top: 8, right: 10, bottom: 4, left: 0 }}>
                    <CartesianGrid stroke={cores.grade} vertical={false} />
                    <XAxis
                      dataKey="competencia"
                      tickFormatter={(c) => formatarCompetencia(c).slice(0, 3)}
                      tick={{ fill: cores.tintaSuave, fontSize: 11 }}
                      tickLine={false}
                      axisLine={{ stroke: cores.eixo }}
                      interval="preserveStartEnd"
                      minTickGap={18}
                    />
                    <YAxis
                      tickFormatter={(valor) => dinheiroCurto(valor, moeda)}
                      tick={{ fill: cores.tintaSuave, fontSize: 11 }}
                      tickLine={false}
                      axisLine={false}
                      width={68}
                    />
                    <Tooltip
                      content={<DicaDoGrafico moeda={moeda} />}
                      cursor={{ stroke: cores.eixo, strokeWidth: 1 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="liquido"
                      stroke={cores.destaque}
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 4, strokeWidth: 2, stroke: cores.superficie }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <p className="campo__dica" style={{ marginTop: 8 }}>
                Cada vez que você atualiza um valor, o app guarda o anterior. É isso que desenha
                a linha.
              </p>
            </div>
          )}
        </div>
      )}

      {aberto && (
        <FolhaDeBem
          bem={aberto === 'novo' ? null : aberto}
          aoFechar={() => setAberto(null)}
          aoConferir={(banco) => {
            setAberto(null);
            setConferindo({ contas: [banco], competencia: null });
          }}
        />
      )}

      {conferindo && (
        <FolhaDeConferencia
          contas={conferindo.contas}
          competencia={conferindo.competencia}
          aoFechar={() => setConferindo(null)}
        />
      )}
    </>
  );
}

/**
 * Embaixo do título "Dinheiro no banco": quando foi a última
 * conferência, e o botão de conferir. Se o mês passado ainda não
 * foi conferido, a conferência registra o mês.
 */
function ConferenciaDosBancos({ bancos, admin, aoConferir }) {
  const estado = useDados();
  const hoje = hojeDeVerdade();
  const conferencias = estado.grupo?.conferencias ?? [];
  const pendente = conferenciaPendente({ hoje, conferencias, contas: bancos });
  const ultima = ultimaConferencia(conferencias);
  const quem = estado.perfis.find((p) => p.id === ultima?.perfil_id)?.nome;
  const podeConferir = admin && podeFazer(estado, 'lancar_proprio');

  return (
    <div className="entre" style={{ marginBottom: 8, gap: 12 }}>
      <span className="campo__dica" style={{ margin: 0 }}>
        {pendente
          ? 'Falta conferir o mês passado.'
          : ultima
            ? `Conferido em ${formatarData(ultima.data)}${quem ? ` por ${quem}` : ''}.`
            : 'Ainda não conferido com os bancos.'}
      </span>
      {podeConferir && (
        <button
          type="button"
          className="link-botao"
          onClick={() => aoConferir({ contas: bancos, competencia: pendente })}
        >
          Conferir saldos
        </button>
      )}
    </div>
  );
}

/** Tooltip do gráfico. */
function DicaDoGrafico({ active, payload, label, moeda }) {
  if (!active || !payload?.length) return null;

  return (
    <div className="grafico-dica">
      <div className="grafico-dica__titulo">{formatarCompetencia(label)}</div>
      <div className="grafico-dica__valor">{dinheiro(payload[0].value, moeda)}</div>
    </div>
  );
}

// ---------------------------------------------------------------
// Cadastro e edição: tipo, nome, valor
// ---------------------------------------------------------------

function FolhaDeBem({ bem, aoFechar, aoConferir }) {
  const estado = useDados();
  const { criar, atualizar, arquivar, avaliar, salvando } = estado;
  const moeda = estado.grupo?.moeda ?? 'BRL';
  const hoje = hojeDeVerdade();

  const editando = Boolean(bem);
  const valorDeHoje = bem ? valorEm(bem, hoje) : null;

  // Bem antigo de tipo detalhado (ex.: CDB) mantém o tipo até a
  // pessoa escolher outro botão.
  const [tipo, setTipo] = useState(bem?.tipo ?? 'conta');
  const [nome, setNome] = useState(bem?.nome ?? '');
  const [valor, setValor] = useState(valorDeHoje);
  const [erro, setErro] = useState(null);
  const [confirmando, setConfirmando] = useState(false);

  const info = TIPOS_DE_PATRIMONIO[grupoDoTipo(tipo)];

  /**
   * Banco já cadastrado não tem o saldo trocado à mão: a diferença
   * para o banco de verdade vira um ajuste, pela conferência. Assim
   * nada some sem explicação e tudo continua batendo no centavo.
   */
  const bancoCadastrado =
    editando && grupoDoTipo(bem.tipo) === 'conta' && grupoDoTipo(tipo) === 'conta';
  const podeSalvar = nome.trim().length > 0 && typeof valor === 'number' && !salvando;

  async function enviar(evento) {
    evento.preventDefault();
    setErro(null);

    try {
      if (!editando) {
        await criar('patrimonio', {
          nome: nome.trim(),
          tipo,
          valor_atual: valor,
          // A partir de hoje: antes disso o gráfico não conta o bem.
          data_aquisicao: hoje,
        });
      } else {
        // Nome ou tipo: edição. Os campos que a tela não mostra mais
        // vão de volta como estavam, para não sumirem de bem antigo.
        if (nome.trim() !== bem.nome || tipo !== bem.tipo) {
          await atualizar('patrimonio', bem.id, {
            nome: nome.trim(),
            tipo,
            valor_atual: bem.valor_atual,
            data_aquisicao: bem.data_aquisicao ?? null,
            valor_aquisicao: bem.valor_aquisicao ?? null,
            taxa_variacao_anual: bem.taxa_variacao_anual ?? null,
            observacao: bem.observacao ?? null,
          });
        }
        // Valor: entra no histórico com a data de hoje.
        if (valor !== valorDeHoje) {
          await avaliar(bem.id, { data: hoje, valor });
        }
      }
      aoFechar();
    } catch (falha) {
      setErro(falha.message);
    }
  }

  return (
    <Folha titulo={editando ? bem.nome : 'Novo'} aoFechar={aoFechar}>
      <form className="formulario" onSubmit={enviar}>
        <fieldset className="tipos-de-bem">
          <legend className="campo__rotulo">O que é</legend>
          <div className="tipos-de-bem__grade">
            {TIPOS_SIMPLES.map((chave) => {
              const opcao = TIPOS_DE_PATRIMONIO[chave];
              return (
                <button
                  key={chave}
                  type="button"
                  className="tipo-de-bem"
                  aria-pressed={grupoDoTipo(tipo) === chave}
                  onClick={() => setTipo(chave)}
                >
                  <Icone nome={opcao.icone} tamanho={22} />
                  <span>{opcao.rotulo}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        <Campo id="nome-bem" rotulo="Nome">
          <input
            id="nome-bem"
            className="entrada"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder={info.exemplo}
            maxLength={60}
            required
          />
        </Campo>

        {bancoCadastrado ? (
          <div className="cartao" style={{ padding: 14, boxShadow: 'none' }}>
            <div className="entre">
              <span>Saldo hoje</span>
              <strong className="numero">{dinheiro(valorDeHoje, moeda)}</strong>
            </div>
            <p className="campo__dica" style={{ margin: '6px 0 10px' }}>
              Muda sozinho com os lançamentos deste banco. Não bate com o app do banco? Confira:
              a diferença vira um ajuste.
            </p>
            <button type="button" className="botao" onClick={() => aoConferir(bem)}>
              Conferir com o banco
            </button>
          </div>
        ) : (
          <CampoValor
            id="valor-bem"
            rotulo={info.rotuloValor}
            dica={
              grupoDoTipo(tipo) === 'conta'
                ? 'O saldo de hoje. Depois, os lançamentos com este banco mexem nele sozinhos.'
                : undefined
            }
            valor={valor}
            aoMudar={setValor}
            moeda={moeda}
          />
        )}

        {erro && <Aviso tipo="erro">{erro}</Aviso>}

        <button type="submit" className="botao botao--destaque botao--grande" disabled={!podeSalvar}>
          {salvando ? 'Salvando…' : editando ? 'Salvar' : 'Cadastrar'}
        </button>

        {editando &&
          (confirmando ? (
            <Aviso tipo="informacao">
              <strong>Excluir {bem.nome}?</strong>
              <div className="linha-botoes" style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="botao"
                  style={{ color: 'var(--perigo)' }}
                  disabled={salvando}
                  onClick={async () => {
                    await arquivar('patrimonio', bem.id);
                    aoFechar();
                  }}
                >
                  Sim, excluir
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
              Excluir
            </button>
          ))}
      </form>
    </Folha>
  );
}

/**
 * ===============================================================
 * Patrimônio
 *
 * O que você tem, menos o que você deve.
 *
 * Formas escolhidas:
 *
 *   - o patrimônio líquido é um NÚMERO, não um gráfico. Um valor
 *     único não vira barra
 *
 *   - a evolução é uma linha de uma série só. Uma série dispensa
 *     legenda: o título já diz o que ela é
 *
 *   - a composição é barra ordenada, não pizza. Treze tipos de bem
 *     não cabem numa pizza legível, e a pergunta real é "o que
 *     pesa mais", que barra responde melhor
 *
 * Valores projetados vêm marcados como estimativa na tela. Um
 * carro que se deprecia sozinho no gráfico precisa deixar claro
 * que ninguém foi lá conferir o preço.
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
import Campo from '../components/Campo.jsx';
import CampoValor from '../components/CampoValor.jsx';
import Folha from '../components/Folha.jsx';
import ListaVazia from '../components/ListaVazia.jsx';
import Metrica from '../components/Metrica.jsx';
import Ranking from '../components/Ranking.jsx';
import TelaCabecalho from '../components/TelaCabecalho.jsx';
import { adicionarMeses, fimDoMes, formatarData, hoje as hojeDeVerdade } from '../lib/datas.js';
import { totaisDeEmprestimos } from '../lib/emprestimos.js';
import { dinheiro, dinheiroCurto, formatarCompetencia, percentual } from '../lib/formato.js';
import { corDoPerfil, useMoldura, useTemaAtual } from '../lib/paleta.js';
import {
  TIPOS_DE_PATRIMONIO,
  patrimonioLiquido,
  porBem,
  porTipo,
  rentabilidade,
  valorEhEstimado,
  valorEm,
} from '../lib/patrimonio.js';
import { ativos, perfisAtivos, podeFazer, useDados } from '../store/dados.js';
import Icone from '../components/Icone.jsx';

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
  const tema = useTemaAtual();
  const hoje = hojeDeVerdade();
  const moeda = estado.grupo?.moeda ?? 'BRL';
  const admin = podeFazer(estado, 'gerenciar_patrimonio');

  const [cadastrando, setCadastrando] = useState(false);
  const [editando, setEditando] = useState(null);
  const [avaliando, setAvaliando] = useState(null);

  const bens = useMemo(() => ativos(estado.patrimonio), [estado.patrimonio]);
  const perfis = perfisAtivos(estado);

  const emprestimosHoje = useMemo(
    () => totaisDeEmprestimos(ativos(estado.emprestimos), hoje),
    [estado.emprestimos, hoje],
  );

  const liquido = useMemo(
    () => patrimonioLiquido(bens, emprestimosHoje, hoje),
    [bens, emprestimosHoje, hoje],
  );

  /** Últimos doze fechamentos de mês. */
  const serie = useMemo(() => {
    const pontos = [];

    for (let atras = 11; atras >= 0; atras -= 1) {
      const data = atras === 0 ? hoje : fimDoMes(adicionarMeses(hoje, -atras));
      const emprestimos = emprestimosEm(estado.emprestimos, data);
      const naData = patrimonioLiquido(bens, emprestimos, data);

      pontos.push({
        data,
        competencia: data.slice(0, 7),
        liquido: naData.liquido,
      });
    }

    return pontos;
  }, [bens, estado.emprestimos, hoje]);

  const tipos = useMemo(() => porTipo(bens, hoje), [bens, hoje]);
  const ranking = useMemo(() => porBem(bens, hoje, perfis), [bens, hoje, perfis]);

  const temEstimativa = bens.some((bem) => valorEhEstimado(bem, hoje));
  const cores = useMoldura();

  return (
    <>
      <TelaCabecalho
        titulo="Patrimônio"
        voltarPara="/mais"
        acoes={
          admin && (
            <button type="button" className="botao" onClick={() => setCadastrando(true)}>
              + Novo
            </button>
          )
        }
      />

      {bens.length === 0 && liquido.dividas === 0 && liquido.aReceber === 0 ? (
        <ListaVazia
          icone="cofrinho"
          titulo="Nenhum bem cadastrado"
          texto="Cadastre investimentos, imóveis e veículos para acompanhar seu patrimônio líquido."
          acao={
            admin && (
              <button
                type="button"
                className="botao botao--destaque"
                onClick={() => setCadastrando(true)}
              >
                Cadastrar o primeiro
              </button>
            )
          }
        />
      ) : (
        <div className="pilha">
          {/* ---- O número ---- */}
          <div className="cartao">
            <div className="hero__rotulo">Patrimônio líquido</div>
            <div
              className="hero"
              style={{ color: liquido.liquido >= 0 ? 'var(--texto)' : 'var(--perigo)' }}
            >
              {dinheiro(liquido.liquido, moeda)}
            </div>
            <p className="campo__dica" style={{ marginTop: 8 }}>
              Tudo que você tem, menos tudo que você deve.
            </p>
          </div>

          <div className="metricas">
            <Metrica rotulo="Bens" valor={dinheiro(liquido.bens, moeda)} />
            <Metrica
              rotulo="A receber"
              valor={dinheiro(liquido.aReceber, moeda)}
              detalhe="empréstimos"
            />
            <Metrica
              rotulo="Dívidas"
              valor={dinheiro(liquido.dividas, moeda)}
              tom={liquido.dividas > 0 ? 'negativo' : undefined}
            />
          </div>

          {/* ---- Evolução ---- */}
          <div className="cartao">
            <div className="cartao__titulo">Evolução nos últimos 12 meses</div>

            <div className="grafico">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={serie} margin={{ top: 8, right: 10, bottom: 4, left: 0 }}>
                  {/* Grade sólida e discreta, só na horizontal —
                      linha tracejada lê como "projeção". */}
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
                    // Um ponto em cada mês vira ruído; o ponto
                    // aparece onde o cursor está.
                    dot={false}
                    activeDot={{ r: 4, strokeWidth: 2, stroke: cores.superficie }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="barra__rodape">
              <span>{formatarCompetencia(serie[0].competencia)}</span>
              <span>hoje: {dinheiro(liquido.liquido, moeda)}</span>
            </div>
          </div>

          {/* ---- Composição ---- */}
          {tipos.length > 0 && (
            <div className="cartao">
              <div className="cartao__titulo">Composição por tipo</div>
              <Ranking
                itens={tipos.map((t) => ({
                  chave: t.tipo,
                  nome: t.rotulo,
                  icone: TIPOS_DE_PATRIMONIO[t.tipo]?.icone,
                  valor: t.total,
                }))}
                total={liquido.bens}
                formatarValor={(valor) => dinheiro(valor, moeda)}
              />
            </div>
          )}

          {ranking.length > 1 && (
            <div className="cartao">
              <div className="cartao__titulo">Seus bens, do maior para o menor</div>
              <Ranking
                itens={ranking.map((bem) => ({
                  chave: bem.id,
                  nome: bem.nome,
                  icone: TIPOS_DE_PATRIMONIO[bem.tipo]?.icone,
                  valor: bem.total,
                  // Quem responde pelo bem, na propria linha.
                  detalhe: bem.donos.map((d) => d.nome).join(' · '),
                }))}
                total={liquido.bens}
                formatarValor={(valor) => dinheiro(valor, moeda)}
              />
            </div>
          )}

          {/* ---- Lista ---- */}
          <div className="cartao">
            <div className="cartao__titulo">Seus bens</div>

            {temEstimativa && (
              <div style={{ marginBottom: 14 }}>
                <Aviso tipo="informacao">
                  Valores marcados com ~ são estimativas, projetadas a partir da última avaliação
                  registrada. Atualize o valor real quando souber.
                </Aviso>
              </div>
            )}

            <ul className="lista">
              {bens.map((bem) => {
                const valor = valorEm(bem, hoje);
                const estimado = valorEhEstimado(bem, hoje);
                const retorno = rentabilidade(bem, hoje);
                const info = TIPOS_DE_PATRIMONIO[bem.tipo];

                return (
                  <li key={bem.id}>
                    <button
                      type="button"
                      className="item"
                      onClick={() => admin && setEditando(bem)}
                      disabled={!admin}
                    >
                      <span className="item__icone" style={{ color: 'var(--destaque)' }}>
                        <Icone nome={info?.icone} padrao="pacote" tamanho={22} />
                      </span>

                      <span className="item__texto">
                        <span className="item__titulo">{bem.nome}</span>
                        <span className="item__subtitulo">
                          {info?.rotulo ?? bem.tipo}
                          {retorno.temBase &&
                            ` · ${retorno.ganho >= 0 ? '+' : ''}${percentual(retorno.percentual, 1)}`}
                        </span>
                      </span>

                      <span>
                        <span className="item__valor">
                          {estimado ? '~' : ''}
                          {dinheiro(valor, moeda)}
                        </span>
                        {admin && (
                          <span
                            className="item__extra"
                            role="button"
                            tabIndex={0}
                            onClick={(e) => {
                              e.stopPropagation();
                              setAvaliando(bem);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.stopPropagation();
                                setAvaliando(bem);
                              }
                            }}
                            style={{ color: 'var(--destaque)', cursor: 'pointer' }}
                          >
                            atualizar valor
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      {(cadastrando || editando) && (
        <FolhaDeBem
          bem={editando}
          aoFechar={() => {
            setCadastrando(false);
            setEditando(null);
          }}
        />
      )}

      {avaliando && <FolhaDeAvaliacao bem={avaliando} aoFechar={() => setAvaliando(null)} />}
    </>
  );
}

/** Tooltip do gráfico. Não é a única forma de ler o valor: o
 *  número de hoje aparece escrito abaixo do gráfico. */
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
// Cadastro
// ---------------------------------------------------------------

function FolhaDeBem({ bem, aoFechar }) {
  const estado = useDados();
  const { criar, atualizar, arquivar, salvando } = estado;
  const moeda = estado.grupo?.moeda ?? 'BRL';
  const perfis = perfisAtivos(estado);

  const editando = Boolean(bem);

  const [nome, setNome] = useState(bem?.nome ?? '');
  const [tipo, setTipo] = useState(bem?.tipo ?? 'poupanca');
  /**
   * Responsaveis pelo bem, como no lancamento. Um bem antigo sem
   * lista (era "compartilhado") reabre com todo mundo marcado.
   */
  const [responsaveis, setResponsaveis] = useState(() =>
    Array.isArray(bem?.responsaveis) && bem.responsaveis.length > 0
      ? bem.responsaveis
      : perfis.map((p) => p.id),
  );
  const [valorAtual, setValorAtual] = useState(bem?.valor_atual ?? null);
  const [dataAquisicao, setDataAquisicao] = useState(bem?.data_aquisicao ?? '');
  const [valorAquisicao, setValorAquisicao] = useState(bem?.valor_aquisicao ?? null);
  const [taxa, setTaxa] = useState(bem?.taxa_variacao_anual ?? 0);
  const [erro, setErro] = useState(null);
  const [confirmando, setConfirmando] = useState(false);

  const familia = TIPOS_DE_PATRIMONIO[tipo]?.familia;
  const podeSalvar = nome.trim().length > 0 && typeof valorAtual === 'number' && !salvando;

  async function enviar(evento) {
    evento.preventDefault();
    setErro(null);

    const dados = {
      nome: nome.trim(),
      tipo,
      responsaveis,
      valor_atual: valorAtual,
      data_aquisicao: dataAquisicao || null,
      valor_aquisicao: valorAquisicao ?? null,
      taxa_variacao_anual: Number(taxa) || null,
    };

    try {
      if (editando) await atualizar('patrimonio', bem.id, dados);
      else await criar('patrimonio', dados);
      aoFechar();
    } catch (falha) {
      setErro(falha.message);
    }
  }

  return (
    <Folha titulo={editando ? 'Editar bem' : 'Novo bem'} aoFechar={aoFechar}>
      <form className="formulario" onSubmit={enviar}>
        <Campo id="tipo-bem" rotulo="Tipo">
          <select
            id="tipo-bem"
            className="entrada"
            value={tipo}
            onChange={(e) => setTipo(e.target.value)}
          >
            <optgroup label="Financeiro">
              {Object.entries(TIPOS_DE_PATRIMONIO)
                .filter(([, info]) => info.familia === 'financeiro')
                .map(([valor, info]) => (
                  <option key={valor} value={valor}>
                    {info.rotulo}
                  </option>
                ))}
            </optgroup>
            <optgroup label="Físico">
              {Object.entries(TIPOS_DE_PATRIMONIO)
                .filter(([, info]) => info.familia === 'fisico')
                .map(([valor, info]) => (
                  <option key={valor} value={valor}>
                    {info.rotulo}
                  </option>
                ))}
            </optgroup>
          </select>
        </Campo>

        <Campo id="nome-bem" rotulo="Nome">
          <input
            id="nome-bem"
            className="entrada"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder={familia === 'fisico' ? 'Ex.: Onix 2022' : 'Ex.: Tesouro Selic'}
            maxLength={60}
            required
          />
        </Campo>

        <CampoValor
          id="valor-bem"
          rotulo="Quanto vale hoje"
          valor={valorAtual}
          aoMudar={setValorAtual}
          moeda={moeda}
        />

        <Campo id="data-bem" rotulo="Data de aquisição" dica="Opcional.">
          <input
            id="data-bem"
            className="entrada"
            type="date"
            value={dataAquisicao}
            onChange={(e) => setDataAquisicao(e.target.value)}
          />
        </Campo>

        <CampoValor
          id="valor-aquisicao"
          rotulo="Quanto custou"
          dica="Usado para calcular o ganho ou a perda."
          valor={valorAquisicao}
          aoMudar={setValorAquisicao}
          moeda={moeda}
        />

        <Campo
          id="taxa"
          rotulo={`Variação anual estimada: ${taxa > 0 ? '+' : ''}${taxa}%`}
          dica={
            taxa < 0
              ? 'O app vai reduzir o valor sozinho, sem você precisar atualizar todo mês.'
              : taxa > 0
                ? 'O app vai aumentar o valor sozinho ao longo do tempo.'
                : 'Em zero, o valor só muda quando você atualizar na mão.'
          }
        >
          <input
            id="taxa"
            className="entrada"
            type="range"
            min={-30}
            max={30}
            step={1}
            value={taxa}
            onChange={(e) => setTaxa(Number(e.target.value))}
          />
        </Campo>

        {familia === 'fisico' && taxa === 0 && (
          <Aviso tipo="informacao">
            Carro costuma perder entre 10% e 15% ao ano; imóvel costuma acompanhar a inflação.
            Colocar uma taxa evita ter que atualizar o valor na mão todo mês.
          </Aviso>
        )}

        {perfis.length > 1 && (
          <Campo
            id="responsaveis-bem"
            rotulo="Responsáveis"
            dica="Marque quem responde por este bem."
          >
            <div className="responsavel__pessoas">
              {perfis.map((perfil) => {
                const marcado = responsaveis.includes(perfil.id);
                return (
                  <label key={perfil.id} className="caixa caixa--linha">
                    <input
                      type="checkbox"
                      checked={marcado}
                      onChange={() =>
                        setResponsaveis((atuais) =>
                          // Bem sem responsável não existe: desmarcar
                          // o último não faz nada.
                          marcado
                            ? atuais.length === 1
                              ? atuais
                              : atuais.filter((id) => id !== perfil.id)
                            : [...atuais, perfil.id],
                        )
                      }
                    />
                    <span className="caixa__titulo">{perfil.nome}</span>
                  </label>
                );
              })}
            </div>
          </Campo>
        )}

        {erro && <Aviso tipo="erro">{erro}</Aviso>}

        <button type="submit" className="botao botao--destaque botao--grande" disabled={!podeSalvar}>
          {salvando ? 'Salvando…' : editando ? 'Salvar alterações' : 'Cadastrar'}
        </button>

        {editando &&
          (confirmando ? (
            <Aviso tipo="informacao">
              <strong>Arquivar este bem?</strong>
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

// ---------------------------------------------------------------
// Nova avaliação
// ---------------------------------------------------------------

function FolhaDeAvaliacao({ bem, aoFechar }) {
  const estado = useDados();
  const { avaliar, salvando } = estado;
  const moeda = estado.grupo?.moeda ?? 'BRL';
  const hoje = hojeDeVerdade();

  const [valor, setValor] = useState(valorEm(bem, hoje));
  const [data, setData] = useState(hoje);
  const [erro, setErro] = useState(null);

  async function enviar(evento) {
    evento.preventDefault();
    setErro(null);

    try {
      await avaliar(bem.id, { data, valor });
      aoFechar();
    } catch (falha) {
      setErro(falha.message);
    }
  }

  return (
    <Folha titulo={`Atualizar ${bem.nome}`} aoFechar={aoFechar}>
      <form className="formulario" onSubmit={enviar}>
        <CampoValor
          id="novo-valor"
          rotulo="Quanto vale agora"
          valor={valor}
          aoMudar={setValor}
          moeda={moeda}
          autoFocus
        />

        <Campo id="data-avaliacao" rotulo="Data">
          <input
            id="data-avaliacao"
            className="entrada"
            type="date"
            value={data}
            onChange={(e) => setData(e.target.value)}
            required
          />
        </Campo>

        <Aviso tipo="informacao">
          O valor antigo não é apagado: ele fica no histórico, e a projeção automática passa a
          contar a partir desta avaliação.
        </Aviso>

        {(bem.historico_valores ?? []).length > 0 && (
          <div className="linhas">
            {[...bem.historico_valores].reverse().slice(0, 5).map((registro) => (
              <div className="linha" key={registro.data}>
                <span className="linha__rotulo">{formatarData(registro.data)}</span>
                <span className="linha__valor">{dinheiro(registro.valor, moeda)}</span>
              </div>
            ))}
          </div>
        )}

        {erro && <Aviso tipo="erro">{erro}</Aviso>}

        <button
          type="submit"
          className="botao botao--destaque botao--grande"
          disabled={salvando || typeof valor !== 'number'}
        >
          {salvando ? 'Salvando…' : 'Registrar valor'}
        </button>
      </form>
    </Folha>
  );
}

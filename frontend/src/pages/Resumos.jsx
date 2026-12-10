/**
 * ===============================================================
 * Resumos
 *
 * O período escolhido vale para a tela inteira — um seletor só,
 * no topo, e tudo abaixo responde a ele. Filtro por gráfico faria
 * cada cartão contar uma história de um recorte diferente.
 *
 * Sobre as formas escolhidas:
 *
 *   - gasto por categoria vira BARRA ORDENADA, não pizza. São
 *     dezesseis categorias possíveis; uma pizza com dezesseis
 *     fatias é um mosaico. Barra ordenada responde direto à
 *     pergunta "onde foi mais dinheiro?"
 *
 *   - as barras de categoria são todas da mesma cor. O tamanho já
 *     diz quem é maior; pintar cada uma de um tom diferente
 *     gastaria o canal de cor repetindo isso
 *
 *   - as barras de PESSOA usam a cor de cada uma, porque ali a
 *     cor carrega identidade de verdade, e são poucas
 *
 *   - todo número aparece escrito ao lado da barra. Nenhum valor
 *     depende de passar o mouse
 * ===============================================================
 */

import { useMemo, useState } from 'react';

import Metrica from '../components/Metrica.jsx';
import Ranking from '../components/Ranking.jsx';
import TelaCabecalho from '../components/TelaCabecalho.jsx';
import {
  TIPOS_DE_PERIODO,
  adicionarDias,
  hoje as hojeDeVerdade,
  partesDe,
  periodo as montarPeriodo,
  periodoAnterior,
} from '../lib/datas.js';
import { dinheiro, dinheiroCurto, percentual, percentualComSinal } from '../lib/formato.js';
import { corDoPerfil, useTemaAtual } from '../lib/paleta.js';
import { heatmapAnual, resumoComComparativo } from '../lib/resumos.js';
import { configuracoes, useDados } from '../store/dados.js';
import Icone from '../components/Icone.jsx';

const ROTULO_DO_TIPO = {
  dia: 'Dia',
  semana: 'Semana',
  mes: 'Mês',
  trimestre: 'Trimestre',
  semestre: 'Semestre',
  ano: 'Ano',
  personalizado: 'Escolher',
};

/** Quantos dias avançar/voltar em cada tipo de período. */
function deslocar(tipo, inicio, direcao) {
  const passos = { dia: 1, semana: 7 };
  if (passos[tipo]) return adicionarDias(inicio, passos[tipo] * direcao);

  const meses = { mes: 1, trimestre: 3, semestre: 6, ano: 12 }[tipo] ?? 1;
  const { ano, mes, dia } = partesDe(inicio);
  const total = ano * 12 + (mes - 1) + meses * direcao;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

export default function Resumos() {
  const estado = useDados();
  const tema = useTemaAtual();
  const hoje = hojeDeVerdade();
  const moeda = estado.grupo?.moeda ?? 'BRL';

  const [tipo, setTipo] = useState('mes');
  const [referencia, setReferencia] = useState(hoje);
  const [inicioCustom, setInicioCustom] = useState(hoje);
  const [fimCustom, setFimCustom] = useState(hoje);

  const periodo = useMemo(
    () =>
      montarPeriodo(tipo, referencia, {
        inicio: inicioCustom,
        fim: fimCustom,
      }),
    [tipo, referencia, inicioCustom, fimCustom],
  );

  const resumo = useMemo(
    () =>
      resumoComComparativo({
        lancamentos: estado.lancamentos,
        categorias: estado.categorias,
        perfis: estado.perfis,
        metas: estado.metas,
        configuracoes: configuracoes(estado),
        periodo,
        hoje,
      }),
    [estado, periodo, hoje],
  );

  const anoDoPeriodo = partesDe(periodo.inicio).ano;
  const mapa = useMemo(
    () => heatmapAnual(estado.lancamentos, anoDoPeriodo),
    [estado.lancamentos, anoDoPeriodo],
  );

  const anterior = periodoAnterior(periodo);

  return (
    <>
      <TelaCabecalho titulo="Resumos" subtitulo={periodo.rotulo} />

      {/* ---- Um seletor de período para a tela inteira ---- */}
      <div className="pastilhas" style={{ marginBottom: 12 }}>
        {TIPOS_DE_PERIODO.map((t) => (
          <button
            key={t}
            type="button"
            className="pastilha"
            aria-pressed={tipo === t}
            onClick={() => setTipo(t)}
          >
            {ROTULO_DO_TIPO[t]}
          </button>
        ))}
      </div>

      {tipo === 'personalizado' ? (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 18 }}>
          <div className="campo">
            <label className="campo__rotulo" htmlFor="de">
              De
            </label>
            <input
              id="de"
              className="entrada"
              type="date"
              value={inicioCustom}
              onChange={(e) => setInicioCustom(e.target.value)}
            />
          </div>
          <div className="campo">
            <label className="campo__rotulo" htmlFor="ate">
              Até
            </label>
            <input
              id="ate"
              className="entrada"
              type="date"
              value={fimCustom}
              onChange={(e) => setFimCustom(e.target.value)}
            />
          </div>
        </div>
      ) : (
        <div className="entre" style={{ marginBottom: 18 }}>
          <button
            type="button"
            className="botao"
            style={{ width: 42, padding: 0 }}
            onClick={() => setReferencia(deslocar(tipo, periodo.inicio, -1))}
            aria-label="Período anterior"
          >
            <Icone nome="anterior" tamanho={20} />
          </button>
          <strong style={{ fontSize: 15 }}>{periodo.rotulo}</strong>
          <button
            type="button"
            className="botao"
            style={{ width: 42, padding: 0 }}
            onClick={() => setReferencia(deslocar(tipo, periodo.inicio, 1))}
            aria-label="Próximo período"
          >
            <Icone nome="proximo" tamanho={20} />
          </button>
        </div>
      )}

      <div className="pilha">
        {/* ---- Os quatro números ---- */}
        <div className="metricas">
          <Metrica
            rotulo="Entrou"
            valor={dinheiro(resumo.totalGanho, moeda)}
            tom="positivo"
            detalhe={detalheDaVariacao(resumo.comparativo.ganho)}
          />
          <Metrica
            rotulo="Saiu"
            valor={dinheiro(resumo.totalGasto, moeda)}
            detalhe={detalheDaVariacao(resumo.comparativo.gasto)}
          />
          <Metrica
            rotulo="Guardado"
            valor={dinheiro(resumo.totalGuardado, moeda)}
            detalhe={detalheDaVariacao(resumo.comparativo.guardado)}
          />
          <Metrica
            rotulo="Sobrou"
            valor={dinheiro(resumo.sobra, moeda)}
            tom={resumo.sobra >= 0 ? 'positivo' : 'negativo'}
            detalhe={detalheDaVariacao(resumo.comparativo.sobra)}
          />
        </div>

        <p className="campo__dica" style={{ marginTop: -6 }}>
          Comparado com {anterior.rotulo.toLowerCase()}.
        </p>

        {/* ---- Onde foi o dinheiro ---- */}
        <div className="cartao">
          <div className="cartao__titulo">Gasto por categoria</div>
          <Ranking
            itens={resumo.porCategoria.map((c) => ({
              chave: c.categoria_id ?? 'sem-categoria',
              nome: c.nome,
              icone: c.icone,
              corDoIcone: c.cor,
              valor: c.total,
            }))}
            total={resumo.totalGasto}
            formatarValor={(valor) => dinheiro(valor, moeda)}
            vazio="Nenhuma despesa neste período."
          />
        </div>

        {/* ---- Quem gastou ---- */}
        {resumo.porPerfil.length > 1 && (
          <div className="cartao">
            <div className="cartao__titulo">Gasto por pessoa</div>
            <Ranking
              itens={resumo.porPerfil.map((p) => ({
                chave: p.perfil_id,
                nome: p.nome,
                valor: p.total,
                // Aqui a cor carrega identidade: são poucas
                // pessoas e elas têm cor fixa no app inteiro.
                cor: corDoPerfil({ avatar_cor: p.cor }, tema),
              }))}
              total={resumo.totalGasto}
              formatarValor={(valor) => dinheiro(valor, moeda)}
            />

            <div className="legenda">
              {resumo.porPerfil.map((p) => (
                <span className="legenda__item" key={p.perfil_id}>
                  <span
                    className="legenda__marca"
                    style={{ background: corDoPerfil({ avatar_cor: p.cor }, tema) }}
                  />
                  {p.nome} · {dinheiro(p.proprio, moeda)} só dele
                  {p.dividido > 0 && `, ${dinheiro(p.dividido, moeda)} em despesas divididas`}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* ---- Aderência ao orçamento ---- */}
        <Aderencia aderencia={resumo.aderencia} moeda={moeda} />

        {/* ---- Mapa de calor ---- */}
        <div className="cartao">
          <div className="entre" style={{ marginBottom: 14 }}>
            <div className="cartao__titulo" style={{ margin: 0 }}>
              Dias com gasto em {anoDoPeriodo}
            </div>
          </div>

          <MapaDeCalor mapa={mapa} moeda={moeda} />
        </div>
      </div>
    </>
  );
}

function detalheDaVariacao(variacao) {
  if (!variacao || variacao.direcao === 'igual') return 'igual ao período anterior';
  if (variacao.percentual === null) return 'sem base de comparação';
  return `${percentualComSinal(variacao.percentual)} vs. período anterior`;
}

// ---------------------------------------------------------------
// Aderência
// ---------------------------------------------------------------

function Aderencia({ aderencia, moeda }) {
  return (
    <div className="cartao">
      <div className="cartao__titulo">Aderência ao orçamento</div>

      <div
        className="cartao"
        style={{
          padding: 14,
          boxShadow: 'none',
          marginBottom: aderencia.temRegra ? 18 : 0,
          borderColor: aderencia.dentroDoLimite ? 'var(--borda)' : 'var(--perigo)',
        }}
      >
        <div className="entre">
          <span style={{ fontSize: 14, fontWeight: 550 }}>
            {aderencia.dentroDoLimite ? (
              <>
                <Icone nome="ok" tamanho={16} cor="var(--sucesso)" className="icone--no-texto" />
                Dentro do limite
              </>
            ) : (
              <>
                <Icone nome="alerta" tamanho={16} cor="var(--perigo)" className="icone--no-texto" />
                Limite estourado
              </>
            )}
          </span>
          {!aderencia.dentroDoLimite && (
            <span className="numero" style={{ fontWeight: 650, color: 'var(--perigo)' }}>
              +{dinheiro(aderencia.estourouPor, moeda)}
            </span>
          )}
        </div>
      </div>

      {aderencia.temRegra ? (
        <div className="ranking">
          {aderencia.naturezas.map((natureza) => (
            <div className="ranking__linha" key={natureza.natureza}>
              <div className="ranking__topo">
                <span className="ranking__nome">
                  {natureza.rotulo} · alvo {percentual(natureza.alvoPercentual)} da renda
                </span>
                <span className="ranking__valor">{dinheiro(natureza.gasto, moeda)}</span>
                <span className="ranking__percentual">
                  {percentual(natureza.percentualDaRenda)}
                </span>
              </div>

              <div className="ranking__trilho">
                <div
                  className="ranking__marca"
                  style={{
                    width: `${Math.min((natureza.gasto / Math.max(natureza.alvoValor, 1)) * 100, 100)}%`,
                    background: natureza.estourou ? 'var(--perigo)' : 'var(--sucesso)',
                  }}
                />
              </div>

              <div className="barra__rodape">
                <span>de {dinheiro(natureza.alvoValor, moeda)}</span>
                <span>
                  {natureza.estourou
                    ? `${dinheiro(natureza.diferenca, moeda)} acima do alvo`
                    : `${dinheiro(-natureza.diferenca, moeda)} de folga`}
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="campo__dica">
          Escolha uma regra de orçamento (50/30/20 ou 50/15/35) em Configurações para acompanhar
          essenciais e desejos separadamente.
        </p>
      )}

      {aderencia.categoriasQueMaisPesaram.length > 0 && (
        <p className="campo__dica" style={{ marginTop: 16 }}>
          O que mais pesou:{' '}
          {aderencia.categoriasQueMaisPesaram
            .map((c) => `${c.nome} (${dinheiro(c.total, moeda)})`)
            .join(', ')}
          .
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------
// Mapa de calor
// ---------------------------------------------------------------

function MapaDeCalor({ mapa, moeda }) {
  if (mapa.diasComGasto === 0) {
    return <p className="campo__dica">Nenhum gasto registrado neste ano.</p>;
  }

  return (
    <>
      <div className="heatmap">
        <div className="heatmap__grade">
          {/* Casas em branco até o primeiro dia cair no dia da
              semana certo — senão o calendário fica torto. */}
          {Array.from({ length: new Date(`${mapa.dias[0].data}T00:00:00Z`).getUTCDay() }).map(
            (_, i) => (
              <div key={`vazio-${i}`} className="heatmap__dia" style={{ visibility: 'hidden' }} />
            ),
          )}

          {mapa.dias.map((dia) => (
            <div
              key={dia.data}
              className={`heatmap__dia heatmap__dia--${dia.nivel}`}
              title={
                dia.total > 0
                  ? `${dia.data}: ${dinheiro(dia.total, moeda)}`
                  : `${dia.data}: sem gasto`
              }
            />
          ))}
        </div>
      </div>

      <div className="heatmap__legenda">
        <span>menos</span>
        {[0, 1, 2, 3, 4].map((nivel) => (
          <span key={nivel} className={`heatmap__dia heatmap__dia--${nivel}`} />
        ))}
        <span>mais</span>
      </div>

      <p className="campo__dica" style={{ marginTop: 12 }}>
        {mapa.diasComGasto} dias com gasto · maior dia:{' '}
        {dinheiro(mapa.maiorGastoDoDia, moeda)} · total do ano:{' '}
        {dinheiroCurto(mapa.totalDoAno, moeda)}
      </p>
    </>
  );
}

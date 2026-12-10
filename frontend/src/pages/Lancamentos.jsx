/**
 * ===============================================================
 * Lançamentos
 *
 * A lista de tudo que entrou e saiu, com filtros.
 *
 * Agrupada por dia, do mais recente para o mais antigo — que é
 * como as pessoas procuram um gasto ("foi na terça"), e não por
 * valor nem por categoria.
 * ===============================================================
 */

import { useMemo, useState } from 'react';

import Aviso from '../components/Aviso.jsx';
import FolhaDeLancamento from '../components/FolhaDeLancamento.jsx';
import ListaVazia from '../components/ListaVazia.jsx';
import TelaCabecalho from '../components/TelaCabecalho.jsx';
import {
  adicionarMeses,
  hoje as hojeDeVerdade,
  periodo as montarPeriodo,
  nomeDoDiaDaSemana,
} from '../lib/datas.js';
import { dataAmigavel, dinheiro, pluralizar } from '../lib/formato.js';
import { ehDividido, filtrar, maisRecentesPrimeiro } from '../lib/lancamentos.js';
import { rotuloDaParcela } from '../lib/cartao.js';
import {
  categoriasAtivas,
  formasAtivas,
  perfisAtivos,
  porId,
  useDados,
} from '../store/dados.js';
import Icone from '../components/Icone.jsx';

export default function Lancamentos() {
  const estado = useDados();
  const hoje = hojeDeVerdade();
  const moeda = estado.grupo?.moeda ?? 'BRL';

  const [referencia, setReferencia] = useState(hoje);
  const [tipo, setTipo] = useState('');
  const [perfilId, setPerfilId] = useState('');
  const [categoriaId, setCategoriaId] = useState('');
  const [formaId, setFormaId] = useState('');
  const [busca, setBusca] = useState('');
  const [emEdicao, setEmEdicao] = useState(null);
  const [confirmandoId, setConfirmandoId] = useState(null);
  const [erro, setErro] = useState(null);

  /**
   * "Excluir" na tela, arquivar no arquivo.
   *
   * Some das listas e de todos os totais — que e o que a pessoa
   * quer dizer com excluir. O registro fica guardado porque
   * apagar de verdade quebraria um parcelamento pela metade e
   * mudaria resumos de meses que ja foram lidos.
   */
  async function excluir(id) {
    setErro(null);
    try {
      await estado.arquivar('lancamentos', id);
      setConfirmandoId(null);
    } catch (falha) {
      setErro(falha.message);
    }
  }

  const mes = useMemo(() => montarPeriodo('mes', referencia), [referencia]);

  const categorias = useMemo(() => categoriasAtivas(estado), [estado]);
  const formas = useMemo(() => formasAtivas(estado), [estado]);
  const perfis = useMemo(() => perfisAtivos(estado), [estado]);

  const categoriasPorId = useMemo(() => porId(estado.categorias), [estado.categorias]);
  const formasPorId = useMemo(() => porId(estado.formas_pagamento), [estado.formas_pagamento]);
  const perfisPorId = useMemo(() => porId(estado.perfis), [estado.perfis]);

  const encontrados = useMemo(() => {
    const filtrados = filtrar(estado.lancamentos, {
      inicio: mes.inicio,
      fim: mes.fim,
      tipo: tipo || undefined,
      perfilId: perfilId || undefined,
      categoriaId: categoriaId || undefined,
      formaPagamentoId: formaId || undefined,
      busca: busca || undefined,
    });

    return maisRecentesPrimeiro(filtrados);
  }, [estado.lancamentos, mes, tipo, perfilId, categoriaId, formaId, busca]);

  /** Agrupa por dia, mantendo a ordem. */
  const porDia = useMemo(() => {
    const grupos = new Map();
    for (const lancamento of encontrados) {
      if (!grupos.has(lancamento.data)) grupos.set(lancamento.data, []);
      grupos.get(lancamento.data).push(lancamento);
    }
    return [...grupos.entries()];
  }, [encontrados]);

  const totalGasto = encontrados
    .filter((l) => l.tipo === 'despesa')
    .reduce((soma, l) => soma + l.valor, 0);
  const totalGanho = encontrados
    .filter((l) => l.tipo === 'receita')
    .reduce((soma, l) => soma + l.valor, 0);

  const temFiltro = tipo || perfilId || categoriaId || formaId || busca;

  return (
    <>
      <TelaCabecalho
        titulo="Lançamentos"
        subtitulo={`${pluralizar(encontrados.length, 'registro', 'registros')} · ${dinheiro(totalGasto, moeda)} em gastos`}
      />

      {erro && <Aviso tipo="erro">{erro}</Aviso>}

      {/* ---- Navegação de mês ---- */}
      <div className="entre" style={{ marginBottom: 14 }}>
        <button
          type="button"
          className="botao"
          style={{ width: 42, padding: 0 }}
          onClick={() => setReferencia(adicionarMeses(mes.inicio, -1))}
          aria-label="Mês anterior"
        >
          <Icone nome="anterior" tamanho={20} />
        </button>

        <strong style={{ fontSize: 15 }}>{mes.rotulo}</strong>

        <button
          type="button"
          className="botao"
          style={{ width: 42, padding: 0 }}
          onClick={() => setReferencia(adicionarMeses(mes.inicio, 1))}
          aria-label="Próximo mês"
        >
          <Icone nome="proximo" tamanho={20} />
        </button>
      </div>

      {/* ---- Busca ---- */}
      <div className="campo" style={{ marginBottom: 12 }}>
        <label className="somente-leitor" htmlFor="busca">
          Buscar por descrição
        </label>
        <input
          id="busca"
          className="entrada"
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por descrição…"
        />
      </div>

      {/* ---- Filtros ---- */}
      <div className="pastilhas" style={{ marginBottom: 8 }}>
        <button
          type="button"
          className="pastilha"
          aria-pressed={tipo === 'despesa'}
          onClick={() => setTipo(tipo === 'despesa' ? '' : 'despesa')}
        >
          Despesas
        </button>
        <button
          type="button"
          className="pastilha"
          aria-pressed={tipo === 'receita'}
          onClick={() => setTipo(tipo === 'receita' ? '' : 'receita')}
        >
          Receitas
        </button>

        {perfis.length > 1 &&
          perfis.map((perfil) => (
            <button
              key={perfil.id}
              type="button"
              className="pastilha"
              aria-pressed={perfilId === perfil.id}
              onClick={() => setPerfilId(perfilId === perfil.id ? '' : perfil.id)}
            >
              {perfil.nome}
            </button>
          ))}
      </div>

      <div className="pastilhas" style={{ marginBottom: 14 }}>
        <select
          className="pastilha"
          value={categoriaId}
          onChange={(e) => setCategoriaId(e.target.value)}
          aria-label="Filtrar por categoria"
        >
          <option value="">Todas as categorias</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>

        <select
          className="pastilha"
          value={formaId}
          onChange={(e) => setFormaId(e.target.value)}
          aria-label="Filtrar por forma de pagamento"
        >
          <option value="">Todas as formas</option>
          {formas.map((f) => (
            <option key={f.id} value={f.id}>
              {f.nome}
            </option>
          ))}
        </select>

        {temFiltro && (
          <button
            type="button"
            className="pastilha"
            onClick={() => {
              setTipo('');
              setPerfilId('');
              setCategoriaId('');
              setFormaId('');
              setBusca('');
            }}
          >
            <Icone nome="fechar" tamanho={14} /> Limpar
          </button>
        )}
      </div>

      {/* ---- Totais do filtro ---- */}
      {encontrados.length > 0 && (
        <div className="metricas" style={{ marginBottom: 18 }}>
          <Metricazinha rotulo="Entrou" valor={dinheiro(totalGanho, moeda)} tom="positivo" />
          <Metricazinha rotulo="Saiu" valor={dinheiro(totalGasto, moeda)} />
        </div>
      )}

      {/* ---- Lista ---- */}
      {encontrados.length === 0 ? (
        <ListaVazia
          icone="recibo"
          titulo={temFiltro ? 'Nada com esses filtros' : 'Nenhum lançamento neste mês'}
          texto={
            temFiltro
              ? 'Tente limpar os filtros ou mudar de mês.'
              : 'Use o botão "Lançar" no canto da tela para registrar o primeiro.'
          }
        />
      ) : (
        porDia.map(([data, itens]) => (
          <section key={data}>
            <h2 className="lista__grupo-data">
              {dataAmigavel(data, hoje)} · {nomeDoDiaDaSemana(data)}
            </h2>

            <ul className="lista">
              {itens.map((lancamento) => {
                const categoria = categoriasPorId.get(lancamento.categoria_id);
                const forma = formasPorId.get(lancamento.forma_pagamento_id);
                const perfil = perfisPorId.get(lancamento.perfil_id);
                const parcela = rotuloDaParcela(lancamento);

                /**
                 * "lançado por" só aparece quando quem digitou é
                 * outra pessoa. Mostrar sempre seria ruído: na
                 * maioria esmagadora dos casos é o próprio dono.
                 */
                const autor =
                  lancamento.criado_por_perfil_id &&
                  lancamento.criado_por_perfil_id !== lancamento.perfil_id
                    ? perfisPorId.get(lancamento.criado_por_perfil_id)
                    : null;

                const detalhes = [
                  categoria?.nome,
                  forma?.nome,
                  perfis.length > 1 ? perfil?.nome : null,
                  ehDividido(lancamento)
                    ? `dividida entre ${lancamento.divisao.length}`
                    : null,
                  autor ? `lançado por ${autor.nome}` : null,
                ].filter(Boolean);

                const confirmando = confirmandoId === lancamento.id;

                return (
                  <li key={lancamento.id}>
                    <div className="item-linha">
                      <button
                        type="button"
                        className="item"
                        onClick={() => setEmEdicao(lancamento)}
                      >
                        <span
                          className="item__icone"
                          style={categoria ? { color: categoria.cor } : undefined}
                        >
                          <Icone
                            nome={categoria?.icone}
                            padrao={lancamento.tipo === 'receita' ? 'cifrao' : 'alfinete'}
                            tamanho={22}
                          />
                        </span>

                        <span className="item__texto">
                          <span className="item__titulo">{lancamento.descricao}</span>
                          <span className="item__subtitulo">{detalhes.join(' · ')}</span>
                        </span>

                        <span>
                          <span
                            className={`item__valor ${lancamento.tipo === 'receita' ? 'item__valor--receita' : ''}`}
                          >
                            {lancamento.tipo === 'receita' ? '+' : '−'}
                            {dinheiro(lancamento.valor, moeda, { comSimbolo: false })}
                          </span>
                          {parcela && <span className="item__extra">{parcela}</span>}
                        </span>
                      </button>

                      <button
                        type="button"
                        className="item__excluir"
                        aria-label={`Excluir ${lancamento.descricao}`}
                        onClick={() => setConfirmandoId(confirmando ? null : lancamento.id)}
                      >
                        <Icone nome="excluir" tamanho={18} />
                      </button>
                    </div>

                    {confirmando && (
                      <Aviso tipo="informacao">
                        <strong>Excluir “{lancamento.descricao}”?</strong>
                        <p style={{ margin: '6px 0 12px', fontSize: 13.5 }}>
                          Ele sai das listas e de todos os totais. Não dá para desfazer
                          pela tela.
                        </p>
                        <div className="linha-botoes">
                          <button
                            type="button"
                            className="botao"
                            style={{ color: 'var(--perigo)' }}
                            disabled={estado.salvando}
                            onClick={() => excluir(lancamento.id)}
                          >
                            Sim, excluir
                          </button>
                          <button
                            type="button"
                            className="botao botao--fantasma"
                            onClick={() => setConfirmandoId(null)}
                          >
                            Cancelar
                          </button>
                        </div>
                      </Aviso>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      {emEdicao && (
        <FolhaDeLancamento lancamento={emEdicao} aoFechar={() => setEmEdicao(null)} />
      )}
    </>
  );
}

/** Métrica compacta, para a linha de totais do filtro. */
function Metricazinha({ rotulo, valor, tom }) {
  return (
    <div className="metrica" style={{ padding: '11px 14px' }}>
      <div className="metrica__rotulo">{rotulo}</div>
      <div
        className="metrica__valor"
        style={{ fontSize: 17, color: tom === 'positivo' ? 'var(--sucesso)' : undefined }}
      >
        {valor}
      </div>
    </div>
  );
}


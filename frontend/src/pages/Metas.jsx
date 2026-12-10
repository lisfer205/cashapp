/**
 * ===============================================================
 * Metas
 *
 * Dinheiro com destino marcado. Cada meta mostra quanto já tem,
 * quanto falta e — o que realmente importa — se vai chegar lá no
 * prazo combinado. Quando não vai, o app diz qual percentual da
 * renda resolveria, em vez de só avisar que está atrasado.
 * ===============================================================
 */

import { useMemo, useState } from 'react';

import Aviso from '../components/Aviso.jsx';
import BarraDeProgresso from '../components/BarraDeProgresso.jsx';
import Campo from '../components/Campo.jsx';
import CampoValor from '../components/CampoValor.jsx';
import Folha from '../components/Folha.jsx';
import ListaVazia from '../components/ListaVazia.jsx';
import TelaCabecalho from '../components/TelaCabecalho.jsx';
import { configVigenteEm, totalAlocadoAsMetas } from '../lib/configuracao.js';
import { hoje as hojeDeVerdade } from '../lib/datas.js';
import { dinheiro, duracaoEmMeses, formatarData, percentual } from '../lib/formato.js';
import {
  MESES_DE_RESERVA,
  TIPOS_DE_META,
  analisarPrazo,
  planoDeDespesaAnual,
  progressoDaMeta,
  resumoDasMetas,
  sugerirReservaDeEmergencia,
} from '../lib/metas.js';
import {
  ativos,
  configuracoes,
  perfisAtivos,
  podeFazer,
  porId,
  useDados,
} from '../store/dados.js';
import Icone, { resolverIcone } from '../components/Icone.jsx';
import SeletorDeIcone from '../components/SeletorDeIcone.jsx';

export default function Metas() {
  const estado = useDados();
  const hoje = hojeDeVerdade();
  const moeda = estado.grupo?.moeda ?? 'BRL';
  const admin = podeFazer(estado, 'gerenciar_metas');

  const config = useMemo(
    () => configVigenteEm(configuracoes(estado), hoje),
    [estado, hoje],
  );

  const metas = useMemo(() => ativos(estado.metas), [estado.metas]);
  const resumo = useMemo(() => resumoDasMetas(metas, config, hoje), [metas, config, hoje]);

  const [cadastrando, setCadastrando] = useState(false);
  const [editando, setEditando] = useState(null);
  const [aportando, setAportando] = useState(null);

  const comprometido = (config?.percentual_gasto_livre ?? 0) + totalAlocadoAsMetas(config);

  return (
    <>
      <TelaCabecalho
        titulo="Metas"
        subtitulo={
          resumo.aporteMensalTotal > 0
            ? `${dinheiro(resumo.aporteMensalTotal, moeda)} por mês`
            : undefined
        }
        acoes={
          admin && (
            <button type="button" className="botao" onClick={() => setCadastrando(true)}>
              + Nova
            </button>
          )
        }
      />

      {comprometido > 100 && (
        <div className="aviso-topo">
          <Aviso tipo="erro">
            Você comprometeu {percentual(comprometido, 1)} da renda entre gastos e metas. Ajuste os
            percentuais em Configurações.
          </Aviso>
        </div>
      )}

      {metas.length === 0 ? (
        <ListaVazia
          icone="alvo"
          titulo="Nenhuma meta ainda"
          texto="Comece pela reserva de emergência: é ela que evita que um imprevisto vire dívida."
          acao={
            admin && (
              <button
                type="button"
                className="botao botao--destaque"
                onClick={() => setCadastrando(true)}
              >
                Criar primeira meta
              </button>
            )
          }
        />
      ) : (
        <div className="pilha">
          {resumo.detalhadas.map(({ meta, progresso, prazo }) => (
            <CartaoDeMeta
              key={meta.id}
              meta={meta}
              progresso={progresso}
              prazo={prazo}
              moeda={moeda}
              admin={admin}
              aoEditar={() => setEditando(meta)}
              aoAportar={() => setAportando(meta)}
            />
          ))}
        </div>
      )}

      {(cadastrando || editando) && (
        <FolhaDeMeta
          meta={editando}
          config={config}
          aoFechar={() => {
            setCadastrando(false);
            setEditando(null);
          }}
        />
      )}

      {aportando && (
        <FolhaDeAporte meta={aportando} aoFechar={() => setAportando(null)} />
      )}
    </>
  );
}

// ---------------------------------------------------------------
// Cartão de uma meta
// ---------------------------------------------------------------

function CartaoDeMeta({ meta, progresso, prazo, moeda, admin, aoEditar, aoAportar }) {
  const [mostrarAportes, setMostrarAportes] = useState(false);
  const estado = useDados();
  const perfisPorId = useMemo(() => porId(estado.perfis), [estado.perfis]);

  return (
    <div className="cartao">
      <div className="entre" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
          <span className="item__icone" style={{ color: 'var(--destaque)' }}>
            <Icone nome={meta.icone} padrao="estrela" tamanho={24} />
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 600 }}>{meta.nome}</div>
            <div className="dispositivos__detalhe">
              {TIPOS_DE_META[meta.tipo]?.rotulo ?? 'Meta'}
              {meta.concluida ? ' · concluída' : ''}
            </div>
          </div>
        </div>

        {admin && (
          <button
            type="button"
            className="botao botao--fantasma"
            style={{ padding: '6px 10px' }}
            onClick={aoEditar}
            aria-label={`Editar ${meta.nome}`}
          >
            <Icone nome="editar" tamanho={17} />
          </button>
        )}
      </div>

      <BarraDeProgresso
        valor={percentual(progresso.percentual)}
        percentual={progresso.percentualNaBarra}
        tom={meta.concluida ? 'sucesso' : prazo.alcancavel === false ? 'alerta' : 'destaque'}
        rodapeEsquerda={dinheiro(progresso.acumulado, moeda)}
        rodapeDireita={`de ${dinheiro(progresso.alvo, moeda)}`}
      />

      <div className="linhas" style={{ marginTop: 16 }}>
        {prazo.aporteMensal > 0 && (
          <div className="linha">
            <span className="linha__rotulo">Guardando por mês</span>
            <span className="linha__valor">{dinheiro(prazo.aporteMensal, moeda)}</span>
          </div>
        )}

        {!meta.concluida && (
          <div className="linha">
            <span className="linha__rotulo">Previsão de conclusão</span>
            <span className="linha__valor">
              {prazo.dataEstimada
                ? `${formatarData(prazo.dataEstimada)} (${duracaoEmMeses(prazo.mesesNecessarios)})`
                : 'sem aporte definido'}
            </span>
          </div>
        )}

        {meta.prazo_desejado && (
          <div className="linha">
            <span className="linha__rotulo">Prazo desejado</span>
            <span className="linha__valor">{formatarData(meta.prazo_desejado)}</span>
          </div>
        )}
      </div>

      {prazo.alcancavel === false && !meta.concluida && (
        <div style={{ marginTop: 14 }}>
          <Aviso tipo="informacao">
            No ritmo atual esta meta não alcança o prazo combinado.
            {prazo.percentualNecessario !== null && (
              <>
                {' '}
                Seria preciso guardar <strong>
                  {dinheiro(prazo.aporteNecessario, moeda)}
                </strong>{' '}
                por mês — {percentual(prazo.percentualNecessario, 1)} da renda.
              </>
            )}
          </Aviso>
        </div>
      )}

      <div className="linha-botoes" style={{ marginTop: 16 }}>
        <button type="button" className="botao" onClick={aoAportar}>
          + Guardar dinheiro
        </button>

        {(meta.historico_aportes ?? []).length > 0 && (
          <button
            type="button"
            className="botao botao--fantasma"
            onClick={() => setMostrarAportes(!mostrarAportes)}
          >
            {mostrarAportes ? 'Ocultar' : 'Ver'} aportes
          </button>
        )}
      </div>

      {mostrarAportes && (
        <ul className="lista" style={{ marginTop: 12 }}>
          {[...(meta.historico_aportes ?? [])].reverse().map((aporte, indice) => (
            <li key={`${aporte.data}-${indice}`}>
              <div className="item" style={{ padding: '8px 10px' }}>
                <span className="item__texto">
                  <span className="item__titulo" style={{ fontSize: 13.5 }}>
                    {formatarData(aporte.data)}
                  </span>
                  <span className="item__subtitulo">
                    {perfisPorId.get(aporte.perfil_id)?.nome ?? 'alguém do grupo'}
                  </span>
                </span>
                <span className="item__valor">{dinheiro(aporte.valor, moeda)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------
// Cadastro e edição
// ---------------------------------------------------------------

function FolhaDeMeta({ meta, config, aoFechar }) {
  const estado = useDados();
  const { criar, atualizar, arquivar, salvando } = estado;
  const moeda = estado.grupo?.moeda ?? 'BRL';
  const hoje = hojeDeVerdade();

  const editando = Boolean(meta);

  const [nome, setNome] = useState(meta?.nome ?? '');
  const [icone, setIcone] = useState(resolverIcone(meta?.icone, 'estrela'));
  const [tipo, setTipo] = useState(meta?.tipo ?? 'sonho');
  const [alvo, setAlvo] = useState(meta?.valor_alvo ?? null);
  const [prazoDesejado, setPrazoDesejado] = useState(meta?.prazo_desejado ?? '');
  const [erro, setErro] = useState(null);
  const [confirmando, setConfirmando] = useState(false);

  // Auxiliar da reserva de emergência.
  const [tipoDeRenda, setTipoDeRenda] = useState('clt');
  const [essenciais, setEssenciais] = useState(null);

  const sugestao =
    tipo === 'reserva_emergencia' && essenciais
      ? sugerirReservaDeEmergencia(tipoDeRenda, essenciais)
      : null;

  // Auxiliar da despesa anual.
  const plano =
    tipo === 'despesa_anual' && alvo && prazoDesejado
      ? planoDeDespesaAnual({
          valorAnual: alvo,
          dataDoVencimento: prazoDesejado,
          jaGuardado: meta?.valor_acumulado ?? 0,
          hoje,
        })
      : null;

  const podeSalvar = nome.trim().length > 0 && typeof alvo === 'number' && alvo > 0 && !salvando;

  async function enviar(evento) {
    evento.preventDefault();
    setErro(null);

    const dados = {
      nome: nome.trim(),
      icone,
      tipo,
      valor_alvo: alvo,
      valor_acumulado: meta?.valor_acumulado ?? 0,
      prazo_desejado: prazoDesejado || null,
      perfis_participantes: 'todos',
      concluida: meta?.concluida ?? false,
    };

    try {
      if (editando) await atualizar('metas', meta.id, dados);
      else await criar('metas', dados);
      aoFechar();
    } catch (falha) {
      setErro(falha.message);
    }
  }

  return (
    <Folha titulo={editando ? 'Editar meta' : 'Nova meta'} aoFechar={aoFechar}>
      <form className="formulario" onSubmit={enviar}>
        <Campo id="tipo-meta" rotulo="Tipo">
          <select
            id="tipo-meta"
            className="entrada"
            value={tipo}
            onChange={(e) => {
              setTipo(e.target.value);
              setIcone(TIPOS_DE_META[e.target.value]?.icone ?? 'estrela');
            }}
          >
            {Object.entries(TIPOS_DE_META).map(([valor, info]) => (
              <option key={valor} value={valor}>
                {info.rotulo}
              </option>
            ))}
          </select>
        </Campo>

        <Campo id="nome-meta" rotulo="Nome">
          <input
            id="nome-meta"
            className="entrada"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder={
              tipo === 'reserva_emergencia'
                ? 'Reserva de emergência'
                : tipo === 'despesa_anual'
                  ? 'Ex.: IPVA 2027'
                  : 'Ex.: Viagem para o Chile'
            }
            maxLength={60}
            required
          />
        </Campo>

        <SeletorDeIcone valor={icone} aoEscolher={setIcone} cor="var(--destaque)" />

        {/* ---- Auxiliar da reserva ---- */}
        {tipo === 'reserva_emergencia' && !editando && (
          <div className="cartao" style={{ padding: 16, boxShadow: 'none' }}>
            <div className="cartao__titulo">Quanto guardar?</div>

            <div className="formulario">
              <Campo
                id="tipo-renda"
                rotulo="Como é sua renda"
                dica="Quanto mais imprevisível, maior o colchão recomendado."
              >
                <select
                  id="tipo-renda"
                  className="entrada"
                  value={tipoDeRenda}
                  onChange={(e) => setTipoDeRenda(e.target.value)}
                >
                  {Object.entries(MESES_DE_RESERVA).map(([valor, info]) => (
                    <option key={valor} value={valor}>
                      {info.rotulo} — {info.meses} meses
                    </option>
                  ))}
                </select>
              </Campo>

              <CampoValor
                id="essenciais"
                rotulo="Suas despesas essenciais por mês"
                dica="Moradia, mercado, transporte, saúde — o que você paga mesmo num mês ruim."
                valor={essenciais}
                aoMudar={setEssenciais}
                moeda={moeda}
              />

              {sugestao && (
                <Aviso tipo="informacao">
                  {sugestao.explicacao} Isso dá{' '}
                  <strong>{dinheiro(sugestao.valorAlvo, moeda)}</strong>.
                  <button
                    type="button"
                    className="botao"
                    style={{ marginTop: 10 }}
                    onClick={() => setAlvo(sugestao.valorAlvo)}
                  >
                    Usar este valor
                  </button>
                </Aviso>
              )}
            </div>
          </div>
        )}

        <CampoValor
          id="alvo"
          rotulo={tipo === 'despesa_anual' ? 'Valor da despesa' : 'Quanto quero juntar'}
          valor={alvo}
          aoMudar={setAlvo}
          moeda={moeda}
        />

        <Campo
          id="prazo"
          rotulo={tipo === 'despesa_anual' ? 'Quando vence' : 'Prazo desejado'}
          dica={
            tipo === 'despesa_anual'
              ? 'O app divide o valor pelos meses que faltam.'
              : 'Opcional. O app avisa se o ritmo atual não for suficiente.'
          }
        >
          <input
            id="prazo"
            className="entrada"
            type="date"
            value={prazoDesejado}
            onChange={(e) => setPrazoDesejado(e.target.value)}
          />
        </Campo>

        {plano && (
          <Aviso tipo="informacao">
            {plano.atrasado ? (
              <>Esta data já passou. O valor todo precisa entrar agora.</>
            ) : (
              <>
                Guardando <strong>{dinheiro(plano.valorMensal, moeda)}</strong> por mês durante{' '}
                {duracaoEmMeses(plano.mesesConsiderados)}, o boleto não vira emergência.
              </>
            )}
          </Aviso>
        )}

        {erro && <Aviso tipo="erro">{erro}</Aviso>}

        <button type="submit" className="botao botao--destaque botao--grande" disabled={!podeSalvar}>
          {salvando ? 'Salvando…' : editando ? 'Salvar alterações' : 'Criar meta'}
        </button>

        {!editando && (
          <p className="campo__dica">
            Depois de criar, defina em Configurações quantos por cento da renda vão para esta meta
            todo mês.
          </p>
        )}

        {editando &&
          (confirmando ? (
            <Aviso tipo="informacao">
              <strong>Arquivar esta meta?</strong>
              <p style={{ margin: '6px 0 12px', fontSize: 13.5 }}>
                O histórico de aportes continua guardado.
              </p>
              <div className="linha-botoes">
                <button
                  type="button"
                  className="botao"
                  style={{ color: 'var(--perigo)' }}
                  disabled={salvando}
                  onClick={async () => {
                    await arquivar('metas', meta.id);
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
              Arquivar meta
            </button>
          ))}
      </form>
    </Folha>
  );
}

// ---------------------------------------------------------------
// Aporte
// ---------------------------------------------------------------

function FolhaDeAporte({ meta, aoFechar }) {
  const estado = useDados();
  const { aportar, salvando } = estado;
  const moeda = estado.grupo?.moeda ?? 'BRL';
  const hoje = hojeDeVerdade();
  const perfis = perfisAtivos(estado);

  const [valor, setValor] = useState(null);
  const [data, setData] = useState(hoje);
  const [perfilId, setPerfilId] = useState(estado.perfil.id);
  const [erro, setErro] = useState(null);

  const progresso = progressoDaMeta(meta);
  const podeSalvar = typeof valor === 'number' && valor > 0 && !salvando;

  async function enviar(evento) {
    evento.preventDefault();
    setErro(null);

    try {
      await aportar(meta.id, { data, valor, perfil_id: perfilId });
      aoFechar();
    } catch (falha) {
      setErro(falha.message);
    }
  }

  return (
    <Folha titulo={`Guardar em ${meta.nome}`} aoFechar={aoFechar}>
      <form className="formulario" onSubmit={enviar}>
        <p className="campo__dica">
          Faltam {dinheiro(progresso.restante, moeda)} para completar esta meta.
        </p>

        <CampoValor
          id="valor-aporte"
          rotulo="Valor"
          valor={valor}
          aoMudar={setValor}
          moeda={moeda}
          autoFocus
        />

        <Campo id="data-aporte" rotulo="Data">
          <input
            id="data-aporte"
            className="entrada"
            type="date"
            value={data}
            onChange={(e) => setData(e.target.value)}
            required
          />
        </Campo>

        {perfis.length > 1 && (
          <Campo id="perfil-aporte" rotulo="Quem guardou">
            <select
              id="perfil-aporte"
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
        )}

        {erro && <Aviso tipo="erro">{erro}</Aviso>}

        <button type="submit" className="botao botao--destaque botao--grande" disabled={!podeSalvar}>
          {salvando ? 'Salvando…' : 'Guardar'}
        </button>
      </form>
    </Folha>
  );
}

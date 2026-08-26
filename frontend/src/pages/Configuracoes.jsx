/**
 * ===============================================================
 * Configurações
 *
 * Aqui mora a decisão mais importante do app: quanto da renda
 * pode ser gasto, quanto vai para as metas e como o limite se
 * divide entre as pessoas.
 *
 * Toda alteração cria uma VERSÃO NOVA, com data de vigência, em
 * vez de sobrescrever a anterior. Antes de salvar, a tela mostra
 * exatamente o que muda e deixa explícito que o histórico fica
 * intacto — porque essa é a parte que as pessoas não acreditam
 * até ver escrito.
 * ===============================================================
 */

import { useMemo, useState } from 'react';

import Aviso from '../components/Aviso.jsx';
import Avatar from '../components/Avatar.jsx';
import Campo from '../components/Campo.jsx';
import CampoValor from '../components/CampoValor.jsx';
import Folha from '../components/Folha.jsx';
import TelaCabecalho from '../components/TelaCabecalho.jsx';
import { pedir } from '../lib/api.js';
import {
  REGRAS_DE_ORCAMENTO,
  compararVersoes,
  configVigenteEm,
  dividirIgualmente,
  percentualDoPerfil,
  totalAlocadoAsMetas,
  totalAlocadoAosPerfis,
  validarConfiguracao,
} from '../lib/configuracao.js';
import { hoje as hojeDeVerdade, formatarData } from '../lib/datas.js';
import { percentualDe } from '../lib/dinheiro.js';
import { dinheiro, percentual } from '../lib/formato.js';
import { ativos, configuracoes, ehAdmin, perfisAtivos, useDados } from '../store/dados.js';

export default function Configuracoes() {
  const estado = useDados();
  const hoje = hojeDeVerdade();
  const moeda = estado.grupo?.moeda ?? 'BRL';
  const admin = ehAdmin(estado);

  const historico = useMemo(() => configuracoes(estado), [estado]);
  const config = useMemo(() => configVigenteEm(historico, hoje), [historico, hoje]);

  const [editandoOrcamento, setEditandoOrcamento] = useState(false);
  const [editandoGrupo, setEditandoGrupo] = useState(false);
  const [gerenciandoPerfis, setGerenciandoPerfis] = useState(false);
  const [gerenciandoCategorias, setGerenciandoCategorias] = useState(false);

  const perfis = perfisAtivos(estado);
  const metas = ativos(estado.metas);

  return (
    <>
      <TelaCabecalho titulo="Configurações" subtitulo={estado.grupo?.nome} voltarPara="/mais" />

      {!admin && (
        <div className="aviso-topo">
          <Aviso tipo="informacao">
            Só quem administra o grupo pode mudar as regras do orçamento. Você pode ver como estão.
          </Aviso>
        </div>
      )}

      <div className="pilha">
        {/* ---- Orçamento ---- */}
        <div className="cartao">
          <div className="entre" style={{ marginBottom: 14 }}>
            <div className="cartao__titulo" style={{ margin: 0 }}>
              Orçamento
            </div>
            {admin && (
              <button type="button" className="botao" onClick={() => setEditandoOrcamento(true)}>
                {config ? 'Alterar' : 'Configurar'}
              </button>
            )}
          </div>

          {!config ? (
            <p className="texto-suave" style={{ fontSize: 14 }}>
              Ainda não configurado. Sem a renda e o percentual de gasto livre, o app registra os
              lançamentos mas não consegue dizer se você está dentro do orçamento.
            </p>
          ) : (
            <>
              <div className="linhas">
                <div className="linha">
                  <span className="linha__rotulo">Renda mensal</span>
                  <span className="linha__valor">
                    {dinheiro(config.renda_mensal_estimada, moeda)}
                  </span>
                </div>
                <div className="linha">
                  <span className="linha__rotulo">Livre para gastar</span>
                  <span className="linha__valor">
                    {percentual(config.percentual_gasto_livre, 1)} ·{' '}
                    {dinheiro(
                      percentualDe(config.renda_mensal_estimada, config.percentual_gasto_livre),
                      moeda,
                    )}
                  </span>
                </div>
                <div className="linha">
                  <span className="linha__rotulo">Para as metas</span>
                  <span className="linha__valor">
                    {percentual(totalAlocadoAsMetas(config), 1)} ·{' '}
                    {dinheiro(
                      percentualDe(config.renda_mensal_estimada, totalAlocadoAsMetas(config)),
                      moeda,
                    )}
                  </span>
                </div>
                <div className="linha">
                  <span className="linha__rotulo">Regra</span>
                  <span className="linha__valor">
                    {REGRAS_DE_ORCAMENTO[config.regra_orcamento]?.rotulo ?? config.regra_orcamento}
                  </span>
                </div>
                <div className="linha">
                  <span className="linha__rotulo">Vigente desde</span>
                  <span className="linha__valor">
                    {formatarData(config.vigente_a_partir_de)}
                  </span>
                </div>
              </div>

              {perfis.length > 0 && (
                <>
                  <div className="cartao__titulo" style={{ marginTop: 20 }}>
                    Divisão do limite
                  </div>
                  <div className="linhas">
                    {perfis.map((perfil) => (
                      <div className="linha" key={perfil.id}>
                        <span className="linha__rotulo">{perfil.nome}</span>
                        <span className="linha__valor">
                          {percentual(percentualDoPerfil(config, perfil.id), 1)}
                        </span>
                      </div>
                    ))}
                    <div className="linha">
                      <span className="linha__rotulo">Não alocado (casa)</span>
                      <span className="linha__valor">
                        {percentual(100 - totalAlocadoAosPerfis(config), 1)}
                      </span>
                    </div>
                  </div>
                </>
              )}

              {historico.length > 1 && (
                <p className="campo__dica" style={{ marginTop: 14 }}>
                  {historico.length} versões no histórico. Resumos de meses anteriores continuam
                  usando a regra que valia na época.
                </p>
              )}
            </>
          )}
        </div>

        {/* ---- Grupo, perfis e categorias ---- */}
        <div className="cartao">
          <div className="cartao__titulo">Grupo</div>
          <nav className="menu">
            <button type="button" className="menu__item" onClick={() => setEditandoGrupo(true)} disabled={!admin}>
              <span className="menu__icone">🏡</span>
              <span style={{ flex: 1 }}>
                <span style={{ display: 'block' }}>Nome e moeda</span>
                <span className="dispositivos__detalhe">
                  {estado.grupo?.nome} · {moeda}
                </span>
              </span>
              <span className="menu__seta">›</span>
            </button>

            <button
              type="button"
              className="menu__item"
              onClick={() => setGerenciandoPerfis(true)}
              disabled={!admin}
            >
              <span className="menu__icone">👥</span>
              <span style={{ flex: 1 }}>
                <span style={{ display: 'block' }}>Pessoas</span>
                <span className="dispositivos__detalhe">
                  {perfis.length} {perfis.length === 1 ? 'perfil ativo' : 'perfis ativos'}
                </span>
              </span>
              <span className="menu__seta">›</span>
            </button>

            <button
              type="button"
              className="menu__item"
              onClick={() => setGerenciandoCategorias(true)}
              disabled={!admin}
            >
              <span className="menu__icone">🏷️</span>
              <span style={{ flex: 1 }}>
                <span style={{ display: 'block' }}>Categorias</span>
                <span className="dispositivos__detalhe">
                  {ativos(estado.categorias).length} em uso
                </span>
              </span>
              <span className="menu__seta">›</span>
            </button>
          </nav>
        </div>

        {/* ---- Backup ---- */}
        <Backup admin={admin} />

        {/* ---- Aparência ---- */}
        <div className="cartao">
          <div className="cartao__titulo">Aparência</div>
          <p className="campo__dica">
            O tema acompanha o do seu sistema, e o botão de sol/lua no topo do Início troca à
            força. A escolha fica salva neste navegador.
          </p>
        </div>
      </div>

      {editandoOrcamento && (
        <FolhaDeOrcamento
          config={config}
          historico={historico}
          perfis={perfis}
          metas={metas}
          moeda={moeda}
          aoFechar={() => setEditandoOrcamento(false)}
        />
      )}

      {editandoGrupo && <FolhaDoGrupo aoFechar={() => setEditandoGrupo(false)} />}
      {gerenciandoPerfis && (
        <FolhaDePerfis config={config} aoFechar={() => setGerenciandoPerfis(false)} />
      )}
      {gerenciandoCategorias && (
        <FolhaDeCategorias aoFechar={() => setGerenciandoCategorias(false)} />
      )}
    </>
  );
}

// ===============================================================
// Orçamento
// ===============================================================

function FolhaDeOrcamento({ config, historico, perfis, metas, moeda, aoFechar }) {
  const { salvarConfiguracao, salvando } = useDados();
  const hoje = hojeDeVerdade();

  const [renda, setRenda] = useState(config?.renda_mensal_estimada ?? null);
  const [gastoLivre, setGastoLivre] = useState(config?.percentual_gasto_livre ?? 50);
  const [regra, setRegra] = useState(config?.regra_orcamento ?? '50-30-20');
  const [modo, setModo] = useState(config?.modo_divisao ?? 'percentual_fixo');
  const [vigencia, setVigencia] = useState(hoje);

  const [porPerfil, setPorPerfil] = useState(() =>
    perfis.map((perfil) => ({
      perfil_id: perfil.id,
      nome: perfil.nome,
      percentual: percentualDoPerfil(config, perfil.id),
      renda_propria:
        config?.alocacao_por_perfil?.find((a) => a.perfil_id === perfil.id)?.renda_propria ?? null,
    })),
  );

  const [porMeta, setPorMeta] = useState(() =>
    metas.map((meta) => ({
      meta_id: meta.id,
      nome: meta.nome,
      percentual_da_renda:
        config?.alocacao_metas?.find((a) => a.meta_id === meta.id)?.percentual_da_renda ?? 0,
    })),
  );

  const [confirmando, setConfirmando] = useState(false);
  const [erro, setErro] = useState(null);

  const nova = {
    vigente_a_partir_de: vigencia,
    renda_mensal_estimada: renda ?? 0,
    percentual_gasto_livre: Number(gastoLivre),
    regra_orcamento: regra,
    modo_divisao: modo,
    alocacao_por_perfil: porPerfil.map((p) => ({
      perfil_id: p.perfil_id,
      percentual: Number(p.percentual),
      ...(modo === 'proporcional_renda' ? { renda_propria: p.renda_propria ?? 0 } : {}),
    })),
    alocacao_metas: porMeta
      .filter((m) => Number(m.percentual_da_renda) > 0)
      .map((m) => ({ meta_id: m.meta_id, percentual_da_renda: Number(m.percentual_da_renda) })),
  };

  const validacao = validarConfiguracao(nova);
  const mudancas = compararVersoes(
    config,
    nova,
    Object.fromEntries(perfis.map((p) => [p.id, p.nome])),
  );

  const totalMetas = nova.alocacao_metas.reduce((s, m) => s + m.percentual_da_renda, 0);
  const comprometido = Math.round((Number(gastoLivre) + totalMetas) * 100) / 100;
  const totalPerfis = nova.alocacao_por_perfil.reduce((s, p) => s + p.percentual, 0);

  async function salvar() {
    setErro(null);
    try {
      await salvarConfiguracao(nova);
      aoFechar();
    } catch (falha) {
      setErro(falha.message);
    }
  }

  // ---- Passo 2: confirmação ----
  if (confirmando) {
    return (
      <Folha titulo="Confirmar mudança" aoFechar={() => setConfirmando(false)}>
        <Aviso tipo="informacao">
          Isto cria uma <strong>versão nova</strong> da configuração, válida a partir de{' '}
          {formatarData(vigencia)}. Nada do que já aconteceu muda: os resumos dos meses anteriores
          continuam usando as regras que valiam na época.
        </Aviso>

        {mudancas.length === 0 ? (
          <p className="campo__dica" style={{ marginTop: 16 }}>
            Nenhuma alteração em relação ao que já vale hoje.
          </p>
        ) : (
          <div className="linhas" style={{ marginTop: 16 }}>
            {mudancas.map((mudanca) => (
              <div className="linha" key={mudanca.campo}>
                <span className="linha__rotulo">{mudanca.rotulo}</span>
                <span className="linha__valor">
                  <span style={{ color: 'var(--texto-suave)', textDecoration: 'line-through' }}>
                    {formatarMudanca(mudanca.campo, mudanca.de, moeda)}
                  </span>{' '}
                  → <strong>{formatarMudanca(mudanca.campo, mudanca.para, moeda)}</strong>
                </span>
              </div>
            ))}
          </div>
        )}

        {erro && (
          <div style={{ marginTop: 16 }}>
            <Aviso tipo="erro">{erro}</Aviso>
          </div>
        )}

        <div className="linha-botoes" style={{ marginTop: 22 }}>
          <button
            type="button"
            className="botao botao--destaque botao--grande"
            onClick={salvar}
            disabled={salvando}
          >
            {salvando ? 'Salvando…' : 'Confirmar e salvar'}
          </button>
          <button
            type="button"
            className="botao botao--fantasma"
            onClick={() => setConfirmando(false)}
          >
            Voltar e ajustar
          </button>
        </div>
      </Folha>
    );
  }

  // ---- Passo 1: edição ----
  return (
    <Folha titulo="Orçamento" aoFechar={aoFechar}>
      <div className="formulario">
        <CampoValor
          id="renda"
          rotulo="Renda mensal do grupo"
          dica="A soma do que entra todo mês. Pode ser uma estimativa."
          valor={renda}
          aoMudar={setRenda}
          moeda={moeda}
        />

        <Campo
          id="gasto-livre"
          rotulo={`Livre para gastar: ${percentual(gastoLivre, 1)}`}
          dica={
            renda
              ? `Dá ${dinheiro(percentualDe(renda, Number(gastoLivre)), moeda)} por mês.`
              : 'Quanto da renda pode virar gasto do dia a dia.'
          }
        >
          <input
            id="gasto-livre"
            className="entrada"
            type="range"
            min={0}
            max={100}
            step={1}
            value={gastoLivre}
            onChange={(e) => setGastoLivre(Number(e.target.value))}
          />
        </Campo>

        {/* ---- Metas ---- */}
        {porMeta.length > 0 && (
          <div>
            <div className="cartao__titulo">Quanto da renda vai para cada meta</div>
            <div className="formulario">
              {porMeta.map((meta, indice) => (
                <Campo
                  key={meta.meta_id}
                  id={`meta-${meta.meta_id}`}
                  rotulo={`${meta.nome}: ${percentual(meta.percentual_da_renda, 1)}`}
                  dica={
                    renda && meta.percentual_da_renda > 0
                      ? `${dinheiro(percentualDe(renda, Number(meta.percentual_da_renda)), moeda)} por mês`
                      : undefined
                  }
                >
                  <input
                    id={`meta-${meta.meta_id}`}
                    className="entrada"
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={meta.percentual_da_renda}
                    onChange={(e) => {
                      const copia = [...porMeta];
                      copia[indice] = { ...meta, percentual_da_renda: Number(e.target.value) };
                      setPorMeta(copia);
                    }}
                  />
                </Campo>
              ))}
            </div>
          </div>
        )}

        {/* ---- O medidor de 100% ---- */}
        <div
          className="cartao"
          style={{
            padding: 14,
            boxShadow: 'none',
            borderColor: comprometido > 100 ? 'var(--perigo)' : 'var(--borda)',
          }}
        >
          <div className="entre">
            <span style={{ fontSize: 14, fontWeight: 550 }}>Total comprometido</span>
            <span
              className="numero"
              style={{
                fontWeight: 650,
                color: comprometido > 100 ? 'var(--perigo)' : 'var(--texto)',
              }}
            >
              {percentual(comprometido, 1)}
            </span>
          </div>
          <div className="campo__dica" style={{ marginTop: 6 }}>
            {comprometido > 100
              ? 'Passou de 100% da renda. Reduza o gasto livre ou alguma meta.'
              : `Sobram ${percentual(100 - comprometido, 1)} sem destino definido.`}
          </div>
        </div>

        <Campo id="regra" rotulo="Regra de orçamento">
          <select
            id="regra"
            className="entrada"
            value={regra}
            onChange={(e) => setRegra(e.target.value)}
          >
            {Object.entries(REGRAS_DE_ORCAMENTO).map(([valor, info]) => (
              <option key={valor} value={valor}>
                {info.rotulo} — {info.descricao}
              </option>
            ))}
          </select>
        </Campo>

        {/* ---- Divisão entre perfis ---- */}
        {perfis.length > 1 && (
          <>
            <Campo id="modo" rotulo="Como dividir o limite entre as pessoas">
              <select
                id="modo"
                className="entrada"
                value={modo}
                onChange={(e) => setModo(e.target.value)}
              >
                <option value="percentual_fixo">Percentual fixo que eu escolho</option>
                <option value="proporcional_renda">Proporcional à renda de cada um</option>
              </select>
            </Campo>

            {modo === 'proporcional_renda' ? (
              <div className="formulario">
                {porPerfil.map((p, indice) => (
                  <CampoValor
                    key={p.perfil_id}
                    id={`renda-${p.perfil_id}`}
                    rotulo={`Renda de ${p.nome}`}
                    valor={p.renda_propria}
                    moeda={moeda}
                    aoMudar={(valor) => {
                      const copia = [...porPerfil];
                      copia[indice] = { ...p, renda_propria: valor };

                      // Recalcula as fatias na hora, para a pessoa
                      // ver o efeito enquanto digita.
                      const total = copia.reduce((s, x) => s + (x.renda_propria ?? 0), 0);
                      if (total > 0) {
                        for (const item of copia) {
                          item.percentual = Math.round(((item.renda_propria ?? 0) / total) * 100);
                        }
                      }

                      setPorPerfil(copia);
                    }}
                  />
                ))}

                <div className="linhas">
                  {porPerfil.map((p) => (
                    <div className="linha" key={p.perfil_id}>
                      <span className="linha__rotulo">{p.nome}</span>
                      <span className="linha__valor">{percentual(p.percentual, 0)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="formulario">
                {porPerfil.map((p, indice) => (
                  <Campo
                    key={p.perfil_id}
                    id={`perfil-${p.perfil_id}`}
                    rotulo={`${p.nome}: ${percentual(p.percentual, 0)}`}
                    dica={
                      renda
                        ? `${dinheiro(
                            percentualDe(
                              percentualDe(renda, Number(gastoLivre)),
                              Number(p.percentual),
                            ),
                            moeda,
                          )} por mês`
                        : undefined
                    }
                  >
                    <input
                      id={`perfil-${p.perfil_id}`}
                      className="entrada"
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={p.percentual}
                      onChange={(e) => {
                        const copia = [...porPerfil];
                        copia[indice] = { ...p, percentual: Number(e.target.value) };
                        setPorPerfil(copia);
                      }}
                    />
                  </Campo>
                ))}

                <button
                  type="button"
                  className="botao"
                  onClick={() => {
                    const iguais = dividirIgualmente(porPerfil.map((p) => p.perfil_id));
                    setPorPerfil(
                      porPerfil.map((p) => ({
                        ...p,
                        percentual: iguais.find((i) => i.perfil_id === p.perfil_id).percentual,
                      })),
                    );
                  }}
                >
                  Dividir igualmente
                </button>

                <div className="campo__dica">
                  {totalPerfis > 100
                    ? 'A soma passou de 100% do limite.'
                    : `${percentual(100 - totalPerfis, 0)} ficam não alocados — é daí que saem as despesas da casa.`}
                </div>
              </div>
            )}
          </>
        )}

        <Campo
          id="vigencia"
          rotulo="Valendo a partir de"
          dica="Os meses anteriores continuam com as regras antigas."
        >
          <input
            id="vigencia"
            className="entrada"
            type="date"
            value={vigencia}
            onChange={(e) => setVigencia(e.target.value)}
          />
        </Campo>

        {!validacao.valida && (
          <Aviso tipo="erro">
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {validacao.problemas.map((p) => (
                <li key={p.codigo + p.mensagem}>{p.mensagem}</li>
              ))}
            </ul>
          </Aviso>
        )}

        <button
          type="button"
          className="botao botao--destaque botao--grande"
          onClick={() => setConfirmando(true)}
          disabled={!validacao.valida}
        >
          Revisar mudanças
        </button>
      </div>
    </Folha>
  );
}

function formatarMudanca(campo, valor, moeda) {
  if (campo === 'renda_mensal_estimada') return dinheiro(valor, moeda);
  if (typeof valor === 'number') return percentual(valor, 1);
  return String(valor);
}

// ===============================================================
// Grupo
// ===============================================================

function FolhaDoGrupo({ aoFechar }) {
  const estado = useDados();
  const { salvarGrupo, salvando } = estado;

  const [nome, setNome] = useState(estado.grupo?.nome ?? '');
  const [moeda, setMoeda] = useState(estado.grupo?.moeda ?? 'BRL');
  const [erro, setErro] = useState(null);

  async function enviar(evento) {
    evento.preventDefault();
    setErro(null);
    try {
      await salvarGrupo({ nome: nome.trim(), moeda });
      aoFechar();
    } catch (falha) {
      setErro(falha.message);
    }
  }

  return (
    <Folha titulo="Nome e moeda" aoFechar={aoFechar}>
      <form className="formulario" onSubmit={enviar}>
        <Campo id="nome-grupo-conf" rotulo="Nome da família">
          <input
            id="nome-grupo-conf"
            className="entrada"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            maxLength={60}
            required
          />
        </Campo>

        <Campo id="moeda-conf" rotulo="Moeda">
          <select
            id="moeda-conf"
            className="entrada"
            value={moeda}
            onChange={(e) => setMoeda(e.target.value)}
          >
            <option value="BRL">Real (R$)</option>
            <option value="USD">Dólar (US$)</option>
            <option value="EUR">Euro (€)</option>
          </select>
        </Campo>

        {erro && <Aviso tipo="erro">{erro}</Aviso>}

        <button type="submit" className="botao botao--destaque botao--grande" disabled={salvando}>
          {salvando ? 'Salvando…' : 'Salvar'}
        </button>
      </form>
    </Folha>
  );
}

// ===============================================================
// Perfis
// ===============================================================

function FolhaDePerfis({ config, aoFechar }) {
  const estado = useDados();
  const { criarPerfil, atualizarPerfil, desativarPerfil, salvarConfiguracao, salvando } = estado;
  const hoje = hojeDeVerdade();

  const [criando, setCriando] = useState(false);
  const [nome, setNome] = useState('');
  const [papel, setPapel] = useState('membro');
  const [erro, setErro] = useState(null);

  const perfis = perfisAtivos(estado);
  const inativos = estado.perfis.filter((p) => !p.ativo);

  async function adicionar(evento) {
    evento.preventDefault();
    setErro(null);

    try {
      const { item } = await criarPerfil({
        nome: nome.trim(),
        papel,
        avatar_cor: '#2f6fb0',
      });

      // Redistribui o limite igualmente e cria uma versão nova da
      // configuração, valendo a partir de hoje. O passado fica
      // como estava.
      if (config) {
        const ids = [...perfis.map((p) => p.id), item.id];
        const iguais = dividirIgualmente(ids);

        await salvarConfiguracao({
          vigente_a_partir_de: hoje,
          renda_mensal_estimada: config.renda_mensal_estimada,
          percentual_gasto_livre: config.percentual_gasto_livre,
          regra_orcamento: config.regra_orcamento,
          modo_divisao: 'percentual_fixo',
          alocacao_por_perfil: iguais,
          alocacao_metas: config.alocacao_metas ?? [],
        });
      }

      setNome('');
      setCriando(false);
    } catch (falha) {
      setErro(falha.message);
    }
  }

  return (
    <Folha titulo="Pessoas do grupo" aoFechar={aoFechar}>
      <ul className="lista">
        {perfis.map((perfil) => (
          <li key={perfil.id}>
            <div className="item">
              <Avatar perfil={perfil} tamanho="pequeno" />
              <span className="item__texto">
                <span className="item__titulo">{perfil.nome}</span>
                <span className="item__subtitulo">
                  {perfil.papel === 'admin' ? 'Administrador' : 'Membro'}
                  {config ? ` · ${percentual(percentualDoPerfil(config, perfil.id), 0)} do limite` : ''}
                </span>
              </span>

              {perfil.id !== estado.perfil.id && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="botao botao--fantasma"
                    style={{ padding: '6px 10px', fontSize: 12 }}
                    disabled={salvando}
                    onClick={() =>
                      atualizarPerfil(perfil.id, {
                        nome: perfil.nome,
                        avatar_cor: perfil.avatar_cor,
                        papel: perfil.papel === 'admin' ? 'membro' : 'admin',
                      })
                    }
                  >
                    {perfil.papel === 'admin' ? '↓ membro' : '↑ admin'}
                  </button>
                  <button
                    type="button"
                    className="botao botao--fantasma"
                    style={{ padding: '6px 10px', fontSize: 12, color: 'var(--perigo)' }}
                    disabled={salvando}
                    onClick={() => desativarPerfil(perfil.id).catch((f) => setErro(f.message))}
                  >
                    desativar
                  </button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>

      {inativos.length > 0 && (
        <p className="campo__dica" style={{ marginTop: 14 }}>
          {inativos.length} {inativos.length === 1 ? 'perfil desativado' : 'perfis desativados'}. Eles
          continuam aparecendo nos resumos antigos.
        </p>
      )}

      {erro && (
        <div style={{ marginTop: 14 }}>
          <Aviso tipo="erro">{erro}</Aviso>
        </div>
      )}

      {criando ? (
        <form className="formulario" onSubmit={adicionar} style={{ marginTop: 20 }}>
          <Campo id="nome-novo-perfil" rotulo="Nome">
            <input
              id="nome-novo-perfil"
              className="entrada"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Ana"
              maxLength={40}
              required
              autoFocus
            />
          </Campo>

          <Campo id="papel-novo-perfil" rotulo="Papel">
            <select
              id="papel-novo-perfil"
              className="entrada"
              value={papel}
              onChange={(e) => setPapel(e.target.value)}
            >
              <option value="membro">Membro — registra os próprios lançamentos</option>
              <option value="admin">Administrador — configura tudo</option>
            </select>
          </Campo>

          {config && (
            <Aviso tipo="informacao">
              O limite será redividido igualmente entre as {perfis.length + 1} pessoas, valendo a
              partir de hoje. <strong>Os meses anteriores não mudam.</strong>
            </Aviso>
          )}

          <div className="linha-botoes">
            <button
              type="submit"
              className="botao botao--destaque"
              disabled={salvando || nome.trim().length < 2}
            >
              {salvando ? 'Criando…' : 'Adicionar'}
            </button>
            <button
              type="button"
              className="botao botao--fantasma"
              onClick={() => setCriando(false)}
            >
              Cancelar
            </button>
          </div>

          <p className="campo__dica">
            A pessoa vai precisar abrir o app neste servidor e cadastrar a própria passkey.
          </p>
        </form>
      ) : (
        <button
          type="button"
          className="botao botao--destaque botao--grande"
          style={{ marginTop: 20 }}
          onClick={() => setCriando(true)}
        >
          + Adicionar pessoa
        </button>
      )}
    </Folha>
  );
}

// ===============================================================
// Categorias
// ===============================================================

const NATUREZAS = [
  { valor: 'essencial', rotulo: 'Essencial' },
  { valor: 'desejo', rotulo: 'Desejo' },
  { valor: 'investimento', rotulo: 'Investimento' },
];

function FolhaDeCategorias({ aoFechar }) {
  const estado = useDados();
  const { criar, atualizar, arquivar, salvando } = estado;

  const categorias = ativos(estado.categorias);

  const [editando, setEditando] = useState(null);
  const [nome, setNome] = useState('');
  const [icone, setIcone] = useState('📌');
  const [cor, setCor] = useState('#7b8794');
  const [natureza, setNatureza] = useState('desejo');
  const [erro, setErro] = useState(null);

  function abrirNova() {
    setEditando('nova');
    setNome('');
    setIcone('📌');
    setCor('#7b8794');
    setNatureza('desejo');
  }

  function abrirExistente(categoria) {
    setEditando(categoria);
    setNome(categoria.nome);
    setIcone(categoria.icone ?? '📌');
    setCor(categoria.cor ?? '#7b8794');
    setNatureza(categoria.natureza ?? 'desejo');
  }

  async function salvar(evento) {
    evento.preventDefault();
    setErro(null);

    const dados = { nome: nome.trim(), icone, cor, natureza };

    try {
      if (editando === 'nova') await criar('categorias', dados);
      else await atualizar('categorias', editando.id, dados);
      setEditando(null);
    } catch (falha) {
      setErro(falha.message);
    }
  }

  if (editando) {
    return (
      <Folha
        titulo={editando === 'nova' ? 'Nova categoria' : 'Editar categoria'}
        aoFechar={() => setEditando(null)}
      >
        <form className="formulario" onSubmit={salvar}>
          <Campo id="nome-cat" rotulo="Nome">
            <input
              id="nome-cat"
              className="entrada"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              maxLength={40}
              required
              autoFocus
            />
          </Campo>

          <Campo id="icone-cat" rotulo="Ícone" dica="Um emoji.">
            <input
              id="icone-cat"
              className="entrada"
              value={icone}
              onChange={(e) => setIcone(e.target.value.slice(0, 4))}
              maxLength={4}
            />
          </Campo>

          <Campo id="cor-cat" rotulo="Cor">
            <input
              id="cor-cat"
              className="entrada"
              type="color"
              value={cor}
              onChange={(e) => setCor(e.target.value)}
              style={{ height: 46, padding: 4 }}
            />
          </Campo>

          <Campo
            id="natureza-cat"
            rotulo="Natureza"
            dica="Usada na regra 50/30/20 para comparar essenciais, desejos e investimento."
          >
            <select
              id="natureza-cat"
              className="entrada"
              value={natureza}
              onChange={(e) => setNatureza(e.target.value)}
            >
              {NATUREZAS.map((n) => (
                <option key={n.valor} value={n.valor}>
                  {n.rotulo}
                </option>
              ))}
            </select>
          </Campo>

          {erro && <Aviso tipo="erro">{erro}</Aviso>}

          <button type="submit" className="botao botao--destaque botao--grande" disabled={salvando}>
            {salvando ? 'Salvando…' : 'Salvar'}
          </button>

          {editando !== 'nova' && (
            <button
              type="button"
              className="botao botao--fantasma"
              style={{ color: 'var(--perigo)' }}
              disabled={salvando}
              onClick={async () => {
                await arquivar('categorias', editando.id);
                setEditando(null);
              }}
            >
              Arquivar categoria
            </button>
          )}
        </form>
      </Folha>
    );
  }

  return (
    <Folha titulo="Categorias" aoFechar={aoFechar}>
      <ul className="lista">
        {categorias.map((categoria) => (
          <li key={categoria.id}>
            <button type="button" className="item" onClick={() => abrirExistente(categoria)}>
              <span className="item__icone" style={{ background: `${categoria.cor}22` }}>
                {categoria.icone}
              </span>
              <span className="item__texto">
                <span className="item__titulo">{categoria.nome}</span>
                <span className="item__subtitulo">
                  {NATUREZAS.find((n) => n.valor === categoria.natureza)?.rotulo ?? '—'}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <button
        type="button"
        className="botao botao--destaque botao--grande"
        style={{ marginTop: 18 }}
        onClick={abrirNova}
      >
        + Nova categoria
      </button>
    </Folha>
  );
}

// ===============================================================
// Backup
// ===============================================================

function Backup({ admin }) {
  const estado = useDados();
  const { carregar } = estado;
  const [resultado, setResultado] = useState(null);
  const [erro, setErro] = useState(null);
  const [importando, setImportando] = useState(false);

  function exportar() {
    const backup = {
      aplicativo: 'cashapp',
      versao: 1,
      exportado_em: new Date().toISOString(),
      grupo: {
        nome: estado.grupo.nome,
        moeda: estado.grupo.moeda,
        configuracoes_versionadas: estado.grupo.configuracoes_versionadas ?? [],
      },
      perfis: estado.perfis,
      categorias: estado.categorias,
      formas_pagamento: estado.formas_pagamento,
      lancamentos: estado.lancamentos,
      metas: estado.metas,
      patrimonio: estado.patrimonio,
      emprestimos: estado.emprestimos,
    };

    const conteudo = JSON.stringify(backup, null, 2);
    const blob = new Blob([conteudo], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = `cashapp-backup-${hojeDeVerdade()}.json`;
    link.click();

    // Sem isto o blob fica na memória do navegador até fechar a aba.
    URL.revokeObjectURL(url);
  }

  async function importar(evento) {
    const arquivo = evento.target.files?.[0];
    if (!arquivo) return;

    setErro(null);
    setResultado(null);
    setImportando(true);

    try {
      const texto = await arquivo.text();
      const backup = JSON.parse(texto);

      const resposta = await pedir('/api/backup/importar', { metodo: 'POST', corpo: backup });

      await carregar({ silencioso: true });
      setResultado(resposta);
    } catch (falha) {
      setErro(
        falha instanceof SyntaxError
          ? 'Este arquivo não é um JSON válido.'
          : falha.message,
      );
    } finally {
      setImportando(false);
      evento.target.value = '';
    }
  }

  return (
    <div className="cartao">
      <div className="cartao__titulo">Backup</div>

      <p className="campo__dica" style={{ marginBottom: 14 }}>
        O arquivo exportado contém todos os seus dados financeiros em texto puro. Guarde num lugar
        seguro — ele não é criptografado como os arquivos do servidor.
      </p>

      <div className="linha-botoes">
        <button type="button" className="botao" onClick={exportar}>
          ⬇ Exportar JSON
        </button>

        {admin && (
          <label className="botao" style={{ cursor: 'pointer' }}>
            {importando ? 'Importando…' : '⬆ Importar JSON'}
            <input
              type="file"
              accept="application/json,.json"
              onChange={importar}
              disabled={importando}
              className="somente-leitor"
            />
          </label>
        )}
      </div>

      {admin && (
        <p className="campo__dica" style={{ marginTop: 12 }}>
          Importar <strong>substitui</strong> todos os dados atuais pelos do arquivo. Não é uma
          mesclagem.
        </p>
      )}

      {resultado && (
        <div style={{ marginTop: 14 }}>
          <Aviso tipo="informacao">
            Backup restaurado: {resultado.totais.lancamentos} lançamentos,{' '}
            {resultado.totais.metas} metas, {resultado.totais.patrimonio} bens.
            {resultado.perfisRecriados > 0 &&
              ` ${resultado.perfisRecriados} perfil(is) foram recriados e precisam cadastrar a passkey novamente.`}
          </Aviso>
        </div>
      )}

      {erro && (
        <div style={{ marginTop: 14 }}>
          <Aviso tipo="erro">{erro}</Aviso>
        </div>
      )}
    </div>
  );
}

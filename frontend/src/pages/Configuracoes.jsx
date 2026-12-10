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
import EsteAparelho from '../components/EsteAparelho.jsx';
import Folha from '../components/Folha.jsx';
import FolhaDeConvite from '../components/FolhaDeConvite.jsx';
import TelaCabecalho from '../components/TelaCabecalho.jsx';
import { pedir } from '../lib/api.js';
import { montarConvite } from '../servidor/acesso.js';
import { lerAparelho } from '../servidor/conectar.js';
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
import {
  ativos,
  categoriasDe,
  configuracoes,
  ehAdmin,
  perfisAtivos,
  podeFazer,
  useDados,
} from '../store/dados.js';
import EscolhaDeAparencia from '../components/EscolhaDeAparencia.jsx';
import Icone, { resolverIcone } from '../components/Icone.jsx';
import SeletorDeIcone from '../components/SeletorDeIcone.jsx';

export default function Configuracoes() {
  const estado = useDados();
  const hoje = hojeDeVerdade();
  const moeda = estado.grupo?.moeda ?? 'BRL';

  const ehAdministrador = ehAdmin(estado);
  const podeOrcamento = podeFazer(estado, 'configurar_orcamento');
  const podePerfis = podeFazer(estado, 'gerenciar_perfis');
  const podeCategorias = podeFazer(estado, 'gerenciar_categorias');

  const historico = useMemo(() => configuracoes(estado), [estado]);
  const config = useMemo(() => configVigenteEm(historico, hoje), [historico, hoje]);

  const [editandoOrcamento, setEditandoOrcamento] = useState(false);
  const [editandoGrupo, setEditandoGrupo] = useState(false);
  const [gerenciandoPerfis, setGerenciandoPerfis] = useState(false);
  const [gerenciandoCategorias, setGerenciandoCategorias] = useState(false);
  const [vendoPermissoes, setVendoPermissoes] = useState(null);

  const perfis = perfisAtivos(estado);
  const metas = ativos(estado.metas);

  return (
    <>
      <TelaCabecalho titulo="Configurações" subtitulo={estado.grupo?.nome} voltarPara="/mais" />

      {!ehAdministrador && (
        <div className="aviso-topo">
          <Aviso tipo="informacao">
            Você vê aqui o que pode fazer. Quem administra o grupo é quem concede as permissões.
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
            {podeOrcamento && (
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
            {/*
              Sua própria lista de permissões aparece para todo
              mundo — quem não é administrador vê em leitura, e
              pelo menos descobre por que um botão sumiu.
            */}
            <button
              type="button"
              className="menu__item"
              onClick={() => setVendoPermissoes(estado.perfil)}
            >
              <span className="menu__icone" aria-hidden="true"><Icone nome="chave" /></span>
              <span style={{ flex: 1 }}>
                <span style={{ display: 'block' }}>
                  {ehAdministrador ? 'Suas permissões' : 'O que você pode fazer'}
                </span>
                <span className="dispositivos__detalhe">
                  {ehAdministrador ? 'administrador — pode tudo' : 'somente leitura'}
                </span>
              </span>
              <span className="menu__seta" aria-hidden="true"><Icone nome="seta" tamanho={18} /></span>
            </button>

            {podeOrcamento && (
              <button type="button" className="menu__item" onClick={() => setEditandoGrupo(true)}>
                <span className="menu__icone" aria-hidden="true"><Icone nome="casa" /></span>
                <span style={{ flex: 1 }}>
                  <span style={{ display: 'block' }}>Nome e moeda</span>
                  <span className="dispositivos__detalhe">
                    {estado.grupo?.nome} · {moeda}
                  </span>
                </span>
                <span className="menu__seta" aria-hidden="true"><Icone nome="seta" tamanho={18} /></span>
              </button>
            )}

            {podePerfis && (
              <button
                type="button"
                className="menu__item"
                onClick={() => setGerenciandoPerfis(true)}
              >
                <span className="menu__icone" aria-hidden="true"><Icone nome="pessoas" /></span>
                <span style={{ flex: 1 }}>
                  <span style={{ display: 'block' }}>Pessoas e permissões</span>
                  <span className="dispositivos__detalhe">
                    {perfis.length} {perfis.length === 1 ? 'perfil ativo' : 'perfis ativos'}
                  </span>
                </span>
                <span className="menu__seta" aria-hidden="true"><Icone nome="seta" tamanho={18} /></span>
              </button>
            )}

            {podeCategorias && (
              <button
                type="button"
                className="menu__item"
                onClick={() => setGerenciandoCategorias(true)}
              >
                <span className="menu__icone" aria-hidden="true"><Icone nome="etiqueta" /></span>
                <span style={{ flex: 1 }}>
                  <span style={{ display: 'block' }}>Categorias</span>
                  <span className="dispositivos__detalhe">
                    {ativos(estado.categorias).length} em uso
                  </span>
                </span>
                <span className="menu__seta" aria-hidden="true"><Icone nome="seta" tamanho={18} /></span>
              </button>
            )}
          </nav>
        </div>

        {/* ---- Este aparelho ---- */}
        {/* ---- Aparência: de cada pessoa, sem permissão ---- */}
        <EscolhaDeAparencia />

        <EsteAparelho />

        {/* ---- Backup ---- */}
        <Backup />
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
        <FolhaDePerfis
          config={config}
          aoFechar={() => setGerenciandoPerfis(false)}
          aoVerPermissoes={setVendoPermissoes}
        />
      )}
      {gerenciandoCategorias && (
        <FolhaDeCategorias aoFechar={() => setGerenciandoCategorias(false)} />
      )}
      {vendoPermissoes && (
        <FolhaDePermissoes perfil={vendoPermissoes} aoFechar={() => setVendoPermissoes(null)} />
      )}
    </>
  );
}

// ===============================================================
// Permissões
// ===============================================================

/**
 * Liga e desliga o que cada pessoa pode fazer.
 *
 * Para quem administra, é uma tela de marcar caixas. Para todo o
 * resto, é a mesma tela em leitura — e é ela que responde "por
 * que o botão de cadastrar sumiu pra mim?".
 *
 * O catálogo vem do servidor. Se ele fosse escrito aqui também,
 * um dia as duas listas discordariam e alguém veria uma caixa que
 * não faz nada.
 */
function FolhaDePermissoes({ perfil, aoFechar }) {
  const estado = useDados();
  const { definirPermissoes, salvando } = estado;

  const catalogo = estado.catalogoDePermissoes;
  const ehAdministrador = ehAdmin(estado);
  const alvoEhAdmin = perfil.papel === 'admin';

  // Só o administrador concede, e nunca para si mesmo (ele já
  // pode tudo).
  const podeEditar = ehAdministrador && !alvoEhAdmin;

  const [marcadas, setMarcadas] = useState(perfil.permissoes ?? {});
  const [erro, setErro] = useState(null);

  const mudou = catalogo?.itens.some(
    (item) => Boolean(marcadas[item.chave]) !== Boolean(perfil.permissoes?.[item.chave]),
  );

  async function salvar() {
    setErro(null);
    try {
      await definirPermissoes(perfil.id, marcadas);
      aoFechar();
    } catch (falha) {
      setErro(falha.message);
    }
  }

  if (!catalogo) {
    return (
      <Folha titulo="Permissões" aoFechar={aoFechar}>
        <p className="campo__dica">Carregando…</p>
      </Folha>
    );
  }

  return (
    <Folha titulo={`Permissões de ${perfil.nome}`} aoFechar={aoFechar}>
      {alvoEhAdmin ? (
        <Aviso tipo="informacao">
          <strong>{perfil.nome} administra este grupo.</strong>
          <p style={{ margin: '6px 0 0', fontSize: 13.5 }}>
            Administrador pode tudo por definição — não há o que marcar ou desmarcar. Para mudar
            isso, transfira a administração em Pessoas.
          </p>
        </Aviso>
      ) : (
        <>
          {!podeEditar && (
            <div style={{ marginBottom: 16 }}>
              <Aviso tipo="informacao">
                Esta lista é só para consulta. Quem administra o grupo é quem liga e desliga cada
                item.
              </Aviso>
            </div>
          )}

          <div className="pilha--apertada" style={{ display: 'grid', gap: 20 }}>
            {catalogo.grupos.map((grupo) => {
              const itens = catalogo.itens.filter((i) => i.grupo === grupo);
              if (itens.length === 0) return null;

              return (
                <div key={grupo}>
                  <div className="cartao__titulo">{grupo}</div>

                  <div style={{ display: 'grid', gap: 8 }}>
                    {itens.map((item) => (
                      <label
                        className="caixa"
                        key={item.chave}
                        style={podeEditar ? undefined : { cursor: 'default', opacity: 0.9 }}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(marcadas[item.chave])}
                          disabled={!podeEditar || salvando}
                          onChange={(e) =>
                            setMarcadas({ ...marcadas, [item.chave]: e.target.checked })
                          }
                        />
                        <span>
                          <span className="caixa__titulo">{item.rotulo}</span>
                          {item.descricao && (
                            <span className="caixa__dica">{item.descricao}</span>
                          )}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ marginTop: 20 }}>
            <Aviso tipo="informacao">
              <strong>Só o administrador faz isto, e não dá para conceder:</strong>
              <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 13.5 }}>
                {catalogo.exclusivasDoAdmin.map((texto) => (
                  <li key={texto}>{texto}</li>
                ))}
              </ul>
            </Aviso>
          </div>

          {erro && (
            <div style={{ marginTop: 14 }}>
              <Aviso tipo="erro">{erro}</Aviso>
            </div>
          )}

          {podeEditar && (
            <button
              type="button"
              className="botao botao--destaque botao--grande"
              style={{ marginTop: 18 }}
              onClick={salvar}
              disabled={!mudou || salvando}
            >
              {salvando ? 'Salvando…' : mudou ? 'Salvar permissões' : 'Nada mudou'}
            </button>
          )}
        </>
      )}
    </Folha>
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
  // Com uma pessoa só, a divisão nem aparece na tela: "proporcional
  // à renda" exigiria uma renda individual que não há onde digitar.
  const [modo, setModo] = useState(
    perfis.length > 1 ? (config?.modo_divisao ?? 'percentual_fixo') : 'percentual_fixo',
  );
  const [vigencia, setVigencia] = useState(hoje);

  /**
   * As fatias iniciais de cada pessoa.
   *
   * As guardadas só valem se somarem 100% entre as pessoas ATIVAS.
   * Não somam no primeiro orçamento (não há nada guardado) nem
   * depois que alguém sai do grupo. Nesses casos começa em partes
   * iguais — e com uma pessoa só, isso é ela com 100%. Antes
   * começava em 0%, e com uma pessoa só não havia campo para
   * corrigir: "Revisar mudanças" ficava cinza para sempre.
   */
  const [porPerfil, setPorPerfil] = useState(() => {
    const guardadas = perfis.map((perfil) => percentualDoPerfil(config, perfil.id));
    const soma = guardadas.reduce((s, p) => s + p, 0);
    const iguais = dividirIgualmente(perfis.map((perfil) => perfil.id));
    const usarGuardadas = Math.abs(soma - 100) < 0.01;

    return perfis.map((perfil, indice) => ({
      perfil_id: perfil.id,
      nome: perfil.nome,
      percentual: usarGuardadas ? guardadas[indice] : iguais[indice].percentual,
      renda_propria:
        config?.alocacao_por_perfil?.find((a) => a.perfil_id === perfil.id)?.renda_propria ?? null,
    }));
  });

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

                {/*
                  Faltar é tão errado quanto passar: não existe
                  bolso comum, então percentual sem dono é limite
                  que ninguém pode gastar.
                */}
                <div className={totalPerfis === 100 ? 'campo__dica' : 'campo__erro'}>
                  {totalPerfis === 100
                    ? 'A divisão fecha 100% do limite.'
                    : totalPerfis > 100
                      ? `A soma passou de 100%: sobram ${percentual(totalPerfis - 100, 0)} a mais.`
                      : `Faltam ${percentual(100 - totalPerfis, 0)} para fechar 100%. Sem dono, essa parte do limite não pode ser gasta.`}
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

/**
 * O link do convite para um perfil. Leva as credenciais DESTE
 * aparelho -- quem convida empresta a propria chave de acesso.
 */
function linkDeConvite(perfil, eu) {
  return {
    nome: perfil.nome,
    ehVoce: perfil.id === eu?.id,
    link: montarConvite(lerAparelho(), perfil.id),
  };
}

function FolhaDePerfis({ config, aoFechar, aoVerPermissoes }) {
  const estado = useDados();
  const {
    criarPerfil,
    gerarConvite,
    desativarPerfil,
    transferirAdmin,
    salvarConfiguracao,
    salvando,
  } = estado;
  const hoje = hojeDeVerdade();

  const ehAdministrador = ehAdmin(estado);

  const [criando, setCriando] = useState(false);
  const [nome, setNome] = useState('');
  const [erro, setErro] = useState(null);
  /** O link do convite que está na tela. */
  const [convite, setConvite] = useState(null);
  const [transferindoPara, setTransferindoPara] = useState(null);

  const perfis = perfisAtivos(estado);
  const inativos = estado.perfis.filter((p) => !p.ativo);

  async function adicionar(evento) {
    evento.preventDefault();
    setErro(null);

    try {
      const resposta = await criarPerfil({ nome: nome.trim() });

      // Redistribui o limite igualmente e cria uma versão nova da
      // configuração, valendo a partir de hoje. O passado fica
      // como estava.
      if (config && podeFazer(estado, 'configurar_orcamento')) {
        const ids = [...perfis.map((p) => p.id), resposta.item.id];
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
      setConvite(linkDeConvite(resposta.item, estado.perfil));
    } catch (falha) {
      setErro(falha.message);
    }
  }

  async function novoConvite(perfil) {
    setErro(null);
    try {
      await gerarConvite(perfil.id);
      setConvite(linkDeConvite(perfil, estado.perfil));
    } catch (falha) {
      setErro(falha.message);
    }
  }

  // ---- Passo à parte: o link do convite ----
  if (convite) {
    return (
      <FolhaDeConvite
        nome={convite.nome}
        link={convite.link}
        ehVoce={convite.ehVoce}
        aoFechar={() => setConvite(null)}
      />
    );
  }

  // ---- Passo à parte: transferir a administração ----
  if (transferindoPara) {
    return (
      <FolhaDeTransferencia
        alvo={transferindoPara}
        aoFechar={() => setTransferindoPara(null)}
        aoConfirmar={async () => {
          await transferirAdmin(transferindoPara.id);
          setTransferindoPara(null);
          aoFechar();
        }}
        salvando={salvando}
      />
    );
  }

  return (
    <Folha titulo="Pessoas e permissões" aoFechar={aoFechar}>
      <div className="pilha--apertada" style={{ display: 'grid', gap: 10 }}>
        {perfis.map((perfil) => {
          const souEu = perfil.id === estado.perfil.id;

          return (
            <div
              key={perfil.id}
              className="cartao"
              style={{ padding: 14, boxShadow: 'none' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Avatar perfil={perfil} tamanho="pequeno" />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 550 }}>
                    {perfil.nome}
                    {souEu && <span className="dispositivos__detalhe"> · você</span>}
                  </div>
                  <div className="dispositivos__detalhe">
                    {perfil.papel === 'admin' ? 'Administrador' : 'Membro'}
                    {config
                      ? ` · ${percentual(percentualDoPerfil(config, perfil.id), 0)} do limite`
                      : ''}
                    {perfil.convite_pendente ? ' · convite pendente' : ''}
                  </div>
                </div>
              </div>

              <div className="linha-botoes" style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="botao botao--fantasma"
                  style={{ padding: '6px 10px', fontSize: 12.5 }}
                  onClick={() => aoVerPermissoes(perfil)}
                >
                  permissões
                </button>

                {perfil.convite_pendente || (!souEu && perfil.papel !== 'admin') ? (
                  <button
                    type="button"
                    className="botao botao--fantasma"
                    style={{ padding: '6px 10px', fontSize: 12.5 }}
                    disabled={salvando}
                    onClick={() => novoConvite(perfil)}
                  >
                    {perfil.convite_pendente ? 'gerar outro convite' : 'gerar convite'}
                  </button>
                ) : null}

                {ehAdministrador && !souEu && perfil.papel !== 'admin' && (
                  <button
                    type="button"
                    className="botao botao--fantasma"
                    style={{ padding: '6px 10px', fontSize: 12.5 }}
                    onClick={() => setTransferindoPara(perfil)}
                  >
                    tornar administrador
                  </button>
                )}

                {!souEu && perfil.papel !== 'admin' && (
                  <button
                    type="button"
                    className="botao botao--fantasma"
                    style={{ padding: '6px 10px', fontSize: 12.5, color: 'var(--perigo)' }}
                    disabled={salvando}
                    onClick={() => desativarPerfil(perfil.id).catch((f) => setErro(f.message))}
                  >
                    desativar
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {inativos.length > 0 && (
        <p className="campo__dica" style={{ marginTop: 14 }}>
          {inativos.length} {inativos.length === 1 ? 'perfil desativado' : 'perfis desativados'}.
          Eles continuam aparecendo nos resumos antigos.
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

          <Aviso tipo="informacao">
            A pessoa entra podendo registrar os próprios lançamentos e ver os do grupo. Tudo o
            mais você libera depois, em &ldquo;permissões&rdquo;.
          </Aviso>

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
              {salvando ? 'Criando…' : 'Criar e gerar convite'}
            </button>
            <button
              type="button"
              className="botao botao--fantasma"
              onClick={() => setCriando(false)}
            >
              Cancelar
            </button>
          </div>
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

/**
 * Transferência da administração.
 *
 * Uma trava, porque a operação não tem volta pelo app: a
 * confirmação escrita. (Sem servidor, não há como pedir a digital:
 * não existe quem a confira.)
 */
function FolhaDeTransferencia({ alvo, aoFechar, aoConfirmar, salvando }) {
  const [confirmou, setConfirmou] = useState(false);
  const [erro, setErro] = useState(null);

  async function transferir() {
    setErro(null);
    try {
      await aoConfirmar();
    } catch (falha) {
      setErro(falha.message);
    }
  }

  return (
    <Folha titulo="Transferir a administração" aoFechar={aoFechar}>
      <Aviso tipo="erro">
        <strong>Isto não tem volta pelo aplicativo.</strong>
        <p style={{ margin: '8px 0 0', fontSize: 13.5 }}>
          {alvo.nome} passa a administrar o grupo, e <strong>você deixa de ser administrador
          na hora</strong>. Só {alvo.nome} poderá devolver.
        </p>
      </Aviso>

      <p className="campo__dica" style={{ marginTop: 14 }}>
        Se um dia isso travar — celular perdido, viagem, desentendimento — existe uma saída
        técnica: um comando que, com a chave de criptografia e uma chave de acesso do GitHub,
        devolve a administração. Está documentado no README.
      </p>

      <label className="caixa" style={{ marginTop: 18 }}>
        <input
          type="checkbox"
          checked={confirmou}
          onChange={(e) => setConfirmou(e.target.checked)}
        />
        <span>
          <span className="caixa__titulo">Eu entendi e quero transferir</span>
        </span>
      </label>

      {erro && (
        <div style={{ marginTop: 14 }}>
          <Aviso tipo="erro">{erro}</Aviso>
        </div>
      )}

      <div className="linha-botoes" style={{ marginTop: 18 }}>
        <button
          type="button"
          className="botao botao--grande"
          style={{ color: 'var(--perigo)' }}
          disabled={!confirmou || salvando}
          onClick={transferir}
        >
          {salvando ? 'Transferindo…' : `Transferir para ${alvo.nome}`}
        </button>
        <button type="button" className="botao botao--fantasma" onClick={aoFechar}>
          Cancelar
        </button>
      </div>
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

  /** Duas listas: as de gasto e as de entrada. */
  const [aba, setAba] = useState('despesa');
  const categorias = categoriasDe(estado, aba);

  const [editando, setEditando] = useState(null);
  const [tipo, setTipo] = useState('despesa');
  const [nome, setNome] = useState('');
  const [icone, setIcone] = useState('alfinete');
  const [cor, setCor] = useState('#7b8794');
  const [natureza, setNatureza] = useState('desejo');
  const [erro, setErro] = useState(null);

  function abrirNova() {
    setEditando('nova');
    setTipo(aba);
    setNome('');
    setIcone(aba === 'receita' ? 'cifrao' : 'alfinete');
    setCor('#7b8794');
    setNatureza('desejo');
  }

  function abrirExistente(categoria) {
    setEditando(categoria);
    setTipo(categoria.tipo ?? 'despesa');
    setNome(categoria.nome);
    // Emoji antigo vira o nome do ícone equivalente ao salvar.
    setIcone(resolverIcone(categoria.icone));
    setCor(categoria.cor ?? '#7b8794');
    setNatureza(categoria.natureza ?? 'desejo');
  }

  async function salvar(evento) {
    evento.preventDefault();
    setErro(null);

    const dados = {
      tipo,
      nome: nome.trim(),
      icone,
      cor,
      // Natureza (essencial/desejo/investimento) só faz sentido em
      // despesa: classificar um salário como "desejo" não diz nada.
      natureza: tipo === 'receita' ? null : natureza,
    };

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
          <div className="segmentos" role="group" aria-label="Tipo da categoria">
            <button
              type="button"
              className="segmento"
              aria-pressed={tipo === 'despesa'}
              onClick={() => setTipo('despesa')}
              disabled={editando !== 'nova'}
            >
              Despesa
            </button>
            <button
              type="button"
              className="segmento"
              aria-pressed={tipo === 'receita'}
              onClick={() => setTipo('receita')}
              disabled={editando !== 'nova'}
            >
              Receita
            </button>
          </div>

          {editando !== 'nova' && (
            <p className="campo__dica" style={{ marginTop: -8 }}>
              O tipo não muda depois de criada: os lançamentos que já apontam para ela ficariam
              inválidos.
            </p>
          )}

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

          <SeletorDeIcone valor={icone} aoEscolher={setIcone} cor={cor} />

          {tipo === 'despesa' && (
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
          )}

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
      <div className="abas" role="tablist">
        <button
          type="button"
          role="tab"
          className="aba"
          aria-selected={aba === 'despesa'}
          onClick={() => setAba('despesa')}
        >
          Despesas ({categoriasDe(estado, 'despesa').length})
        </button>
        <button
          type="button"
          role="tab"
          className="aba"
          aria-selected={aba === 'receita'}
          onClick={() => setAba('receita')}
        >
          Receitas ({categoriasDe(estado, 'receita').length})
        </button>
      </div>

      <ul className="lista">
        {categorias.map((categoria) => (
          <li key={categoria.id}>
            <button type="button" className="item" onClick={() => abrirExistente(categoria)}>
              <span className="item__icone" style={{ color: categoria.cor }}>
                <Icone nome={categoria.icone} tamanho={22} />
              </span>
              <span className="item__texto">
                <span className="item__titulo">{categoria.nome}</span>
                <span className="item__subtitulo">
                  {categoria.tipo === 'receita'
                    ? 'Entrada'
                    : (NATUREZAS.find((n) => n.valor === categoria.natureza)?.rotulo ?? '—')}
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
        + Nova categoria de {aba === 'receita' ? 'receita' : 'despesa'}
      </button>
    </Folha>
  );
}

// ===============================================================
// Backup
// ===============================================================

function Backup() {
  const estado = useDados();
  const { carregar, buscarBackup } = estado;

  const ehAdministrador = ehAdmin(estado);
  const podeExportar = podeFazer(estado, 'exportar_backup');

  const [resultado, setResultado] = useState(null);
  const [erro, setErro] = useState(null);
  const [importando, setImportando] = useState(false);
  const [exportando, setExportando] = useState(false);

  /**
   * O arquivo vem do servidor, e não é montado com o que a tela
   * tem em memória: quem não pode ver o patrimônio recebe a lista
   * vazia em /api/dados, e um backup montado aqui sairia
   * incompleto sem ninguém perceber.
   */
  async function exportar() {
    setErro(null);
    setExportando(true);

    try {
      const backup = await buscarBackup();

      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = url;
      link.download = `cashapp-backup-${hojeDeVerdade()}.json`;
      link.click();

      // Sem isto o blob fica na memória do navegador até fechar a aba.
      URL.revokeObjectURL(url);
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setExportando(false);
    }
  }

  // Nada a mostrar para quem não pode exportar nem importar.
  if (!podeExportar && !ehAdministrador) return null;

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
        seguro — ele não é criptografado como os dados no GitHub.
      </p>

      <div className="linha-botoes">
        {podeExportar && (
          <button type="button" className="botao" onClick={exportar} disabled={exportando}>
            {exportando ? (
              'Gerando…'
            ) : (
              <>
                <Icone nome="baixar" tamanho={17} /> Exportar JSON
              </>
            )}
          </button>
        )}

        {ehAdministrador && (
          <label className="botao" style={{ cursor: 'pointer' }}>
            {importando ? (
              'Importando…'
            ) : (
              <>
                <Icone nome="enviar" tamanho={17} /> Importar JSON
              </>
            )}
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

      {ehAdministrador && (
        <p className="campo__dica" style={{ marginTop: 12 }}>
          Importar <strong>substitui</strong> todos os dados atuais pelos do arquivo. Não é uma
          mesclagem, e só o administrador pode fazer — não é uma permissão que se conceda.
        </p>
      )}

      {resultado && (
        <div style={{ marginTop: 14 }}>
          <Aviso tipo="informacao">
            Backup restaurado: {resultado.totais.lancamentos} lançamentos,{' '}
            {resultado.totais.metas} metas, {resultado.totais.patrimonio} bens.
            {resultado.perfisRecriados > 0 &&
              ` ${resultado.perfisRecriados} perfil(is) foram recriados: cada pessoa precisa de um convite novo, em Pessoas e permissões.`}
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

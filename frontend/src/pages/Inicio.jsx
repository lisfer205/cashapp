/**
 * ===============================================================
 * Início
 *
 * A tela que responde, em dois segundos: dá para gastar hoje?
 *
 * Ordem do conteúdo, do mais urgente para o menos:
 *   1. avisos (limite estourando, fatura vencendo, meta em risco)
 *   2. o mês em números
 *   3. as barras de limite — do grupo e a sua
 *   4. faturas chegando
 *   5. metas
 * ===============================================================
 */

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import Aviso from '../components/Aviso.jsx';
import Avatar from '../components/Avatar.jsx';
import BarraDeProgresso from '../components/BarraDeProgresso.jsx';
import BotaoTema from '../components/BotaoTema.jsx';
import FolhaDeConferencia from '../components/FolhaDeConferencia.jsx';
import Metrica from '../components/Metrica.jsx';
import { faturasVencendo } from '../lib/cartao.js';
import { conferenciaPendente, rotuloDoMes } from '../lib/conferencia.js';
import { comMovimentos, contasDoPatrimonio } from '../lib/patrimonio.js';
import { hoje as hojeDeVerdade, periodo as montarPeriodo } from '../lib/datas.js';
import { alertasDeEmprestimos } from '../lib/emprestimos.js';
import { dataAmigavel, dinheiro, formatarData, percentual, pluralizar } from '../lib/formato.js';
import { alertasDeLimite } from '../lib/limites.js';
import { alertasDeMetas, progressoDaMeta, resumoDasMetas } from '../lib/metas.js';
import { resumoDoPeriodo } from '../lib/resumos.js';
import { cartoesDeCredito, configuracoes, podeFazer, useDados } from '../store/dados.js';
import Icone from '../components/Icone.jsx';

export default function Inicio() {
  const estado = useDados();
  const hoje = hojeDeVerdade();
  const moeda = estado.grupo?.moeda ?? 'BRL';

  const mes = useMemo(() => montarPeriodo('mes', hoje), [hoje]);

  /**
   * A conferência do dia 1: do primeiro dia do mês em diante, até
   * alguém conferir, o mês passado fica pedindo para bater os
   * saldos com os bancos. Só para quem pode lançar e cuidar do
   * patrimônio (é quem consegue concluir).
   */
  const bancos = useMemo(
    () =>
      comMovimentos(
        contasDoPatrimonio(estado.patrimonio),
        estado.lancamentos,
        estado.formas_pagamento,
      ),
    [estado.patrimonio, estado.lancamentos, estado.formas_pagamento],
  );
  const podeConferir =
    podeFazer(estado, 'gerenciar_patrimonio') && podeFazer(estado, 'lancar_proprio');
  const mesParaConferir = podeConferir
    ? conferenciaPendente({ hoje, conferencias: estado.grupo?.conferencias, contas: bancos })
    : null;
  const [conferindo, setConferindo] = useState(false);

  const resumo = useMemo(
    () =>
      resumoDoPeriodo({
        lancamentos: estado.lancamentos,
        categorias: estado.categorias,
        perfis: estado.perfis,
        metas: estado.metas,
        configuracoes: configuracoes(estado),
        periodo: mes,
        hoje,
      }),
    [estado, mes, hoje],
  );

  const cartoes = useMemo(() => cartoesDeCredito(estado), [estado]);

  const avisos = useMemo(() => {
    const config = resumo.limites.config;

    return [
      ...alertasDeLimite(resumo.limites),
      ...faturasVencendo(cartoes, estado.lancamentos, hoje).map((f) => ({
        codigo: f.codigo,
        gravidade: f.gravidade,
        mensagem:
          `A fatura do ${f.cartao_nome} vence ${f.diasAteVencer === 0 ? 'hoje' : `em ${pluralizar(f.diasAteVencer, 'dia', 'dias')}`}: ` +
          `${dinheiro(f.total, moeda)}.`,
      })),
      ...alertasDeMetas(estado.metas, config, hoje),
      ...alertasDeEmprestimos(estado.emprestimos, hoje),
    ];
  }, [resumo, cartoes, estado, hoje, moeda]);

  const metas = useMemo(
    () => resumoDasMetas(estado.metas, resumo.limites.config, hoje),
    [estado.metas, resumo.limites.config, hoje],
  );

  const proximasFaturas = useMemo(
    () =>
      cartoes
        .map((cartao) => {
          const faturas = faturasVencendo(cartoes, estado.lancamentos, hoje, 45).filter(
            (f) => f.cartao_id === cartao.id,
          );
          return faturas[0] ?? null;
        })
        .filter(Boolean)
        .sort((a, b) => a.diasAteVencer - b.diasAteVencer),
    [cartoes, estado.lancamentos, hoje],
  );

  const minhaSituacao = resumo.limites.porPerfil.find((p) => p.perfil_id === estado.perfil.id);

  /**
   * As barras das outras pessoas so aparecem para quem pode ver
   * lancamentos alheios.
   *
   * Uma barra de progresso e um resumo dos gastos da pessoa. Sem
   * este recorte, quem nao pode abrir os lancamentos dos outros
   * ficaria sabendo do mesmo jeito quanto cada um gastou — a
   * permissao existiria so no papel.
   */
  const outrasSituacoes = podeFazer(estado, 'ver_lancamentos_alheios')
    ? resumo.limites.porPerfil.filter(
        (p) => p.perfil_id !== estado.perfil.id && p.limite > 0,
      )
    : [];
  const semConfiguracao = !resumo.limites.temConfiguracao;

  return (
    <>
      <header className="tela-cabecalho">
        <Avatar perfil={estado.perfil} tamanho="pequeno" />
        <div className="tela-cabecalho__texto">
          <div className="tela-cabecalho__titulo" style={{ fontSize: 19 }}>
            Olá, {estado.perfil.nome}
          </div>
          <div className="tela-cabecalho__subtitulo">{mes.rotulo}</div>
        </div>
        <div className="tela-cabecalho__acoes">
          <BotaoTema />
        </div>
      </header>

      <div className="pilha">
        {/* ---- Conferência do mês ---- */}
        {mesParaConferir && (
          <div className="cartao">
            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <span style={{ color: 'var(--destaque)', marginTop: 2 }}>
                <Icone nome="banco" tamanho={24} />
              </span>
              <div>
                <div style={{ fontWeight: 600 }}>
                  Conferir os saldos de {rotuloDoMes(mesParaConferir).toLowerCase()}
                </div>
                <p className="texto-suave" style={{ fontSize: 14, margin: '4px 0 12px' }}>
                  Compare o saldo de cada banco com o app. O que não bater vira um ajuste, e tudo
                  fecha no centavo.
                </p>
                <button
                  type="button"
                  className="botao botao--destaque"
                  onClick={() => setConferindo(true)}
                >
                  Conferir agora
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ---- Avisos ---- */}
        {semConfiguracao ? (
          <div className="cartao">
            <div className="cartao__titulo">Falta configurar</div>
            <p className="texto-suave" style={{ fontSize: 14 }}>
              Informe sua renda e quanto dela pode ser gasto por mês. Sem isso o app registra os
              lançamentos, mas não consegue dizer se você está dentro do orçamento.
            </p>
            {podeFazer(estado, 'configurar_orcamento') && (
              <Link
                to="/configuracoes"
                className="botao botao--destaque"
                style={{ marginTop: 14, textDecoration: 'none' }}
              >
                Configurar agora
              </Link>
            )}
          </div>
        ) : (
          avisos.length > 0 && (
            <div className="pilha--apertada" style={{ display: 'grid' }}>
              {avisos.slice(0, 4).map((aviso) => (
                <Aviso key={aviso.codigo} tipo={aviso.gravidade === 'alta' ? 'erro' : 'informacao'}>
                  {aviso.mensagem}
                </Aviso>
              ))}
            </div>
          )
        )}

        {/* ---- O mês em números ---- */}
        <div className="metricas">
          <Metrica rotulo="Entrou" valor={dinheiro(resumo.totalGanho, moeda)} tom="positivo" />
          <Metrica rotulo="Saiu" valor={dinheiro(resumo.totalGasto, moeda)} />
          <Metrica
            rotulo="Guardado"
            valor={dinheiro(resumo.totalGuardado, moeda)}
            detalhe="nas metas"
          />
          <Metrica
            rotulo="Sobrou"
            valor={dinheiro(resumo.sobra, moeda)}
            tom={resumo.sobra >= 0 ? 'positivo' : 'negativo'}
          />
        </div>

        {/* ---- Limites ---- */}
        {!semConfiguracao && (
          <div className="cartao">
            <div className="cartao__titulo">Limite de gastos</div>

            <BarraDeProgresso
              rotulo="Total do mês"
              valor={`${dinheiro(resumo.limites.grupo.gasto, moeda)} de ${dinheiro(resumo.limites.grupo.limite, moeda)}`}
              percentual={resumo.limites.grupo.percentualNaBarra}
              nivel={resumo.limites.grupo.nivel}
              rodapeEsquerda={percentual(resumo.limites.grupo.percentual)}
              rodapeDireita={
                resumo.limites.grupo.estourou
                  ? `${dinheiro(-resumo.limites.grupo.restante, moeda)} acima`
                  : `${dinheiro(resumo.limites.grupo.restante, moeda)} restantes`
              }
            />

            {minhaSituacao && minhaSituacao.limite > 0 && (
              <div style={{ marginTop: 22 }}>
                <BarraDeProgresso
                  rotulo="Seu limite pessoal"
                  valor={`${dinheiro(minhaSituacao.gasto, moeda)} de ${dinheiro(minhaSituacao.limite, moeda)}`}
                  percentual={minhaSituacao.percentualNaBarra}
                  nivel={minhaSituacao.nivel}
                  rodapeEsquerda={`${percentual(minhaSituacao.percentualDoLimite)} do limite total`}
                  rodapeDireita={
                    minhaSituacao.estourou
                      ? `${dinheiro(-minhaSituacao.restante, moeda)} acima`
                      : `${dinheiro(minhaSituacao.restante, moeda)} restantes`
                  }
                />
              </div>
            )}

            {outrasSituacoes.map((situacao) => (
              <div key={situacao.perfil_id} style={{ marginTop: 22 }}>
                <BarraDeProgresso
                  rotulo={situacao.nome}
                  valor={`${dinheiro(situacao.gasto, moeda)} de ${dinheiro(situacao.limite, moeda)}`}
                  percentual={situacao.percentualNaBarra}
                  nivel={situacao.nivel}
                  rodapeEsquerda={`${percentual(situacao.percentualDoLimite)} do limite total`}
                  rodapeDireita={
                    situacao.estourou
                      ? `${dinheiro(-situacao.restante, moeda)} acima`
                      : `${dinheiro(situacao.restante, moeda)} restantes`
                  }
                />
              </div>
            ))}

            {/*
              Sem esta linha, as barras parecem orçamentos separados
              — quando na verdade a primeira contém todas as outras.
            */}
            <p className="campo__dica" style={{ marginTop: 18 }}>
              O <strong>total do mês</strong> é o bolo inteiro: ele já inclui o limite pessoal
              de cada pessoa. Uma despesa dividida entra em partes, no limite de cada
              participante.
            </p>
          </div>
        )}

        {/* ---- Faturas ---- */}
        {proximasFaturas.length > 0 && (
          <div className="cartao">
            <div className="entre" style={{ marginBottom: 14 }}>
              <div className="cartao__titulo" style={{ margin: 0 }}>
                Próximas faturas
              </div>
              <Link to="/cartoes" className="dispositivos__detalhe">
                ver todos
              </Link>
            </div>

            <ul className="lista">
              {proximasFaturas.slice(0, 3).map((fatura) => (
                <li key={fatura.codigo}>
                  <div className="item">
                    <span className="item__icone">
                      <Icone nome="cartao" tamanho={22} />
                    </span>
                    <div className="item__texto">
                      <div className="item__titulo">{fatura.cartao_nome}</div>
                      <div className="item__subtitulo">
                        Vence {formatarData(fatura.vencimento)} ·{' '}
                        {fatura.diasAteVencer === 0
                          ? 'hoje'
                          : `em ${pluralizar(fatura.diasAteVencer, 'dia', 'dias')}`}
                      </div>
                    </div>
                    <div className="item__valor">{dinheiro(fatura.total, moeda)}</div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* ---- Metas ---- */}
        {metas.detalhadas.length > 0 && (
          <div className="cartao">
            <div className="entre" style={{ marginBottom: 16 }}>
              <div className="cartao__titulo" style={{ margin: 0 }}>
                Metas
              </div>
              <Link to="/metas" className="dispositivos__detalhe">
                ver todas
              </Link>
            </div>

            <div className="pilha--apertada" style={{ display: 'grid', gap: 18 }}>
              {metas.detalhadas
                .filter((d) => !d.meta.concluida)
                .slice(0, 3)
                .map(({ meta, prazo }) => {
                  const progresso = progressoDaMeta(meta);
                  return (
                    <BarraDeProgresso
                      key={meta.id}
                      rotulo={
                        <>
                          <Icone nome={meta.icone} padrao="estrela" tamanho={15} className="icone--no-texto" />
                          {meta.nome}
                        </>
                      }
                      valor={percentual(progresso.percentual)}
                      percentual={progresso.percentualNaBarra}
                      tom={prazo.alcancavel === false ? 'alerta' : 'destaque'}
                      rodapeEsquerda={`${dinheiro(progresso.acumulado, moeda)} de ${dinheiro(progresso.alvo, moeda)}`}
                      rodapeDireita={
                        prazo.dataEstimada ? `previsto ${dataAmigavel(prazo.dataEstimada)}` : ''
                      }
                    />
                  );
                })}
            </div>
          </div>
        )}

        <Link
          to="/resumos"
          className="botao"
          style={{ textDecoration: 'none', justifyContent: 'center' }}
        >
          Ver resumo completo
        </Link>
      </div>

      {conferindo && (
        <FolhaDeConferencia
          contas={bancos}
          competencia={mesParaConferir}
          aoFechar={() => setConferindo(false)}
        />
      )}
    </>
  );
}

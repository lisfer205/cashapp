/**
 * ===============================================================
 * Cartões e formas de pagamento
 *
 * Os cartões de crédito vêm primeiro, com fatura, vencimento e
 * limite disponível à vista — são os únicos que exigem
 * acompanhamento. As outras formas ficam numa lista simples.
 * ===============================================================
 */

import { useMemo, useState } from 'react';

import Aviso from '../components/Aviso.jsx';
import BarraDeProgresso from '../components/BarraDeProgresso.jsx';
import Campo from '../components/Campo.jsx';
import CampoValor from '../components/CampoValor.jsx';
import Folha from '../components/Folha.jsx';
import FolhaDeFormaPagamento from '../components/FolhaDeFormaPagamento.jsx';
import ListaVazia from '../components/ListaVazia.jsx';
import TelaCabecalho from '../components/TelaCabecalho.jsx';
import {
  faturasDoCartao,
  limiteDisponivel,
  resumoDoCartao,
  rotuloDaParcela,
} from '../lib/cartao.js';
import { hoje as hojeDeVerdade, formatarCompetencia, formatarData } from '../lib/datas.js';
import { dinheiro, percentual, pluralizar } from '../lib/formato.js';
import { contasDoPatrimonio } from '../lib/patrimonio.js';
import { formasAtivas, podeFazer, porId, useDados } from '../store/dados.js';
import Icone from '../components/Icone.jsx';

const ROTULO_DO_TIPO = {
  cartao_credito: 'Cartão de crédito',
  cartao_debito: 'Cartão de débito',
  pix: 'PIX',
  dinheiro: 'Dinheiro',
  vale_refeicao: 'Vale-refeição',
  vale_alimentacao: 'Vale-alimentação',
};

const ICONE_DO_TIPO = {
  cartao_credito: 'cartao',
  cartao_debito: 'carteira',
  pix: 'raio',
  dinheiro: 'cedulas',
  vale_refeicao: 'talheres',
  vale_alimentacao: 'carrinho',
};

export default function Cartoes() {
  const estado = useDados();
  const hoje = hojeDeVerdade();
  const moeda = estado.grupo?.moeda ?? 'BRL';
  const admin = podeFazer(estado, 'gerenciar_formas');

  const [cadastrando, setCadastrando] = useState(false);
  const [editando, setEditando] = useState(null);
  const [detalhando, setDetalhando] = useState(null);

  const formas = useMemo(() => formasAtivas(estado), [estado]);
  const cartoes = formas.filter((f) => f.tipo === 'cartao_credito');
  const outras = formas.filter((f) => f.tipo !== 'cartao_credito');

  return (
    <>
      <TelaCabecalho
        titulo="Contas e cartões"
        subtitulo={
          formas.length > 0 ? pluralizar(formas.length, 'forma ativa', 'formas ativas') : undefined
        }
        voltarPara="/mais"
        acoes={
          admin && (
            <button type="button" className="botao" onClick={() => setCadastrando(true)}>
              + Novo
            </button>
          )
        }
      />

      {formas.length === 0 ? (
        <ListaVazia
          icone="cartao"
          titulo="Nenhuma forma de pagamento"
          texto={
            admin
              ? 'Cadastre seus cartões para acompanhar faturas e limite disponível.'
              : 'Peça a quem administra o grupo para cadastrar os cartões.'
          }
          acao={
            admin && (
              <button
                type="button"
                className="botao botao--destaque"
                onClick={() => setCadastrando(true)}
              >
                Cadastrar a primeira
              </button>
            )
          }
        />
      ) : (
        <div className="pilha">
          {cartoes.map((cartao) => (
            <CartaoDeCredito
              key={cartao.id}
              cartao={cartao}
              todosOsCartoes={formas}
              lancamentos={estado.lancamentos}
              hoje={hoje}
              moeda={moeda}
              aoAbrir={() => setDetalhando(cartao)}
              aoEditar={admin ? () => setEditando(cartao) : null}
            />
          ))}

          {outras.length > 0 && (
            <div className="cartao">
              <div className="cartao__titulo">Outras formas</div>
              <ul className="lista">
                {outras.map((forma) => (
                  <li key={forma.id}>
                    <button
                      type="button"
                      className="item"
                      onClick={() => admin && setEditando(forma)}
                      disabled={!admin}
                    >
                      <span className="item__icone" style={{ color: 'var(--destaque)' }}>
                        <Icone nome={ICONE_DO_TIPO[forma.tipo]} padrao="carteira" tamanho={22} />
                      </span>
                      <span className="item__texto">
                        <span className="item__titulo">{forma.nome}</span>
                        <span className="item__subtitulo">
                          {ROTULO_DO_TIPO[forma.tipo] ?? forma.tipo}
                          {forma.banco ? ` · ${forma.banco}` : ''}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {cadastrando && <FolhaDeFormaPagamento aoFechar={() => setCadastrando(false)} />}
      {editando && (
        <FolhaDeFormaPagamento forma={editando} aoFechar={() => setEditando(null)} />
      )}
      {detalhando && (
        <DetalheDoCartao
          cartao={detalhando}
          todosOsCartoes={formas}
          aoFechar={() => setDetalhando(null)}
        />
      )}
    </>
  );
}

/** Um cartão na lista, com fatura e limite. */
function CartaoDeCredito({ cartao, todosOsCartoes, lancamentos, hoje, moeda, aoAbrir, aoEditar }) {
  const resumo = useMemo(
    () => resumoDoCartao(todosOsCartoes, cartao.id, lancamentos, hoje),
    [todosOsCartoes, cartao.id, lancamentos, hoje],
  );

  if (!resumo) return null;

  const { faturaAtual: atual, proximaFatura: proxima, limite } = resumo;

  return (
    <div className="cartao">
      <div className="entre" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
          <span className="item__icone" style={{ color: 'var(--destaque)' }}>
            <Icone nome="cartao" tamanho={24} />
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 600 }}>{cartao.nome}</div>
            <div className="dispositivos__detalhe">
              {[
                cartao.banco,
                cartao.ultimos_digitos ? `•••• ${cartao.ultimos_digitos}` : null,
                cartao.cartao_adicional_de ? 'adicional' : null,
                cartao.cartao_virtual ? 'virtual' : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </div>
        </div>

        {aoEditar && (
          <button
            type="button"
            className="botao botao--fantasma"
            style={{ padding: '6px 10px' }}
            onClick={aoEditar}
            aria-label={`Editar ${cartao.nome}`}
          >
            <Icone nome="editar" tamanho={17} />
          </button>
        )}
      </div>

      <div className="linhas" style={{ marginBottom: 16 }}>
        <div className="linha">
          <span className="linha__rotulo">Fatura atual</span>
          <span className="linha__valor">{dinheiro(atual?.total ?? 0, moeda)}</span>
        </div>
        <div className="linha">
          <span className="linha__rotulo">Vence em</span>
          <span className="linha__valor">
            {atual ? formatarData(atual.vencimento) : '—'}
          </span>
        </div>
        {proxima && proxima.total > 0 && (
          <div className="linha">
            <span className="linha__rotulo">Próxima fatura</span>
            <span className="linha__valor">{dinheiro(proxima.total, moeda)}</span>
          </div>
        )}
      </div>

      {limite.limiteTotal > 0 && (
        <BarraDeProgresso
          rotulo="Limite usado"
          valor={`${dinheiro(limite.emAberto, moeda)} de ${dinheiro(limite.limiteTotal, moeda)}`}
          percentual={Math.min(limite.percentualUsado, 100)}
          nivel={
            limite.percentualUsado >= 90
              ? 'critico'
              : limite.percentualUsado >= 70
                ? 'atencao'
                : 'tranquilo'
          }
          rodapeEsquerda={percentual(limite.percentualUsado)}
          rodapeDireita={`${dinheiro(limite.disponivel, moeda)} disponíveis`}
        />
      )}

      <button
        type="button"
        className="botao"
        style={{ width: '100%', marginTop: 16 }}
        onClick={aoAbrir}
      >
        Ver faturas
      </button>
    </div>
  );
}

/** Detalhe: fatura atual item a item, e as futuras. */
function DetalheDoCartao({ cartao: aoAbrir, todosOsCartoes, aoFechar }) {
  const estado = useDados();
  // A versão de agora, não a de quando a folha abriu: pagar a fatura
  // aqui dentro muda o cartão, e a tela tem de mostrar isso.
  const cartao = estado.formas_pagamento.find((f) => f.id === aoAbrir.id) ?? aoAbrir;
  const hoje = hojeDeVerdade();
  const moeda = estado.grupo?.moeda ?? 'BRL';

  const categoriasPorId = useMemo(() => porId(estado.categorias), [estado.categorias]);

  const faturas = useMemo(
    () => faturasDoCartao(cartao, estado.lancamentos, hoje),
    [cartao, estado.lancamentos, hoje],
  );

  const limite = useMemo(
    () => limiteDisponivel(todosOsCartoes, cartao.id, estado.lancamentos, hoje),
    [todosOsCartoes, cartao.id, estado.lancamentos, hoje],
  );

  // Da fatura mais recente para trás: é o que se quer ver primeiro.
  const emOrdem = [...faturas].reverse();
  const [aberta, setAberta] = useState(
    faturas.find((f) => f.situacao === 'aberta')?.competencia ?? faturas.at(-1)?.competencia,
  );

  return (
    <Folha titulo={cartao.nome} aoFechar={aoFechar}>
      {limite.limiteTotal > 0 && (
        <div style={{ marginBottom: 20 }}>
          <BarraDeProgresso
            rotulo="Limite em uso"
            valor={dinheiro(limite.emAberto, moeda)}
            percentual={Math.min(limite.percentualUsado, 100)}
            nivel={limite.percentualUsado >= 90 ? 'critico' : 'tranquilo'}
            rodapeDireita={`${dinheiro(limite.disponivel, moeda)} disponíveis`}
          />
          {limite.cartoesConsiderados.length > 1 && (
            <p className="campo__dica" style={{ marginTop: 8 }}>
              Inclui os gastos dos cartões adicionais, que dividem o mesmo limite.
            </p>
          )}
        </div>
      )}

      <div className="pastilhas" style={{ marginBottom: 16 }}>
        {emOrdem.map((fatura) => (
          <button
            key={fatura.competencia}
            type="button"
            className="pastilha"
            aria-pressed={aberta === fatura.competencia}
            onClick={() => setAberta(fatura.competencia)}
          >
            {formatarCompetencia(fatura.competencia)}
          </button>
        ))}
      </div>

      {emOrdem
        .filter((f) => f.competencia === aberta)
        .map((fatura) => (
          <div key={fatura.competencia}>
            <div className="linhas" style={{ marginBottom: 16 }}>
              <div className="linha">
                <span className="linha__rotulo">Total</span>
                <span className="linha__valor" style={{ fontSize: 17 }}>
                  {dinheiro(fatura.total, moeda)}
                </span>
              </div>
              <div className="linha">
                <span className="linha__rotulo">Período</span>
                <span className="linha__valor">
                  {formatarData(fatura.inicio)} a {formatarData(fatura.fechamento)}
                </span>
              </div>
              <div className="linha">
                <span className="linha__rotulo">Vencimento</span>
                <span className="linha__valor">{formatarData(fatura.vencimento)}</span>
              </div>
              <div className="linha">
                <span className="linha__rotulo">Situação</span>
                <span className="linha__valor">
                  {fatura.paga
                    ? 'Paga'
                    : fatura.situacao === 'aberta'
                    ? 'Aberta'
                    : fatura.situacao === 'a_vencer'
                      ? 'Fechada, a vencer'
                      : 'Vencida'}
                </span>
              </div>
            </div>

            <PagamentoDaFatura cartao={cartao} fatura={fatura} moeda={moeda} />

            {fatura.itens.length === 0 ? (
              <p className="campo__dica">Nenhuma compra nesta fatura.</p>
            ) : (
              <ul className="lista">
                {fatura.itens.map((item) => {
                  const categoria = categoriasPorId.get(item.categoria_id);
                  const parcela = rotuloDaParcela(item);

                  return (
                    <li key={item.id}>
                      <div className="item">
                        <span
                          className="item__icone"
                          style={categoria ? { color: categoria.cor } : undefined}
                        >
                          <Icone nome={categoria?.icone} tamanho={22} />
                        </span>
                        <span className="item__texto">
                          <span className="item__titulo">{item.descricao}</span>
                          <span className="item__subtitulo">
                            {formatarData(item.data)}
                            {categoria ? ` · ${categoria.nome}` : ''}
                          </span>
                        </span>
                        <span>
                          <span className="item__valor">{dinheiro(item.valor, moeda)}</span>
                          {parcela && <span className="item__extra">{parcela}</span>}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ))}

      {faturas.length === 0 && (
        <Aviso tipo="informacao">
          Nenhuma compra registrada neste cartão ainda.
        </Aviso>
      )}
    </Folha>
  );
}

// ---------------------------------------------------------------
// Pagar a fatura
// ---------------------------------------------------------------

/**
 * O que já foi pago desta fatura, e o botão de pagar o resto.
 *
 * Pagar não é despesa (as compras já foram, uma por uma): é o
 * dinheiro saindo do banco para quitar o cartão. Por isso só mexe
 * no saldo do banco escolhido, não no limite de gastos de ninguém.
 */
function PagamentoDaFatura({ cartao, fatura, moeda }) {
  const estado = useDados();
  const { pagarFatura, desfazerPagamentoDeFatura, salvando } = estado;
  const hoje = hojeDeVerdade();
  const podePagar = podeFazer(estado, 'lancar_proprio');

  const contas = useMemo(() => contasDoPatrimonio(estado.patrimonio), [estado.patrimonio]);
  const nomeDaConta = (id) => contas.find((c) => c.id === id)?.nome ?? 'banco removido';

  const [pagando, setPagando] = useState(false);
  const [valor, setValor] = useState(fatura.restante);
  const [data, setData] = useState(hoje);
  // Vem marcado o banco do último pagamento deste cartão; com um
  // banco só, ele.
  const [contaId, setContaId] = useState(() => {
    const ultimo = [...(cartao.pagamentos_fatura ?? [])]
      .filter((p) => contas.some((c) => c.id === p.conta_id))
      .sort((a, b) => ((a.registrado_em ?? '') < (b.registrado_em ?? '') ? 1 : -1))[0];
    return ultimo?.conta_id ?? (contas.length === 1 ? contas[0].id : '');
  });
  const [erro, setErro] = useState(null);

  if (fatura.total <= 0 && fatura.pagamentos.length === 0) return null;

  async function confirmar(evento) {
    evento.preventDefault();
    setErro(null);
    try {
      await pagarFatura(cartao.id, {
        competencia: fatura.competencia,
        data,
        valor,
        conta_id: contaId || null,
      });
      setPagando(false);
    } catch (falha) {
      setErro(falha.message);
    }
  }

  return (
    <div style={{ marginBottom: 18 }}>
      {fatura.pagamentos.length > 0 && (
        <div className="linhas" style={{ marginBottom: 12 }}>
          {fatura.pagamentos.map((pagamento) => (
            <div className="linha" key={pagamento.id}>
              <span className="linha__rotulo">
                Pago em {formatarData(pagamento.data)}
                {pagamento.conta_id ? ` · ${nomeDaConta(pagamento.conta_id)}` : ''}
                {podePagar && (
                  <>
                    {' · '}
                    <button
                      type="button"
                      className="link-botao"
                      disabled={salvando}
                      onClick={() => desfazerPagamentoDeFatura(cartao.id, pagamento.id)}
                    >
                      Desfazer
                    </button>
                  </>
                )}
              </span>
              <span className="linha__valor">{dinheiro(pagamento.valor, moeda)}</span>
            </div>
          ))}
          {!fatura.paga && fatura.restante > 0 && (
            <div className="linha">
              <span className="linha__rotulo">Falta pagar</span>
              <span className="linha__valor">{dinheiro(fatura.restante, moeda)}</span>
            </div>
          )}
        </div>
      )}

      {podePagar &&
        !fatura.paga &&
        fatura.restante > 0 &&
        (pagando ? (
          <form className="formulario cartao" style={{ padding: 16, boxShadow: 'none' }} onSubmit={confirmar}>
            <CampoValor
              id="valor-pagamento"
              rotulo="Valor pago"
              dica="Pagou só uma parte? Ponha o que pagou: o resto continua em aberto."
              valor={valor}
              aoMudar={setValor}
              moeda={moeda}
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

            {contas.length > 0 ? (
              <Campo
                id="conta-pagamento"
                rotulo="Sai de"
                dica="O saldo deste banco no Patrimônio muda sozinho."
              >
                <select
                  id="conta-pagamento"
                  className="entrada"
                  value={contaId}
                  onChange={(e) => setContaId(e.target.value)}
                >
                  <option value="">Nenhum banco (não mexe no saldo)</option>
                  {contas.map((conta) => (
                    <option key={conta.id} value={conta.id}>
                      {conta.nome}
                    </option>
                  ))}
                </select>
              </Campo>
            ) : (
              <p className="campo__dica">
                Cadastre seus bancos no Patrimônio para o pagamento sair do saldo deles.
              </p>
            )}

            {erro && <Aviso tipo="erro">{erro}</Aviso>}

            <div className="linha-botoes">
              <button
                type="submit"
                className="botao botao--destaque"
                disabled={salvando || !(typeof valor === 'number' && valor > 0)}
              >
                {salvando ? 'Salvando…' : 'Confirmar pagamento'}
              </button>
              <button type="button" className="botao botao--fantasma" onClick={() => setPagando(false)}>
                Cancelar
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            className="botao botao--destaque"
            style={{ width: '100%' }}
            onClick={() => {
              setValor(fatura.restante);
              setPagando(true);
            }}
          >
            Pagar fatura · {dinheiro(fatura.restante, moeda)}
          </button>
        ))}
    </div>
  );
}

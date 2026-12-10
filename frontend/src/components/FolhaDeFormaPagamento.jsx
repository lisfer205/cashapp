/**
 * Cadastro e edição de forma de pagamento (cartões e contas).
 *
 * O mínimo para o app funcionar, nada além:
 *   - todas as formas: o tipo e o nome (e o banco, quando há banco)
 *   - cartão de crédito: também o final do cartão e os dias de
 *     fechamento e vencimento, que é o que monta as faturas
 *
 * Do número do cartão, só os 4 últimos dígitos. O número inteiro
 * não serve para nada aqui e seria um risco guardado.
 *
 * Saíram da tela (versão anterior tinha): bandeira, limite,
 * adicional, virtual, chave PIX, "para que serve" e "de quem é".
 * Uma forma antiga que já tinha esses dados continua com eles:
 * editar manda de volta o que a tela não mostra. Uma forma nova
 * serve para pagar e receber conforme o tipo (ver regras/formas.js)
 * e é do grupo.
 */

import { useState } from 'react';

import { useDados } from '../store/dados.js';
import Aviso from './Aviso.jsx';
import Campo from './Campo.jsx';
import Folha from './Folha.jsx';
import Icone from './Icone.jsx';

const DIAS = Array.from({ length: 31 }, (_, i) => i + 1);

/** Tipos sem banco por trás. */
const SEM_BANCO = new Set(['dinheiro']);

export default function FolhaDeFormaPagamento({ aoFechar, forma }) {
  const estado = useDados();
  const { criar, atualizar, arquivar, salvando } = estado;
  const editando = Boolean(forma);

  /** O catálogo vem do servidor, com os usos de cada tipo. */
  const catalogo = estado.catalogoDeFormas ?? [];

  const [tipo, setTipo] = useState(forma?.tipo ?? 'cartao_credito');
  const [nome, setNome] = useState(forma?.nome ?? '');
  const [banco, setBanco] = useState(forma?.banco ?? '');
  const [digitos, setDigitos] = useState(forma?.ultimos_digitos ?? '');
  const [fechamento, setFechamento] = useState(forma?.dia_fechamento ?? 5);
  const [vencimento, setVencimento] = useState(forma?.dia_vencimento ?? 15);

  const [erro, setErro] = useState(null);
  const [confirmando, setConfirmando] = useState(false);

  const ehCredito = tipo === 'cartao_credito';
  const digitosOk = digitos === '' || /^\d{4}$/.test(digitos);
  const podeSalvar = nome.trim().length > 0 && digitosOk && !salvando;

  async function enviar(evento) {
    evento.preventDefault();
    setErro(null);

    const usosDoTipo = catalogo.find((t) => t.chave === tipo)?.usosPadrao ?? ['pagamento'];

    // Tudo o que a forma já tinha vai junto; os campos da tela por cima.
    const dados = {
      ...(forma ?? {}),
      tipo,
      nome: nome.trim(),
      usos: forma?.usos ?? usosDoTipo,
      banco: SEM_BANCO.has(tipo) ? null : banco.trim() || null,
      perfil_dono_id: forma?.perfil_dono_id ?? null,
      ativo: forma?.ativo ?? true,
      ...(ehCredito
        ? {
            ultimos_digitos: digitos || null,
            dia_fechamento: Number(fechamento),
            dia_vencimento: Number(vencimento),
            bandeira: forma?.bandeira ?? 'outro',
            limite_total: forma?.limite_total ?? 0,
            cartao_virtual: forma?.cartao_virtual ?? false,
            cartao_adicional_de: forma?.cartao_adicional_de ?? null,
          }
        : {}),
    };

    try {
      if (editando) await atualizar('formas_pagamento', forma.id, dados);
      else await criar('formas_pagamento', dados);
      aoFechar();
    } catch (falha) {
      setErro(falha.message);
    }
  }

  return (
    <Folha titulo={editando ? forma.nome : 'Novo cartão ou conta'} aoFechar={aoFechar}>
      <form className="formulario" onSubmit={enviar}>
        <fieldset className="tipos-de-bem">
          <legend className="campo__rotulo">O que é</legend>
          <div className="tipos-de-bem__grade">
            {catalogo.map((t) => (
              <button
                key={t.chave}
                type="button"
                className="tipo-de-bem"
                aria-pressed={tipo === t.chave}
                onClick={() => setTipo(t.chave)}
                // O tipo não muda depois de criado: os lançamentos e as
                // faturas que já apontam para ela dependem dele.
                disabled={editando && tipo !== t.chave}
              >
                <Icone nome={t.icone} tamanho={22} />
                <span>{t.rotulo}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <Campo id="nome-forma" rotulo="Nome">
          <input
            id="nome-forma"
            className="entrada"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder={ehCredito ? 'Ex.: Nubank roxinho' : 'Ex.: Conta do Itaú'}
            maxLength={40}
            autoComplete="off"
            required
          />
        </Campo>

        {!SEM_BANCO.has(tipo) && (
          <Campo id="banco" rotulo="Banco" dica="Opcional.">
            <input
              id="banco"
              className="entrada"
              value={banco}
              onChange={(e) => setBanco(e.target.value)}
              maxLength={40}
              autoComplete="off"
              placeholder="Ex.: Nubank"
            />
          </Campo>
        )}

        {ehCredito && (
          <>
            <Campo
              id="digitos"
              rotulo="Final do cartão"
              dica="Só os 4 últimos números, para diferenciar dois cartões. Opcional."
            >
              <input
                id="digitos"
                className="entrada"
                value={digitos}
                onChange={(e) => setDigitos(e.target.value.replace(/\D/g, '').slice(0, 4))}
                inputMode="numeric"
                maxLength={4}
                placeholder="1234"
                autoComplete="off"
              />
            </Campo>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <Campo id="fechamento" rotulo="Fatura fecha dia">
                <select
                  id="fechamento"
                  className="entrada"
                  value={fechamento}
                  onChange={(e) => setFechamento(Number(e.target.value))}
                >
                  {DIAS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </Campo>

              <Campo id="vencimento" rotulo="Vence dia">
                <select
                  id="vencimento"
                  className="entrada"
                  value={vencimento}
                  onChange={(e) => setVencimento(Number(e.target.value))}
                >
                  {DIAS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </Campo>
            </div>

            <p className="campo__dica" style={{ marginTop: -6 }}>
              Compras até o dia {fechamento} entram na fatura que vence dia {vencimento}
              {vencimento > fechamento ? ' do mesmo mês' : ' do mês seguinte'}.
            </p>
          </>
        )}

        {!digitosOk && <Aviso tipo="erro">O final do cartão precisa ter 4 números.</Aviso>}
        {erro && <Aviso tipo="erro">{erro}</Aviso>}

        <button type="submit" className="botao botao--destaque botao--grande" disabled={!podeSalvar}>
          {salvando ? 'Salvando…' : editando ? 'Salvar' : 'Cadastrar'}
        </button>

        {editando &&
          (confirmando ? (
            <Aviso tipo="informacao">
              <strong>Excluir {forma.nome}?</strong>
              <p style={{ margin: '6px 0 12px', fontSize: 13.5 }}>
                Os lançamentos que já usaram este cartão ou conta continuam como estão.
              </p>
              <div className="linha-botoes">
                <button
                  type="button"
                  className="botao"
                  style={{ color: 'var(--perigo)' }}
                  disabled={salvando}
                  onClick={async () => {
                    await arquivar('formas_pagamento', forma.id);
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

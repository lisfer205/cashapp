/**
 * Cadastro e edição de forma de pagamento.
 *
 * Cartão de crédito tem muito mais campos que as outras formas —
 * eles só aparecem quando o tipo escolhido é crédito, para não
 * transformar "cadastrar dinheiro" num formulário de dez campos.
 */

import { useState } from 'react';

import { BANDEIRAS } from '../lib/cartao.js';
import { formasAtivas, perfisAtivos, useDados } from '../store/dados.js';
import Aviso from './Aviso.jsx';
import Campo from './Campo.jsx';
import CampoValor from './CampoValor.jsx';
import Folha from './Folha.jsx';

const TIPOS = [
  { valor: 'cartao_credito', rotulo: 'Cartão de crédito' },
  { valor: 'cartao_debito', rotulo: 'Cartão de débito' },
  { valor: 'pix', rotulo: 'PIX' },
  { valor: 'dinheiro', rotulo: 'Dinheiro' },
  { valor: 'vale_refeicao', rotulo: 'Vale-refeição' },
  { valor: 'vale_alimentacao', rotulo: 'Vale-alimentação' },
];

const TIPOS_DE_CHAVE = [
  { valor: 'cpf', rotulo: 'CPF' },
  { valor: 'cnpj', rotulo: 'CNPJ' },
  { valor: 'email', rotulo: 'E-mail' },
  { valor: 'telefone', rotulo: 'Telefone' },
  { valor: 'aleatoria', rotulo: 'Chave aleatória' },
];

const DIAS = Array.from({ length: 31 }, (_, i) => i + 1);

export default function FolhaDeFormaPagamento({ aoFechar, forma }) {
  const estado = useDados();
  const { criar, atualizar, arquivar, salvando } = estado;

  const editando = Boolean(forma);
  const moeda = estado.grupo?.moeda ?? 'BRL';
  const perfis = perfisAtivos(estado);

  // Cartões que podem ser titulares de um adicional.
  const titulares = formasAtivas(estado).filter(
    (f) => f.tipo === 'cartao_credito' && !f.cartao_adicional_de && f.id !== forma?.id,
  );

  const [tipo, setTipo] = useState(forma?.tipo ?? 'cartao_credito');
  const [nome, setNome] = useState(forma?.nome ?? '');
  const [donoId, setDonoId] = useState(forma?.perfil_dono_id ?? '');
  const [ativo, setAtivo] = useState(forma?.ativo ?? true);

  const [banco, setBanco] = useState(forma?.banco ?? '');
  const [bandeira, setBandeira] = useState(forma?.bandeira ?? 'outro');
  const [digitos, setDigitos] = useState(forma?.ultimos_digitos ?? '');
  const [fechamento, setFechamento] = useState(forma?.dia_fechamento ?? 5);
  const [vencimento, setVencimento] = useState(forma?.dia_vencimento ?? 15);
  const [limite, setLimite] = useState(forma?.limite_total ?? null);
  const [virtual, setVirtual] = useState(forma?.cartao_virtual ?? false);
  const [adicionalDe, setAdicionalDe] = useState(forma?.cartao_adicional_de ?? '');

  const [chave, setChave] = useState(forma?.chave ?? '');
  const [tipoChave, setTipoChave] = useState(forma?.tipo_chave ?? 'aleatoria');

  const [erro, setErro] = useState(null);
  const [confirmando, setConfirmando] = useState(false);

  const ehCredito = tipo === 'cartao_credito';
  const podeSalvar = nome.trim().length > 0 && !salvando;

  async function enviar(evento) {
    evento.preventDefault();
    setErro(null);

    const base = {
      tipo,
      nome: nome.trim(),
      perfil_dono_id: donoId || null,
      ativo,
    };

    const dados = ehCredito
      ? {
          ...base,
          banco: banco.trim() || null,
          bandeira,
          ultimos_digitos: digitos.trim() || null,
          dia_fechamento: Number(fechamento),
          dia_vencimento: Number(vencimento),
          limite_total: limite ?? 0,
          cartao_virtual: virtual,
          cartao_adicional_de: adicionalDe || null,
        }
      : tipo === 'pix'
        ? {
            ...base,
            banco: banco.trim() || null,
            chave: chave.trim() || null,
            tipo_chave: tipoChave,
          }
        : base;

    try {
      if (editando) await atualizar('formas_pagamento', forma.id, dados);
      else await criar('formas_pagamento', dados);
      aoFechar();
    } catch (falha) {
      setErro(falha.message);
    }
  }

  return (
    <Folha
      titulo={editando ? 'Editar forma de pagamento' : 'Nova forma de pagamento'}
      aoFechar={aoFechar}
    >
      <form className="formulario" onSubmit={enviar}>
        <Campo id="tipo-forma" rotulo="Tipo">
          <select
            id="tipo-forma"
            className="entrada"
            value={tipo}
            onChange={(e) => setTipo(e.target.value)}
            disabled={editando}
          >
            {TIPOS.map((t) => (
              <option key={t.valor} value={t.valor}>
                {t.rotulo}
              </option>
            ))}
          </select>
        </Campo>

        <Campo id="nome-forma" rotulo="Nome">
          <input
            id="nome-forma"
            className="entrada"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder={ehCredito ? 'Ex.: Nubank' : 'Ex.: Carteira'}
            maxLength={40}
            autoComplete="off"
            required
          />
        </Campo>

        {ehCredito && (
          <>
            <Campo id="banco" rotulo="Banco">
              <input
                id="banco"
                className="entrada"
                value={banco}
                onChange={(e) => setBanco(e.target.value)}
                maxLength={40}
                autoComplete="off"
                placeholder="Opcional"
              />
            </Campo>

            <Campo id="bandeira" rotulo="Bandeira">
              <select
                id="bandeira"
                className="entrada"
                value={bandeira}
                onChange={(e) => setBandeira(e.target.value)}
              >
                {BANDEIRAS.map((b) => (
                  <option key={b} value={b}>
                    {b === 'outro' ? 'Outra' : b}
                  </option>
                ))}
              </select>
            </Campo>

            <Campo
              id="digitos"
              rotulo="Últimos 4 dígitos"
              dica="Ajuda a distinguir dois cartões do mesmo banco. Opcional."
            >
              <input
                id="digitos"
                className="entrada"
                value={digitos}
                onChange={(e) => setDigitos(e.target.value.replace(/\D/g, '').slice(0, 4))}
                inputMode="numeric"
                maxLength={4}
                placeholder="1234"
              />
            </Campo>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <Campo id="fechamento" rotulo="Fecha dia">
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

            <Aviso tipo="informacao">
              Compras feitas <strong>até o dia {fechamento}</strong> entram na fatura que vence dia{' '}
              {vencimento}
              {vencimento > fechamento ? ' do mesmo mês' : ' do mês seguinte'}. Depois disso, vão
              para a fatura seguinte.
            </Aviso>

            <CampoValor
              id="limite"
              rotulo="Limite total"
              valor={limite}
              aoMudar={setLimite}
              moeda={moeda}
              dica="Usado para calcular quanto ainda dá para gastar."
            />

            {titulares.length > 0 && (
              <Campo
                id="adicional"
                rotulo="É adicional de outro cartão?"
                dica="Cartão adicional e virtual consomem o limite do titular."
              >
                <select
                  id="adicional"
                  className="entrada"
                  value={adicionalDe}
                  onChange={(e) => setAdicionalDe(e.target.value)}
                >
                  <option value="">Não, tem limite próprio</option>
                  {titulares.map((t) => (
                    <option key={t.id} value={t.id}>
                      Adicional de {t.nome}
                    </option>
                  ))}
                </select>
              </Campo>
            )}

            <label className="caixa">
              <input
                type="checkbox"
                checked={virtual}
                onChange={(e) => setVirtual(e.target.checked)}
              />
              <span>
                <span className="caixa__titulo">Cartão virtual</span>
                <span className="caixa__dica">Número temporário para compras na internet.</span>
              </span>
            </label>
          </>
        )}

        {tipo === 'pix' && (
          <>
            <Campo id="banco-pix" rotulo="Banco">
              <input
                id="banco-pix"
                className="entrada"
                value={banco}
                onChange={(e) => setBanco(e.target.value)}
                maxLength={40}
                placeholder="Opcional"
              />
            </Campo>

            <Campo id="tipo-chave" rotulo="Tipo da chave">
              <select
                id="tipo-chave"
                className="entrada"
                value={tipoChave}
                onChange={(e) => setTipoChave(e.target.value)}
              >
                {TIPOS_DE_CHAVE.map((t) => (
                  <option key={t.valor} value={t.valor}>
                    {t.rotulo}
                  </option>
                ))}
              </select>
            </Campo>

            <Campo id="chave" rotulo="Chave" dica="Opcional. Fica guardada criptografada.">
              <input
                id="chave"
                className="entrada"
                value={chave}
                onChange={(e) => setChave(e.target.value)}
                maxLength={80}
                autoComplete="off"
              />
            </Campo>
          </>
        )}

        {perfis.length > 1 && (
          <Campo id="dono" rotulo="De quem é" dica="Deixe em branco se for compartilhado.">
            <select
              id="dono"
              className="entrada"
              value={donoId}
              onChange={(e) => setDonoId(e.target.value)}
            >
              <option value="">Compartilhado</option>
              {perfis.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </Campo>
        )}

        {editando && (
          <label className="caixa">
            <input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />
            <span>
              <span className="caixa__titulo">Em uso</span>
              <span className="caixa__dica">
                Desmarque para parar de oferecer nos novos lançamentos, mantendo o histórico.
              </span>
            </span>
          </label>
        )}

        {erro && <Aviso tipo="erro">{erro}</Aviso>}

        <button type="submit" className="botao botao--destaque botao--grande" disabled={!podeSalvar}>
          {salvando ? 'Salvando…' : editando ? 'Salvar alterações' : 'Cadastrar'}
        </button>

        {editando &&
          (confirmando ? (
            <Aviso tipo="informacao">
              <strong>Arquivar esta forma de pagamento?</strong>
              <p style={{ margin: '6px 0 12px', fontSize: 13.5 }}>
                Os lançamentos que já apontam para ela continuam intactos.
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

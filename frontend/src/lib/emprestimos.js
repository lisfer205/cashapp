/**
 * ===============================================================
 * Emprestimos
 *
 * Dinheiro que anda entre pessoas e nao e nem receita nem despesa.
 *
 * Quando voce empresta R$ 500,00 a um amigo, voce nao ficou mais
 * pobre — trocou dinheiro por um credito. E quando ele devolve,
 * voce nao ficou mais rico. Por isso emprestimo NAO entra no
 * limite de gastos do mes (regra 7 do briefing); ele mexe apenas
 * no patrimonio liquido:
 *
 *   "emprestei"          -> ativo a receber
 *   "peguei emprestado"  -> divida
 *
 * Contar emprestimo como despesa e o erro que faz o app acusar
 * estouro de limite num mes em que voce so fez um favor.
 * ===============================================================
 */

import { percentualEntre, somarPor } from './dinheiro.js';

export const DIRECOES = {
  emprestei: { rotulo: 'Me devem', sinal: 1 },
  peguei_emprestado: { rotulo: 'Eu devo', sinal: -1 },
};

export const SITUACOES = {
  pendente: { rotulo: 'Não pago', tom: 'alerta' },
  parcial: { rotulo: 'Pago em parte', tom: 'alerta' },
  quitado: { rotulo: 'Quitado', tom: 'sucesso' },
};

/**
 * Quanto ja foi pago e quanto falta.
 *
 * @param {object} emprestimo
 */
export function saldoDoEmprestimo(emprestimo) {
  const original = emprestimo.valor_original ?? 0;
  const pago = somarPor(emprestimo.pagamentos ?? [], (p) => p.valor);

  // Um pagamento a maior nao vira saldo negativo: fica quitado.
  const saldo = Math.max(original - pago, 0);

  return {
    original,
    pago,
    saldo,
    percentualPago: Math.min(percentualEntre(pago, original), 100),
    situacao: situacaoDoEmprestimo(original, pago),
    pagouAMais: pago > original,
  };
}

/** Deriva a situacao a partir dos numeros, em vez de confiar num campo. */
export function situacaoDoEmprestimo(original, pago) {
  if (original <= 0 || pago >= original) return 'quitado';
  if (pago > 0) return 'parcial';
  return 'pendente';
}

/** O prazo combinado ja passou e ainda ha saldo? */
export function estaAtrasado(emprestimo, hoje) {
  if (!emprestimo.prazo_acordado) return false;
  const { saldo } = saldoDoEmprestimo(emprestimo);
  return saldo > 0 && emprestimo.prazo_acordado < hoje;
}

/** Nome de quem esta do outro lado. */
export function nomeDaContraparte(emprestimo, perfis = []) {
  const contraparte = emprestimo.contraparte ?? {};

  if (contraparte.nome) return contraparte.nome;

  /**
   * Emprestimo antigo, de quando a contraparte podia ser um perfil
   * do grupo. Resolve o nome uma vez, na leitura, para nenhum
   * registro aparecer em branco.
   */
  if (contraparte.perfil_id) {
    return perfis.find((p) => p.id === contraparte.perfil_id)?.nome ?? 'Alguém do grupo';
  }

  return 'Não informado';
}

/**
 * Totais das duas abas da tela.
 *
 * @param {object[]} emprestimos
 * @param {string} [hoje]  para marcar os atrasados
 */
export function totaisDeEmprestimos(emprestimos, hoje) {
  const ativos = emprestimos.filter((e) => !e.arquivado);

  const detalhados = ativos.map((emprestimo) => ({
    emprestimo,
    ...saldoDoEmprestimo(emprestimo),
    atrasado: hoje ? estaAtrasado(emprestimo, hoje) : false,
  }));

  const meDevem = detalhados.filter((d) => d.emprestimo.direcao === 'emprestei');
  const euDevo = detalhados.filter((d) => d.emprestimo.direcao === 'peguei_emprestado');

  const aReceber = meDevem.reduce((soma, d) => soma + d.saldo, 0);
  const aPagar = euDevo.reduce((soma, d) => soma + d.saldo, 0);

  return {
    meDevem,
    euDevo,
    aReceber,
    aPagar,
    // Efeito liquido no patrimonio.
    liquido: aReceber - aPagar,
    atrasados: detalhados.filter((d) => d.atrasado),
  };
}

/** Registra um pagamento sem apagar os anteriores. */
export function comPagamento(emprestimo, { data, valor }) {
  const pagamentos = [...(emprestimo.pagamentos ?? []), { data, valor }].sort((a, b) =>
    a.data < b.data ? -1 : a.data > b.data ? 1 : 0,
  );

  const pago = somarPor(pagamentos, (p) => p.valor);

  return {
    ...emprestimo,
    pagamentos,
    // O status fica gravado tambem, para quem ler o JSON direto.
    status: situacaoDoEmprestimo(emprestimo.valor_original ?? 0, pago),
  };
}

/**
 * Avisos de emprestimo atrasado.
 */
export function alertasDeEmprestimos(emprestimos, hoje) {
  const { atrasados } = totaisDeEmprestimos(emprestimos, hoje);

  return atrasados.map(({ emprestimo, saldo }) => ({
    codigo: `emprestimo_atrasado:${emprestimo.id}`,
    gravidade: 'media',
    emprestimo_id: emprestimo.id,
    mensagem:
      emprestimo.direcao === 'emprestei'
        ? `O prazo combinado para receber de volta já passou.`
        : `O prazo combinado para pagar já passou.`,
    saldo,
  }));
}

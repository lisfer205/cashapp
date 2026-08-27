/**
 * ===============================================================
 * Permissoes
 *
 * Existe UM administrador por grupo. Ele nao tem permissoes
 * marcadas: ele pode tudo, por definicao. Todo o resto e ligado
 * e desligado por perfil.
 *
 * Tres coisas nunca sao concedidas a ninguem, nem por engano:
 *
 *   - conceder permissoes
 *   - transferir a administracao
 *   - importar backup (apaga tudo e nao tem volta)
 *
 * Este arquivo e a fonte unica da verdade: as telas recebem este
 * catalogo pronto do servidor, em vez de manterem uma copia que
 * um dia sai do lugar.
 * ===============================================================
 */

/**
 * O catalogo.
 *
 * "padrao" e o que uma pessoa nova recebe ao ser convidada — o
 * suficiente para ela usar o app sem depender de ninguem, e nada
 * alem disso.
 */
export const PERMISSOES = {
  // ---- Lancar ----
  lancar_proprio: {
    grupo: 'Lançar',
    rotulo: 'Registrar os próprios lançamentos',
    descricao: 'Sem isso, a pessoa só consegue olhar.',
    padrao: true,
  },
  lancar_por_outros: {
    grupo: 'Lançar',
    rotulo: 'Escolher o responsável do lançamento',
    descricao:
      'Permite lançar em nome de outra pessoa e dividir uma despesa. ' +
      'Sem isso, a pessoa só registra para si mesma.',
    padrao: false,
  },
  editar_lancamento_alheio: {
    grupo: 'Lançar',
    rotulo: 'Editar e arquivar lançamento de outra pessoa',
    padrao: false,
  },

  // ---- Ver ----
  ver_lancamentos_alheios: {
    grupo: 'Ver',
    rotulo: 'Ver os lançamentos das outras pessoas',
    descricao: 'Desligado, a pessoa vê apenas os gastos dela.',
    padrao: true,
  },
  ver_patrimonio: {
    grupo: 'Ver',
    rotulo: 'Ver o patrimônio',
    padrao: true,
  },
  ver_emprestimos: {
    grupo: 'Ver',
    rotulo: 'Ver os empréstimos',
    padrao: true,
  },

  // ---- Configurar ----
  configurar_orcamento: {
    grupo: 'Configurar',
    rotulo: 'Definir renda, limites e percentuais',
    descricao: 'Mexe nas regras que valem para o grupo inteiro.',
    padrao: false,
  },
  gerenciar_categorias: {
    grupo: 'Configurar',
    rotulo: 'Gerenciar categorias',
    padrao: false,
  },
  gerenciar_formas: {
    grupo: 'Configurar',
    rotulo: 'Gerenciar contas e cartões',
    padrao: false,
  },

  // ---- Gerenciar ----
  gerenciar_perfis: {
    grupo: 'Gerenciar',
    rotulo: 'Criar e desativar perfis',
    padrao: false,
  },
  gerenciar_metas: {
    grupo: 'Gerenciar',
    rotulo: 'Criar e editar metas',
    padrao: false,
  },
  gerenciar_patrimonio: {
    grupo: 'Gerenciar',
    rotulo: 'Cadastrar e atualizar patrimônio',
    padrao: false,
  },
  gerenciar_emprestimos: {
    grupo: 'Gerenciar',
    rotulo: 'Registrar empréstimos e pagamentos',
    padrao: false,
  },

  // ---- Dados ----
  exportar_backup: {
    grupo: 'Dados',
    rotulo: 'Exportar backup',
    descricao: 'Baixar uma cópia dos dados em JSON.',
    padrao: false,
  },
};

/** Ordem em que os grupos aparecem na tela. */
export const GRUPOS_DE_PERMISSAO = ['Lançar', 'Ver', 'Configurar', 'Gerenciar', 'Dados'];

/** O que so o administrador faz, e que nao aparece na tela de conceder. */
export const EXCLUSIVAS_DO_ADMIN = [
  'Conceder permissões',
  'Transferir a administração',
  'Importar backup',
];

export const CHAVES = Object.keys(PERMISSOES);

/** O conjunto que uma pessoa nova recebe. */
export function permissoesPadrao() {
  const mapa = {};
  for (const [chave, info] of Object.entries(PERMISSOES)) {
    mapa[chave] = info.padrao;
  }
  return mapa;
}

/**
 * As permissoes efetivas de um perfil.
 *
 * Administrador recebe tudo ligado, sempre — nao ha como
 * desmarcar uma permissao do admin e deixa-lo sem acesso ao
 * proprio grupo.
 */
export function permissoesEfetivas(perfil) {
  if (!perfil) return {};

  if (perfil.papel === 'admin') {
    return Object.fromEntries(CHAVES.map((chave) => [chave, true]));
  }

  const guardadas = perfil.permissoes ?? {};
  const padrao = permissoesPadrao();

  // Chave que nao existe no perfil (porque foi criada depois) cai
  // no padrao, em vez de virar "false" silenciosamente.
  return Object.fromEntries(
    CHAVES.map((chave) => [chave, guardadas[chave] ?? padrao[chave]]),
  );
}

/** Este perfil pode fazer isto? */
export function pode(perfil, chave) {
  if (!perfil) return false;
  if (perfil.papel === 'admin') return true;
  return permissoesEfetivas(perfil)[chave] === true;
}

/** Limpa o que veio do navegador, aceitando so as chaves conhecidas. */
export function sanearPermissoes(bruto) {
  const mapa = permissoesPadrao();
  if (!bruto || typeof bruto !== 'object') return mapa;

  for (const chave of CHAVES) {
    if (chave in bruto) mapa[chave] = bruto[chave] === true;
  }

  return mapa;
}

/** O catalogo no formato que a tela usa. */
export function catalogoParaTela() {
  return {
    grupos: GRUPOS_DE_PERMISSAO,
    exclusivasDoAdmin: EXCLUSIVAS_DO_ADMIN,
    itens: Object.entries(PERMISSOES).map(([chave, info]) => ({
      chave,
      grupo: info.grupo,
      rotulo: info.rotulo,
      descricao: info.descricao ?? null,
      padrao: info.padrao,
    })),
  };
}

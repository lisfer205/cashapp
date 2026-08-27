/**
 * ===============================================================
 * Rotas de dados
 *
 * Uma rota de leitura (GET /api/dados) e um punhado de rotas de
 * escrita.
 *
 * Por que uma leitura so, trazendo tudo: as finanças de uma
 * familia cabem tranquilamente em memoria — sao alguns milhares
 * de registros por ano, nao milhoes. Trazer tudo de uma vez
 * simplifica o app inteiro: os calculos rodam localmente, as
 * telas trocam de periodo sem esperar rede, e o modo offline da
 * Fase 5 vem quase de graca.
 *
 * Se um dia isso ficar pesado, o lugar de paginar e aqui — sem
 * mexer em nenhuma tela.
 * ===============================================================
 */

import { randomUUID } from 'node:crypto';

import {
  HORAS_DE_CONVITE,
  atualizarBanco,
  atualizarEstado,
  criarPerfil,
  gerarCodigoDeConvite,
  lerBanco,
  lerEstado,
  montarConvite,
  perfilPorId,
  perfisDoGrupo,
} from '../lib/bd.js';
import { acharOuFalhar, contextoDoGrupo, registrarColecao } from '../lib/colecao.js';
import {
  validarAporte,
  validarAvaliacao,
  validarCategoria,
  validarConfigVersion,
  validarEmprestimo,
  validarFormaPagamento,
  validarGrupo,
  validarLancamento,
  validarMeta,
  validarPagamento,
  validarPatrimonio,
  validarPerfil,
} from '../lib/entidades.js';
import { catalogoDeFormas } from '../lib/formas.js';
import { ErroHttp, lerCorpoJson, responderJson } from '../lib/http.js';
import {
  catalogoParaTela,
  permissoesEfetivas,
  pode,
  sanearPermissoes,
} from '../lib/permissoes.js';
import { conferirLogin } from '../lib/passkey.js';
import {
  exigirAdmin,
  exigirPermissao,
  exigirSessao,
  lerDesafio,
  limparDesafio,
} from '../lib/sessao.js';
import { codigoMoeda, corpoObjeto, lista } from '../lib/validacao.js';

/**
 * Campos do perfil que saem para o frontend.
 *
 * As permissoes de OUTRA pessoa so saem para o administrador. Uma
 * pessoa comum ve as proprias (que vem em "permissoes", na
 * resposta de /api/dados) e nada alem disso.
 */
function resumoDePerfil(perfil, { incluirPermissoes = false } = {}) {
  return {
    id: perfil.id,
    nome: perfil.nome,
    avatar_cor: perfil.avatar_cor,
    papel: perfil.papel,
    ativo: perfil.ativo,
    // Serve para a tela avisar que o convite dela ainda nao foi usado.
    convite_pendente: Boolean(perfil.convite),
    ...(incluirPermissoes ? { permissoes: permissoesEfetivas(perfil) } : {}),
  };
}

export function registrarRotasDeDados(roteador) {
  // =============================================================
  // Leitura
  // =============================================================

  roteador.get('/api/dados', async (req, res) => {
    const { perfil, grupo, banco } = await exigirSessao(req);
    const estado = await lerEstado(grupo.id);

    const minhas = permissoesEfetivas(perfil);

    /**
     * O que a pessoa nao pode ver simplesmente NAO SAI daqui.
     *
     * Esconder a aba no menu resolve a experiencia; e este filtro
     * que resolve a seguranca. Mandar tudo e deixar a tela
     * decidir o que mostrar seria proteger com cortina.
     */
    /**
     * "Meu" inclui a despesa que outra pessoa registrou e dividiu
     * comigo. Ela pesa no meu limite; escondê-la deixaria a barra
     * consumida por um gasto que eu nao consigo achar em lugar
     * nenhum -- e o app viraria mentiroso justo onde precisa ser
     * confiavel.
     *
     * O que vaza aqui e apenas a parte que ja e minha por
     * definicao. As despesas de terceiros em que eu nao entro
     * continuam invisiveis.
     */
    const meu = (lancamento) =>
      lancamento.perfil_id === perfil.id ||
      (lancamento.divisao ?? []).some((parte) => parte.perfil_id === perfil.id);

    const lancamentos = minhas.ver_lancamentos_alheios
      ? (estado.lancamentos ?? [])
      : (estado.lancamentos ?? []).filter(meu);

    responderJson(res, 200, {
      grupo: {
        id: grupo.id,
        nome: grupo.nome,
        moeda: grupo.moeda,
        configuracoes_versionadas: grupo.configuracoes_versionadas ?? [],
      },
      perfil: resumoDePerfil(perfil, { incluirPermissoes: true }),
      perfis: perfisDoGrupo(banco, grupo.id, { incluirInativos: true }).map((p) =>
        resumoDePerfil(p, { incluirPermissoes: perfil.papel === 'admin' || p.id === perfil.id }),
      ),

      /** As permissoes de quem esta pedindo, ja resolvidas. */
      permissoes: minhas,
      /** O catalogo, para a tela nao manter uma copia que sai do lugar. */
      catalogoDePermissoes: catalogoParaTela(),
      catalogoDeFormas: catalogoDeFormas(),

      categorias: estado.categorias ?? [],
      formas_pagamento: estado.formas_pagamento ?? [],
      lancamentos,
      metas: estado.metas ?? [],
      patrimonio: minhas.ver_patrimonio ? (estado.patrimonio ?? []) : [],
      emprestimos: minhas.ver_emprestimos ? (estado.emprestimos ?? []) : [],
    });
  });

  // =============================================================
  // Colecoes
  // =============================================================

  /**
   * Lancamentos tem tres permissoes distintas, porque sao tres
   * coisas diferentes: registrar o proprio gasto, registrar em
   * nome de outra pessoa, e mexer no registro alheio.
   */
  registrarColecao(roteador, {
    caminho: '/api/lancamentos',
    chave: 'lancamentos',
    nomeAmigavel: 'O lançamento',
    validar: validarLancamento,
    permissao: 'lancar_proprio',
    permissaoParaOutros: 'lancar_por_outros',
    permissaoParaEditarAlheio: 'editar_lancamento_alheio',
  });

  registrarColecao(roteador, {
    caminho: '/api/categorias',
    chave: 'categorias',
    nomeAmigavel: 'A categoria',
    validar: validarCategoria,
    permissao: 'gerenciar_categorias',
  });

  registrarColecao(roteador, {
    caminho: '/api/formas-pagamento',
    chave: 'formas_pagamento',
    nomeAmigavel: 'A forma de pagamento',
    validar: validarFormaPagamento,
    permissao: 'gerenciar_formas',
  });

  registrarColecao(roteador, {
    caminho: '/api/metas',
    chave: 'metas',
    nomeAmigavel: 'A meta',
    validar: validarMeta,
    permissao: 'gerenciar_metas',
    camposIniciais: () => ({ historico_aportes: [] }),
  });

  registrarColecao(roteador, {
    caminho: '/api/patrimonio',
    chave: 'patrimonio',
    nomeAmigavel: 'O bem',
    validar: validarPatrimonio,
    permissao: 'gerenciar_patrimonio',
    camposIniciais: () => ({ historico_valores: [], aportes: [] }),
  });

  registrarColecao(roteador, {
    caminho: '/api/emprestimos',
    chave: 'emprestimos',
    nomeAmigavel: 'O empréstimo',
    validar: validarEmprestimo,
    permissao: 'gerenciar_emprestimos',
    camposIniciais: () => ({ pagamentos: [], status: 'pendente' }),
  });

  // =============================================================
  // Lancamentos em lote (parcelamento e recorrencia)
  // =============================================================

  /**
   * Recebe varios lancamentos de uma vez.
   *
   * Uma compra em 12x vira 12 lancamentos. Quem calcula as datas
   * e divide os centavos e o frontend (frontend/src/lib/cartao.js),
   * porque e la que mora toda a regra de negocio testada. O
   * servidor valida cada item exatamente como validaria um
   * lancamento avulso — nada entra sem passar pela mesma peneira.
   *
   * Grava tudo ou nada: uma parcela invalida no meio nao pode
   * deixar meia compra registrada.
   */
  roteador.post('/api/lancamentos/lote', async (req, res) => {
    const contexto = await contextoDoGrupo(req, { permissao: 'lancar_proprio' });
    const corpo = corpoObjeto(await lerCorpoJson(req));
    const brutos = lista(corpo.lancamentos, 'os lançamentos', { max: 120, obrigatorio: true });

    if (brutos.length === 0) {
      throw new ErroHttp(400, 'Nenhum lançamento foi enviado.', 'lote_vazio');
    }

    const agora = new Date().toISOString();
    const podeLancarPorOutros = pode(contexto.sessao.perfil, 'lancar_por_outros');

    const itens = brutos.map((bruto) => {
      const dados = validarLancamento(bruto, contexto);

      // Mesma regra do lancamento avulso: sem a permissao, so da
      // para registrar para si mesmo, sozinho.
      if (!podeLancarPorOutros) {
        const envolvidos = new Set([
          dados.perfil_id,
          ...(dados.divisao ?? []).map((parte) => parte.perfil_id),
        ]);
        envolvidos.delete(contexto.sessao.perfil.id);

        if (envolvidos.size > 0) {
          throw new ErroHttp(
            403,
            'Você só pode registrar lançamentos para você mesmo.',
            'sem_permissao',
          );
        }
      }

      return {
        id: randomUUID(),
        grupo_id: contexto.sessao.grupo.id,
        ...dados,
        arquivado: false,
        criado_em: agora,
        atualizado_em: agora,
        criado_por_perfil_id: contexto.sessao.perfil.id,
      };
    });

    await atualizarEstado(contexto.sessao.grupo.id, (estado) => {
      if (!estado.lancamentos) estado.lancamentos = [];
      estado.lancamentos.push(...itens);
    });

    responderJson(res, 201, { itens });
  });

  // =============================================================
  // Aportes, avaliacoes e pagamentos
  //
  // Sao acrescimos ao historico, nunca substituicoes: e o
  // historico que permite responder "quando foi que isso mudou?".
  // =============================================================

  roteador.post('/api/metas/:id/aportes', async (req, res, { parametros }) => {
    const contexto = await contextoDoGrupo(req, { permissao: 'gerenciar_metas' });
    const aporte = validarAporte(await lerCorpoJson(req), contexto);

    let meta;

    await atualizarEstado(contexto.sessao.grupo.id, (estado) => {
      meta = acharOuFalhar(estado.metas, parametros.id, 'A meta');

      if (!meta.historico_aportes) meta.historico_aportes = [];
      meta.historico_aportes.push({ ...aporte, registrado_em: new Date().toISOString() });

      meta.valor_acumulado = (meta.valor_acumulado ?? 0) + aporte.valor;
      // Bateu o alvo: marca sozinha, sem esperar alguem lembrar.
      if (meta.valor_acumulado >= meta.valor_alvo) meta.concluida = true;

      meta.atualizado_em = new Date().toISOString();
    });

    responderJson(res, 201, { item: meta });
  });

  roteador.post('/api/patrimonio/:id/avaliacoes', async (req, res, { parametros }) => {
    const contexto = await contextoDoGrupo(req, { permissao: 'gerenciar_patrimonio' });
    const avaliacao = validarAvaliacao(await lerCorpoJson(req));

    let bem;

    await atualizarEstado(contexto.sessao.grupo.id, (estado) => {
      bem = acharOuFalhar(estado.patrimonio, parametros.id, 'O bem');

      if (!bem.historico_valores) bem.historico_valores = [];
      bem.historico_valores.push(avaliacao);
      bem.historico_valores.sort((a, b) => (a.data < b.data ? -1 : 1));

      // A avaliacao mais recente vira o valor de referencia; a
      // projecao automatica passa a contar a partir dela.
      bem.valor_atual = bem.historico_valores.at(-1).valor;
      bem.atualizado_em = new Date().toISOString();
    });

    responderJson(res, 201, { item: bem });
  });

  roteador.post('/api/emprestimos/:id/pagamentos', async (req, res, { parametros }) => {
    const contexto = await contextoDoGrupo(req, { permissao: 'gerenciar_emprestimos' });
    const pagamento = validarPagamento(await lerCorpoJson(req));

    let emprestimo;

    await atualizarEstado(contexto.sessao.grupo.id, (estado) => {
      emprestimo = acharOuFalhar(estado.emprestimos, parametros.id, 'O empréstimo');

      if (!emprestimo.pagamentos) emprestimo.pagamentos = [];
      emprestimo.pagamentos.push(pagamento);
      emprestimo.pagamentos.sort((a, b) => (a.data < b.data ? -1 : 1));

      const pago = emprestimo.pagamentos.reduce((soma, p) => soma + p.valor, 0);
      emprestimo.status =
        pago >= emprestimo.valor_original ? 'quitado' : pago > 0 ? 'parcial' : 'pendente';

      emprestimo.atualizado_em = new Date().toISOString();
    });

    responderJson(res, 201, { item: emprestimo });
  });

  // =============================================================
  // Configuracao versionada
  // =============================================================

  /**
   * Cria uma versao nova da configuracao.
   *
   * Nunca substitui a anterior — este e o coracao da arquitetura.
   * A lista so cresce, e cada calculo escolhe a versao que valia
   * na data que ele esta calculando.
   */
  roteador.post('/api/configuracoes', async (req, res) => {
    const contexto = await contextoDoGrupo(req, { permissao: 'configurar_orcamento' });
    const versao = validarConfigVersion(await lerCorpoJson(req), contexto);

    const nova = {
      id: randomUUID(),
      ...versao,
      criada_em: new Date().toISOString(),
      criada_por_perfil_id: contexto.sessao.perfil.id,
    };

    await atualizarBanco((banco) => {
      const grupo = banco.grupos.find((g) => g.id === contexto.sessao.grupo.id);
      if (!grupo) throw new ErroHttp(404, 'Grupo não encontrado.', 'nao_encontrado');

      if (!grupo.configuracoes_versionadas) grupo.configuracoes_versionadas = [];
      grupo.configuracoes_versionadas.push(nova);
    });

    responderJson(res, 201, { item: nova });
  });

  // =============================================================
  // Backup
  // =============================================================

  /**
   * Monta o arquivo de backup.
   *
   * Vem do servidor, e não montado pela tela a partir do que ela
   * tem em memória — quem não pode ver o patrimônio recebe a
   * lista vazia em /api/dados, e um backup montado no navegador
   * sairia incompleto sem ninguém perceber.
   */
  roteador.get('/api/backup', async (req, res) => {
    const { grupo, banco } = await exigirPermissao(req, 'exportar_backup');
    const estado = await lerEstado(grupo.id);

    responderJson(res, 200, {
      aplicativo: 'cashapp',
      versao: 1,
      exportado_em: new Date().toISOString(),
      grupo: {
        nome: grupo.nome,
        moeda: grupo.moeda,
        configuracoes_versionadas: grupo.configuracoes_versionadas ?? [],
      },
      // Sem passkeys: elas são do aparelho, não do backup.
      perfis: perfisDoGrupo(banco, grupo.id, { incluirInativos: true }).map((p) => ({
        id: p.id,
        nome: p.nome,
        avatar_cor: p.avatar_cor,
        papel: p.papel,
        ativo: p.ativo,
        permissoes: p.permissoes ?? null,
      })),
      categorias: estado.categorias ?? [],
      formas_pagamento: estado.formas_pagamento ?? [],
      lancamentos: estado.lancamentos ?? [],
      metas: estado.metas ?? [],
      patrimonio: estado.patrimonio ?? [],
      emprestimos: estado.emprestimos ?? [],
    });
  });

  /**
   * Restaura um backup exportado pelo próprio app.
   *
   * Substitui TODOS os dados financeiros do grupo pelo conteúdo
   * do arquivo. É uma operação destrutiva de propósito: restaurar
   * um backup significa voltar ao estado daquele momento, não
   * mesclar com o que existe hoje.
   *
   * Perfis que aparecem no backup e não existem mais são
   * recriados sem passkey. Sem isso, restaurar num servidor novo
   * deixaria todo lançamento apontando para um perfil inexistente
   * — e a tela mostraria "Perfil removido" em tudo.
   */
  roteador.post('/api/backup/importar', async (req, res) => {
    const sessao = await exigirAdmin(req);

    // Um backup carrega anos de lançamentos; o limite padrão de
    // 1 MB dos formulários não serve aqui.
    const corpo = corpoObjeto(await lerCorpoJson(req, { limiteBytes: 20 * 1024 * 1024 }));

    if (corpo.aplicativo !== 'cashapp') {
      throw new ErroHttp(
        400,
        'Este arquivo não parece ser um backup do Cashapp.',
        'backup_invalido',
      );
    }

    if (corpo.versao !== 1) {
      throw new ErroHttp(
        400,
        `Este backup foi feito por uma versão diferente do app (versão ${corpo.versao}).`,
        'versao_incompativel',
      );
    }

    const colecoes = ['categorias', 'formas_pagamento', 'lancamentos', 'metas', 'patrimonio', 'emprestimos'];

    for (const chave of colecoes) {
      lista(corpo[chave], `a lista de ${chave}`, { max: 200000 });
    }

    // ---- Recria os perfis que sumiram ----
    const perfisDoBackup = lista(corpo.perfis, 'a lista de perfis', { max: 50 });
    let recriados = 0;

    await atualizarBanco((banco) => {
      const existentes = new Set(
        perfisDoGrupo(banco, sessao.grupo.id, { incluirInativos: true }).map((p) => p.id),
      );

      for (const doBackup of perfisDoBackup) {
        if (!doBackup?.id || existentes.has(doBackup.id)) continue;

        banco.perfis.push({
          id: doBackup.id,
          grupo_id: sessao.grupo.id,
          nome: String(doBackup.nome ?? 'Perfil restaurado').slice(0, 40),
          avatar_cor: /^#[0-9a-fA-F]{6}$/.test(doBackup.avatar_cor ?? '')
            ? doBackup.avatar_cor
            : '#7b8794',
          papel: doBackup.papel === 'admin' ? 'admin' : 'membro',
          ativo: doBackup.ativo !== false,
          criado_em: new Date().toISOString(),
          versao_sessao: 1,
        });

        recriados += 1;
      }

      // ---- Grupo e histórico de configuração ----
      const grupo = banco.grupos.find((g) => g.id === sessao.grupo.id);
      if (corpo.grupo?.nome) grupo.nome = String(corpo.grupo.nome).slice(0, 60);
      if (corpo.grupo?.moeda) grupo.moeda = codigoMoeda(corpo.grupo.moeda);
      if (Array.isArray(corpo.grupo?.configuracoes_versionadas)) {
        grupo.configuracoes_versionadas = corpo.grupo.configuracoes_versionadas;
      }
    });

    // ---- Dados financeiros ----
    await atualizarEstado(sessao.grupo.id, (estado) => {
      for (const chave of colecoes) {
        estado[chave] = corpo[chave] ?? [];
      }
      estado.restaurado_em = new Date().toISOString();
    });

    responderJson(res, 200, {
      ok: true,
      perfisRecriados: recriados,
      totais: Object.fromEntries(colecoes.map((chave) => [chave, (corpo[chave] ?? []).length])),
    });
  });

  // =============================================================
  // Grupo e perfis
  // =============================================================

  roteador.patch('/api/grupo', async (req, res) => {
    const { grupo: grupoDaSessao } = await exigirPermissao(req, 'configurar_orcamento');
    const dados = validarGrupo(await lerCorpoJson(req));

    let atualizado;

    await atualizarBanco((banco) => {
      const grupo = banco.grupos.find((g) => g.id === grupoDaSessao.id);
      if (!grupo) throw new ErroHttp(404, 'Grupo não encontrado.', 'nao_encontrado');

      Object.assign(grupo, dados);
      atualizado = { id: grupo.id, nome: grupo.nome, moeda: grupo.moeda };
    });

    responderJson(res, 200, { item: atualizado });
  });

  /**
   * Cria um perfil e ja devolve o codigo de convite.
   *
   * O codigo aparece UMA vez, aqui. Depois disso so fica gravado
   * o hash dele — se a pessoa perder, o caminho e gerar outro, e
   * nao recuperar o antigo.
   */
  roteador.post('/api/perfis', async (req, res) => {
    const { grupo, perfil: quemPediu } = await exigirPermissao(req, 'gerenciar_perfis');
    const corpo = corpoObjeto(await lerCorpoJson(req));
    const dados = validarPerfil(corpo);
    const permissoes = sanearPermissoes(corpo.permissoes);

    const codigo = gerarCodigoDeConvite();
    let novo;

    await atualizarBanco((banco) => {
      const existentes = perfisDoGrupo(banco, grupo.id, { incluirInativos: true });

      // Um limite qualquer, so para nao existir caminho para
      // encher o arquivo criando perfis sem parar.
      if (existentes.length >= 20) {
        throw new ErroHttp(400, 'Este grupo já tem perfis demais.', 'limite_de_perfis');
      }

      novo = criarPerfil(banco, {
        grupoId: grupo.id,
        nome: dados.nome,
        avatarCor: dados.avatar_cor,
        // Perfil novo nunca nasce administrador. Virar admin
        // acontece so pela transferencia, com confirmacao.
        papel: 'membro',
        permissoes,
      });

      novo.convite = montarConvite(codigo, quemPediu.id);
    });

    responderJson(res, 201, {
      item: resumoDePerfil(novo, { incluirPermissoes: true }),
      convite: { codigo, expira_em: novo.convite.expira_em, horas: HORAS_DE_CONVITE },
    });
  });

  /** Gera um convite novo (o anterior deixa de valer). */
  roteador.post('/api/perfis/:id/convite', async (req, res, { parametros }) => {
    const sessao = await exigirPermissao(req, 'gerenciar_perfis');
    const codigo = gerarCodigoDeConvite();

    let alvo;

    await atualizarBanco((banco) => {
      const perfil = perfilPorId(banco, parametros.id);

      if (!perfil || perfil.grupo_id !== sessao.grupo.id) {
        throw new ErroHttp(404, 'Perfil não encontrado.', 'nao_encontrado');
      }

      const jaTemPasskey = banco.passkeys.some((k) => k.perfil_id === perfil.id);
      if (jaTemPasskey) {
        throw new ErroHttp(
          400,
          'Esta pessoa já cadastrou o acesso dela. Convite serve só para o primeiro acesso.',
          'ja_tem_acesso',
        );
      }

      perfil.convite = montarConvite(codigo, sessao.perfil.id);
      alvo = perfil;
    });

    responderJson(res, 201, {
      item: resumoDePerfil(alvo),
      convite: { codigo, expira_em: alvo.convite.expira_em, horas: HORAS_DE_CONVITE },
    });
  });

  roteador.patch('/api/perfis/:id', async (req, res, { parametros }) => {
    const sessao = await exigirPermissao(req, 'gerenciar_perfis');
    const dados = validarPerfil(await lerCorpoJson(req));

    let atualizado;

    await atualizarBanco((banco) => {
      const perfil = perfilPorId(banco, parametros.id);

      if (!perfil || perfil.grupo_id !== sessao.grupo.id) {
        throw new ErroHttp(404, 'Perfil não encontrado.', 'nao_encontrado');
      }

      // Nome e cor. O papel nao passa por aqui de proposito.
      Object.assign(perfil, { nome: dados.nome, avatar_cor: dados.avatar_cor });
      atualizado = perfil;
    });

    responderJson(res, 200, { item: resumoDePerfil(atualizado) });
  });

  /**
   * Conceder permissoes — exclusivo do administrador.
   *
   * Nao e uma permissao concedivel: se fosse, alguem com ela
   * poderia se dar todas as outras, e o controle nao valeria nada.
   */
  roteador.patch('/api/perfis/:id/permissoes', async (req, res, { parametros }) => {
    const sessao = await exigirAdmin(req);
    const corpo = corpoObjeto(await lerCorpoJson(req));
    const permissoes = sanearPermissoes(corpo.permissoes);

    let atualizado;

    await atualizarBanco((banco) => {
      const perfil = perfilPorId(banco, parametros.id);

      if (!perfil || perfil.grupo_id !== sessao.grupo.id) {
        throw new ErroHttp(404, 'Perfil não encontrado.', 'nao_encontrado');
      }

      if (perfil.papel === 'admin') {
        throw new ErroHttp(
          400,
          'O administrador já pode tudo — não há o que marcar ou desmarcar.',
          'admin_nao_tem_permissoes',
        );
      }

      perfil.permissoes = permissoes;
      atualizado = perfil;
    });

    responderJson(res, 200, { item: resumoDePerfil(atualizado, { incluirPermissoes: true }) });
  });

  /**
   * Transfere a administracao.
   *
   * Operacao sem volta pelo app: quem transfere deixa de ser
   * administrador na hora, e so o novo administrador pode
   * devolver. Por isso duas travas:
   *
   *   1. exige a passkey de novo, aqui e agora — nao basta estar
   *      logado, e nao basta um clique
   *   2. existe uma saida pelo servidor, em api/scripts/, para o
   *      caso de a outra pessoa sumir com o acesso
   */
  roteador.post('/api/perfis/:id/transferir-admin', async (req, res, { parametros }) => {
    const sessao = await exigirAdmin(req);
    const { desafio, perfilId } = lerDesafio(req, 'reautenticacao');

    if (perfilId !== sessao.perfil.id) {
      throw new ErroHttp(400, 'A confirmação não pertence a você.', 'desafio_invalido');
    }

    const corpo = corpoObjeto(await lerCorpoJson(req));
    const resposta = corpoObjeto(corpo.resposta);

    const banco = await lerBanco();
    const passkey = banco.passkeys.find((k) => k.id === resposta.id);

    // A passkey precisa ser de quem esta transferindo.
    if (!passkey || passkey.perfil_id !== sessao.perfil.id) {
      throw new ErroHttp(401, 'Não foi possível confirmar sua identidade.', 'confirmacao_invalida');
    }

    let resultado;
    try {
      resultado = await conferirLogin(resposta, passkey, desafio);
    } catch {
      throw new ErroHttp(401, 'Não foi possível confirmar sua identidade.', 'confirmacao_invalida');
    }

    if (!resultado.verified) {
      throw new ErroHttp(401, 'Não foi possível confirmar sua identidade.', 'confirmacao_invalida');
    }

    let novoAdmin;

    await atualizarBanco((b) => {
      const alvo = perfilPorId(b, parametros.id);

      if (!alvo || alvo.grupo_id !== sessao.grupo.id || !alvo.ativo) {
        throw new ErroHttp(404, 'Perfil não encontrado.', 'nao_encontrado');
      }
      if (alvo.id === sessao.perfil.id) {
        throw new ErroHttp(400, 'Você já é o administrador.', 'ja_e_admin');
      }
      if (!b.passkeys.some((k) => k.perfil_id === alvo.id)) {
        throw new ErroHttp(
          400,
          'Essa pessoa ainda não cadastrou o acesso dela. Ela precisa entrar pelo menos uma vez antes de virar administradora.',
          'sem_acesso_ainda',
        );
      }

      const anterior = perfilPorId(b, sessao.perfil.id);

      // Um administrador por grupo: o bastão passa, não duplica.
      anterior.papel = 'membro';
      anterior.permissoes = permissoesEfetivas(anterior);

      alvo.papel = 'admin';
      alvo.permissoes = null;

      novoAdmin = alvo;
    });

    limparDesafio(res);

    responderJson(res, 200, {
      item: resumoDePerfil(novoAdmin),
      aviso: 'Você deixou de ser administrador deste grupo.',
    });
  });

  /**
   * Desativa um perfil.
   *
   * Nao apaga: o historico dele continua nos resumos antigos. O
   * que acontece e que ele perde o acesso na hora, porque a
   * versao da sessao muda e todos os cookies dele deixam de valer.
   */
  roteador.delete('/api/perfis/:id', async (req, res, { parametros }) => {
    const sessao = await exigirPermissao(req, 'gerenciar_perfis');

    if (parametros.id === sessao.perfil.id) {
      throw new ErroHttp(
        400,
        'Você não pode desativar o seu próprio perfil.',
        'nao_pode_se_desativar',
      );
    }

    let desativado;

    await atualizarBanco((banco) => {
      const perfil = perfilPorId(banco, parametros.id);

      if (!perfil || perfil.grupo_id !== sessao.grupo.id) {
        throw new ErroHttp(404, 'Perfil não encontrado.', 'nao_encontrado');
      }

      if (perfil.papel === 'admin') {
        throw new ErroHttp(
          400,
          'O administrador não pode ser desativado. Transfira a administração primeiro.',
          'e_o_admin',
        );
      }

      perfil.ativo = false;
      perfil.desativado_em = new Date().toISOString();
      // Derruba as sessoes abertas deste perfil na hora.
      perfil.versao_sessao += 1;

      desativado = perfil;
    });

    responderJson(res, 200, { item: resumoDePerfil(desativado) });
  });
}

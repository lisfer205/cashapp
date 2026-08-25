/**
 * ===============================================================
 * Primeiro acesso
 *
 * Duas rotas so, mas com uma regra de seguranca importante:
 * a criacao do grupo fica aberta somente enquanto NAO existir
 * nenhuma passkey no sistema inteiro.
 *
 * Ou seja, existe uma janela de configuracao que se fecha sozinha
 * no instante em que a primeira digital e cadastrada. Depois
 * disso, ninguem cria grupo nem perfil sem estar autenticado.
 *
 * Enquanto essa janela esta aberta, chamar a rota de novo nao
 * duplica nada: ela reaproveita o grupo e o perfil ja criados e
 * so atualiza os nomes. Isso deixa o cadastro repetivel se algo
 * der errado no meio (a pessoa cancelar a digital, por exemplo).
 * ===============================================================
 */

import {
  atualizarBanco,
  criarGrupo,
  criarPerfil,
  estaConfigurado,
  lerBanco,
  perfisDoGrupo,
  prepararEstadoInicial,
  temAlgumaPasskey,
  CORES_DE_AVATAR,
} from '../lib/bd.js';
import { ErroHttp, lerCorpoJson, responderJson } from '../lib/http.js';
import { criarLimitador, ipDaRequisicao } from '../lib/limitador.js';
import { gerarOpcoesDeRegistro } from '../lib/passkey.js';
import { guardarDesafio } from '../lib/sessao.js';
import { codigoMoeda, corpoObjeto, corHex, texto } from '../lib/validacao.js';

/**
 * Limite generoso: e uma acao que acontece uma vez na vida.
 * Existe so para impedir que alguem fique martelando a rota.
 */
const limitador = criarLimitador({
  nome: 'configuracao-inicial',
  janelaMs: 60 * 60 * 1000,
  maximo: 20,
});

export function registrarRotasDeConfiguracao(roteador) {
  /**
   * Diz ao frontend qual tela mostrar: primeiro acesso ou login.
   *
   * Nao revela nome de grupo nem de perfis. Antes de alguem se
   * autenticar, a resposta e um sim ou nao e nada mais.
   */
  roteador.get('/api/configuracao/estado', async (req, res) => {
    const banco = await lerBanco();

    responderJson(res, 200, {
      // "Configurado" quer dizer utilizavel: tem grupo E tem pelo
      // menos uma passkey. Um grupo sem passkey e um cadastro que
      // ficou pela metade.
      configurado: estaConfigurado(banco) && temAlgumaPasskey(banco),
      coresDisponiveis: CORES_DE_AVATAR,
    });
  });

  /**
   * Cria o grupo familiar e o primeiro perfil (sempre admin), e
   * devolve o convite para o aparelho criar a passkey.
   *
   * O cadastro so se completa na rota /api/auth/registro/verificar.
   */
  roteador.post('/api/configuracao/inicial', async (req, res) => {
    const controle = limitador.verificar(ipDaRequisicao(req));
    if (!controle.permitido) {
      throw new ErroHttp(
        429,
        `Muitas tentativas. Aguarde ${controle.esperaSegundos} segundos.`,
        'muitas_tentativas',
      );
    }

    const corpo = corpoObjeto(await lerCorpoJson(req));
    const dadosGrupo = corpoObjeto(corpo.grupo ?? {});
    const dadosPerfil = corpoObjeto(corpo.perfil ?? {});

    const nomeGrupo = texto(dadosGrupo.nome, 'o nome da família', { min: 2, max: 60 });
    const moeda = codigoMoeda(dadosGrupo.moeda);
    const nomePerfil = texto(dadosPerfil.nome, 'seu nome', { min: 2, max: 40 });
    const cor = corHex(dadosPerfil.cor, 'a cor do perfil', CORES_DE_AVATAR[0]);

    // A janela de configuracao esta fechada?
    const bancoAtual = await lerBanco();
    if (temAlgumaPasskey(bancoAtual)) {
      throw new ErroHttp(
        409,
        'Este servidor já foi configurado. Entre com sua passkey.',
        'ja_configurado',
      );
    }

    let perfilId = null;

    await atualizarBanco((banco) => {
      // Confere de novo dentro da fila de escrita: entre a leitura
      // acima e este ponto, outra requisicao pode ter concluido o
      // cadastro.
      if (temAlgumaPasskey(banco)) {
        throw new ErroHttp(
          409,
          'Este servidor já foi configurado. Entre com sua passkey.',
          'ja_configurado',
        );
      }

      let grupo = banco.grupos[0];

      if (grupo) {
        // Retomada de um cadastro que ficou pela metade: atualiza
        // em vez de criar de novo.
        grupo.nome = nomeGrupo;
        grupo.moeda = moeda;
      } else {
        grupo = criarGrupo(banco, { nome: nomeGrupo, moeda });
      }

      let perfil = perfisDoGrupo(banco, grupo.id)[0];

      if (perfil) {
        perfil.nome = nomePerfil;
        perfil.avatar_cor = cor;
      } else {
        perfil = criarPerfil(banco, {
          grupoId: grupo.id,
          nome: nomePerfil,
          avatarCor: cor,
          papel: 'admin',
        });
      }

      perfilId = perfil.id;
    });

    // Cria o arquivo financeiro do grupo com as categorias padrao.
    const banco = await lerBanco();
    const grupo = banco.grupos[0];
    await prepararEstadoInicial(grupo.id);

    const perfil = banco.perfis.find((p) => p.id === perfilId);
    const opcoes = await gerarOpcoesDeRegistro(banco, perfil, grupo);

    // O desafio viaja num cookie assinado de 5 minutos, junto com
    // o perfil a que ele pertence.
    guardarDesafio(res, { desafio: opcoes.challenge, tipo: 'registro', perfilId: perfil.id });

    responderJson(res, 200, { perfilId: perfil.id, opcoes });
  });
}

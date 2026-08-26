/**
 * ===============================================================
 * Autenticacao por passkey
 *
 * O fluxo tem sempre dois passos, tanto para cadastrar quanto
 * para entrar:
 *
 *   1. o servidor sorteia um desafio e manda as opcoes
 *   2. o aparelho assina o desafio e o servidor confere
 *
 * O desafio existe para impedir "replay": gravar a resposta de um
 * login e reenviar depois nao funciona, porque o numero sorteado
 * e diferente a cada vez.
 * ===============================================================
 */

import {
  atualizarBanco,
  criarPasskey,
  grupoPorId,
  lerBanco,
  passkeyPorId,
  passkeysDoPerfil,
  perfilPorConvite,
  perfilPorId,
  perfisDoGrupo,
  temAlgumaPasskey,
} from '../lib/bd.js';
import { ErroHttp, lerCorpoJson, responderJson, responderVazio } from '../lib/http.js';
import { criarLimitador, ipDaRequisicao } from '../lib/limitador.js';
import {
  apelidarDispositivo,
  conferirLogin,
  conferirRegistro,
  gerarOpcoesDeLogin,
  gerarOpcoesDeReautenticacao,
  gerarOpcoesDeRegistro,
} from '../lib/passkey.js';
import {
  abrirSessao,
  exigirSessao,
  fecharSessao,
  guardarDesafio,
  limparDesafio,
  lerDesafio,
} from '../lib/sessao.js';
import { permissoesEfetivas } from '../lib/permissoes.js';
import { corpoObjeto, texto } from '../lib/validacao.js';

/**
 * Dez tentativas a cada cinco minutos, por IP.
 *
 * Passkey nao e adivinhavel por forca bruta como senha, entao o
 * limite aqui protege menos contra "descobrir a chave" e mais
 * contra alguem usando a rota para sobrecarregar o servidor.
 */
const limitadorDeLogin = criarLimitador({
  nome: 'login',
  janelaMs: 5 * 60 * 1000,
  maximo: 10,
});

/** Campos do perfil que podem sair para o frontend. */
function resumoDePerfil(perfil) {
  return {
    id: perfil.id,
    nome: perfil.nome,
    avatar_cor: perfil.avatar_cor,
    papel: perfil.papel,
    ativo: perfil.ativo,
    permissoes: permissoesEfetivas(perfil),
  };
}

/** Campos da passkey que podem sair para o frontend (nunca a chave). */
function resumoDePasskey(passkey) {
  return {
    id: passkey.id,
    apelido: passkey.apelido,
    criado_em: passkey.criado_em,
    ultimo_uso_em: passkey.ultimo_uso_em,
    com_backup: passkey.com_backup,
  };
}

function conferirLimite(req) {
  const controle = limitadorDeLogin.verificar(ipDaRequisicao(req));
  if (!controle.permitido) {
    throw new ErroHttp(
      429,
      `Muitas tentativas seguidas. Aguarde ${controle.esperaSegundos} segundos e tente de novo.`,
      'muitas_tentativas',
    );
  }
}

export function registrarRotasDeAutenticacao(roteador) {
  // -------------------------------------------------------------
  // Cadastrar uma passkey em outro aparelho
  //
  // Usado por quem ja entrou e quer adicionar o celular. O
  // cadastro do primeiro aparelho acontece em
  // /api/configuracao/inicial.
  // -------------------------------------------------------------
  roteador.post('/api/auth/registro/opcoes', async (req, res) => {
    const { perfil, grupo, banco } = await exigirSessao(req);

    const opcoes = await gerarOpcoesDeRegistro(banco, perfil, grupo);
    guardarDesafio(res, { desafio: opcoes.challenge, tipo: 'registro', perfilId: perfil.id });

    responderJson(res, 200, { opcoes });
  });

  // -------------------------------------------------------------
  // Entrar pela primeira vez, com um convite
  //
  // Sem isto, uma pessoa que o administrador acabou de cadastrar
  // abre o app e nao tem como se identificar: o perfil existe,
  // mas nao existe caminho para ela criar a passkey dela.
  // -------------------------------------------------------------
  roteador.post('/api/auth/convite', async (req, res) => {
    conferirLimite(req);

    const corpo = corpoObjeto(await lerCorpoJson(req));
    const codigo = texto(corpo.codigo, 'o código do convite', { min: 8, max: 40 });

    const banco = await lerBanco();
    const perfil = perfilPorConvite(banco, codigo);

    // Mensagem unica para codigo errado, vencido e ja usado:
    // distinguir os tres ajudaria quem estivesse tentando adivinhar.
    if (!perfil) {
      throw new ErroHttp(
        400,
        'Convite inválido, expirado ou já utilizado. Peça um novo a quem administra o grupo.',
        'convite_invalido',
      );
    }

    const grupo = grupoPorId(banco, perfil.grupo_id);
    const opcoes = await gerarOpcoesDeRegistro(banco, perfil, grupo);

    guardarDesafio(res, {
      desafio: opcoes.challenge,
      tipo: 'registro',
      perfilId: perfil.id,
      viaConvite: true,
    });

    responderJson(res, 200, {
      perfil: { nome: perfil.nome },
      grupo: { nome: grupo.nome },
      opcoes,
    });
  });

  // -------------------------------------------------------------
  // Reconfirmar a identidade de quem ja esta logado
  //
  // Usado antes de operacao sem volta. Estar logado prova que
  // voce entrou algum dia; isto prova que e voce, agora.
  // -------------------------------------------------------------
  roteador.post('/api/auth/reautenticar/opcoes', async (req, res) => {
    const { perfil, banco } = await exigirSessao(req);
    const minhas = passkeysDoPerfil(banco, perfil.id);

    if (minhas.length === 0) {
      throw new ErroHttp(
        400,
        'Você não tem nenhum dispositivo cadastrado para confirmar.',
        'sem_passkey',
      );
    }

    const opcoes = await gerarOpcoesDeReautenticacao(minhas);
    guardarDesafio(res, {
      desafio: opcoes.challenge,
      tipo: 'reautenticacao',
      perfilId: perfil.id,
    });

    responderJson(res, 200, { opcoes });
  });

  // -------------------------------------------------------------
  // Conferir e salvar a passkey recem-criada
  // -------------------------------------------------------------
  roteador.post('/api/auth/registro/verificar', async (req, res) => {
    conferirLimite(req);

    const { desafio, perfilId, viaConvite } = lerDesafio(req, 'registro');
    const corpo = corpoObjeto(await lerCorpoJson(req));
    const resposta = corpoObjeto(corpo.resposta);
    const apelidoEscolhido = texto(corpo.apelido, 'o nome do dispositivo', {
      max: 40,
      obrigatorio: false,
    });

    const banco = await lerBanco();
    const perfil = perfilPorId(banco, perfilId);

    if (!perfil || !perfil.ativo) {
      throw new ErroHttp(400, 'Perfil não encontrado. Recomece o cadastro.', 'perfil_invalido');
    }

    /**
     * Quem pode cadastrar uma passkey neste perfil?
     *
     *   - qualquer um, enquanto o servidor nao tiver NENHUMA
     *     passkey (e a janela do primeiro acesso)
     *   - quem apresentou um convite valido, e so no perfil
     *     daquele convite
     *   - fora isso, o proprio dono, ja autenticado, adicionando
     *     mais um aparelho
     *
     * Sem essas regras, alguem que descobrisse o endereco do
     * servidor poderia cadastrar a propria digital num perfil.
     */
    if (temAlgumaPasskey(banco)) {
      if (viaConvite) {
        // O cookie do desafio ja prova que o codigo estava certo
        // quando o pedido comecou. Conferimos de novo aqui porque
        // entre uma coisa e outra o convite pode ter sido
        // revogado, ou a pessoa pode ter cadastrado por outro
        // caminho.
        const aindaVale =
          perfil.convite &&
          perfil.convite.expira_em > new Date().toISOString() &&
          passkeysDoPerfil(banco, perfil.id).length === 0;

        if (!aindaVale) {
          throw new ErroHttp(
            400,
            'Este convite não vale mais. Peça um novo a quem administra o grupo.',
            'convite_invalido',
          );
        }
      } else {
        const sessao = await exigirSessao(req);
        if (sessao.perfil.id !== perfil.id) {
          throw new ErroHttp(
            403,
            'Você só pode cadastrar dispositivos no seu próprio perfil.',
            'sem_permissao',
          );
        }
      }
    }

    let resultado;
    try {
      resultado = await conferirRegistro(resposta, desafio);
    } catch (erro) {
      throw new ErroHttp(
        400,
        `Não foi possível confirmar a passkey: ${erro.message}`,
        'registro_invalido',
      );
    }

    if (!resultado.verified || !resultado.registrationInfo) {
      throw new ErroHttp(400, 'A passkey não pôde ser confirmada.', 'registro_invalido');
    }

    const { credential, credentialDeviceType, credentialBackedUp } = resultado.registrationInfo;

    // O navegador informa por onde o autenticador conversa (chip
    // interno, USB, celular via QR). Serve para dar um nome
    // reconhecivel ao dispositivo na lista.
    const transportes = credential.transports ?? resposta.response?.transports ?? [];

    await atualizarBanco((b) => {
      if (passkeyPorId(b, credential.id)) {
        throw new ErroHttp(409, 'Este dispositivo já está cadastrado.', 'passkey_duplicada');
      }

      criarPasskey(b, {
        credencialId: credential.id,
        perfilId: perfil.id,
        // A chave publica vem como bytes; guardamos em base64
        // para caber num JSON.
        chavePublica: Buffer.from(credential.publicKey).toString('base64'),
        contador: credential.counter,
        transportes,
        tipoDispositivo: credentialDeviceType,
        comBackup: credentialBackedUp,
        apelido: apelidoEscolhido ?? apelidarDispositivo(transportes, credentialDeviceType),
      });

      // Convite e de uso unico: cumpriu o papel, sai do arquivo.
      const registro = perfilPorId(b, perfil.id);
      if (registro?.convite) registro.convite = null;
    });

    limparDesafio(res);
    abrirSessao(res, perfil);

    const atualizado = await lerBanco();
    const grupo = atualizado.grupos.find((g) => g.id === perfil.grupo_id);

    responderJson(res, 201, {
      perfil: resumoDePerfil(perfil),
      grupo: { id: grupo.id, nome: grupo.nome, moeda: grupo.moeda },
    });
  });

  // -------------------------------------------------------------
  // Entrar
  // -------------------------------------------------------------
  roteador.post('/api/auth/login/opcoes', async (req, res) => {
    conferirLimite(req);

    const banco = await lerBanco();
    if (!temAlgumaPasskey(banco)) {
      throw new ErroHttp(
        409,
        'Este servidor ainda não foi configurado.',
        'nao_configurado',
      );
    }

    const opcoes = await gerarOpcoesDeLogin();
    guardarDesafio(res, { desafio: opcoes.challenge, tipo: 'login' });

    responderJson(res, 200, { opcoes });
  });

  roteador.post('/api/auth/login/verificar', async (req, res) => {
    conferirLimite(req);

    const { desafio } = lerDesafio(req, 'login');
    const corpo = corpoObjeto(await lerCorpoJson(req));
    const resposta = corpoObjeto(corpo.resposta);

    const banco = await lerBanco();
    const passkey = passkeyPorId(banco, resposta.id);

    // Mensagem igual para "passkey desconhecida" e "assinatura
    // invalida": distinguir os dois ajudaria a mapear quais
    // credenciais existem no servidor.
    const recusar = () =>
      new ErroHttp(401, 'Não foi possível entrar com esta passkey.', 'login_invalido');

    if (!passkey) throw recusar();

    const perfil = perfilPorId(banco, passkey.perfil_id);
    if (!perfil || !perfil.ativo) throw recusar();

    let resultado;
    try {
      resultado = await conferirLogin(resposta, passkey, desafio);
    } catch {
      throw recusar();
    }

    if (!resultado.verified) throw recusar();

    const novoContador = resultado.authenticationInfo.newCounter;

    /**
     * Alguns autenticadores mantem um contador que so cresce. Se
     * ele nao avancou, ou existem duas copias da mesma credencial
     * por ai, ou a resposta esta sendo reenviada.
     *
     * Muitos aparelhos modernos (Windows Hello, Face ID) reportam
     * sempre zero — nesse caso nao ha o que comparar.
     */
    if (passkey.contador > 0 && novoContador <= passkey.contador) {
      throw new ErroHttp(
        401,
        'Esta passkey parece ter sido duplicada. Por segurança, o acesso foi bloqueado. ' +
          'Remova este dispositivo nas configurações e cadastre-o novamente.',
        'contador_suspeito',
      );
    }

    await atualizarBanco((b) => {
      const registro = passkeyPorId(b, passkey.id);
      if (registro) {
        registro.contador = novoContador;
        registro.ultimo_uso_em = new Date().toISOString();
      }
    });

    limparDesafio(res);
    abrirSessao(res, perfil);
    limitadorDeLogin.perdoar(ipDaRequisicao(req));

    const grupo = banco.grupos.find((g) => g.id === perfil.grupo_id);

    responderJson(res, 200, {
      perfil: resumoDePerfil(perfil),
      grupo: { id: grupo.id, nome: grupo.nome, moeda: grupo.moeda },
    });
  });

  // -------------------------------------------------------------
  // Sair
  // -------------------------------------------------------------
  roteador.post('/api/auth/sair', async (req, res) => {
    fecharSessao(res);
    responderVazio(res);
  });

  // -------------------------------------------------------------
  // Quem sou eu
  //
  // O frontend chama isto ao abrir para saber se ja existe sessao.
  // -------------------------------------------------------------
  roteador.get('/api/eu', async (req, res) => {
    const { perfil, grupo, banco } = await exigirSessao(req);

    responderJson(res, 200, {
      perfil: resumoDePerfil(perfil),
      grupo: {
        id: grupo.id,
        nome: grupo.nome,
        moeda: grupo.moeda,
      },
      perfis: perfisDoGrupo(banco, grupo.id).map(resumoDePerfil),
      passkeys: passkeysDoPerfil(banco, perfil.id).map(resumoDePasskey),
    });
  });
}

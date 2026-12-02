/**
 * ===============================================================
 * Entrar no app: criar grupo, convite e recuperacao
 *
 * Sem servidor, nao existe "login". Um aparelho entra num grupo
 * quando passa a ter duas coisas:
 *
 *   TOKEN   a chave de acesso ao repositorio no GitHub. Sem ela,
 *           nao le nem grava nada.
 *   CHAVE   a chave de criptografia. Sem ela, le so texto cifrado.
 *
 * As duas juntas sao a chave da casa. Separadas, nenhuma abre
 * nada -- um token vazado sozinho mostra so dados cifrados; uma
 * chave vazada sozinha nao alcanca o repositorio.
 *
 * Tres jeitos de um aparelho receber as duas:
 *
 *   1. CRIAR O GRUPO  quem administra cria o repositorio e o
 *                     token no GitHub; o app gera a chave.
 *   2. CONVITE        um link que leva tudo junto, mais o perfil
 *                     de quem vai usar o aparelho.
 *   3. RECUPERAR      repositorio + token + chave digitados, e a
 *                     pessoa escolhe quem e. Para quando todos os
 *                     aparelhos se perderam -- por isso a chave
 *                     precisa estar guardada fora deles.
 * ===============================================================
 */

import { ErroDaApi } from '../lib/erro.js';
import { base64urlParaBytes, bytesParaBase64url } from '../lib/base64url.js';
import { criarArmazem } from '../nuvem/armazem.js';
import { gerarChave, importarChave } from '../nuvem/cifra.js';
import { clienteDoGitHub, modoSimulado } from './conectar.js';
import { CORES_DE_AVATAR, geradorSimples, grupoDo, modeloInicial, normalizarModelo } from './modelo.js';
import { codigoMoeda, corHex, texto } from './regras/validacao.js';

// ---------------------------------------------------------------
// Repositorio e token
// ---------------------------------------------------------------

/**
 * Entende o repositorio do jeito que a pessoa colar:
 *
 *   luis/cashapp-dados
 *   https://github.com/luis/cashapp-dados
 *   github.com/luis/cashapp-dados.git
 *
 * @returns {{dono: string, repositorio: string}}
 */
export function interpretarRepositorio(entrada) {
  const limpo = String(entrada ?? '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/\/+$/, '');

  const partes = limpo.split('/');
  const valido = /^[A-Za-z0-9_.-]+$/;

  if (partes.length !== 2 || !valido.test(partes[0]) || !valido.test(partes[1])) {
    throw new ErroDaApi(
      'Não entendi o repositório. Cole o endereço dele (github.com/seu-usuario/nome) ou escreva seu-usuario/nome.',
      { codigo: 'repositorio_invalido', status: 400 },
    );
  }

  return { dono: partes[0], repositorio: partes[1] };
}

/** Confere o formato do token antes de gastar uma chamada ao GitHub. */
function conferirToken(token) {
  const limpo = String(token ?? '').trim();
  if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(limpo)) {
    throw new ErroDaApi(
      'A chave de acesso do GitHub não está no formato esperado. Ela começa com "github_pat_".',
      { codigo: 'token_invalido', status: 400 },
    );
  }
  return limpo;
}

/**
 * Monta as credenciais a partir do que foi digitado, conferindo
 * o formato. No desenvolvimento, o GitHub e simulado e o
 * repositorio e o token sao so de enfeite.
 */
export function montarCredenciais({ repositorio, token, chave }) {
  if (modoSimulado()) {
    return { modo: 'simulado', dono: 'local', repositorio: 'teste', token: null, chave };
  }
  return {
    modo: 'github',
    ...interpretarRepositorio(repositorio),
    token: conferirToken(token),
    chave,
  };
}

// ---------------------------------------------------------------
// 1. Criar o grupo
// ---------------------------------------------------------------

/**
 * Prepara um repositorio vazio para ser o grupo da familia.
 *
 * @param {{
 *   repositorio: string,
 *   token: string,
 *   nomeGrupo: string,
 *   moeda: string,
 *   nomePerfil: string,
 *   cor?: string,
 * }} dados
 * @returns {Promise<{configuracao: object, chave: string}>}
 *   "chave" precisa ser MOSTRADA a quem criou, para guardar.
 */
export async function criarGrupo(dados) {
  const nomeGrupo = texto(dados.nomeGrupo, 'o nome da família', { min: 2, max: 60 });
  const nomePerfil = texto(dados.nomePerfil, 'seu nome', { min: 2, max: 40 });
  const moeda = codigoMoeda(dados.moeda);
  const cor = corHex(dados.cor, 'a cor', CORES_DE_AVATAR[0]);

  const chave = gerarChave();
  const credenciais = montarCredenciais({ ...dados, chave });
  const github = clienteDoGitHub(credenciais);

  /**
   * Repositorio publico e recusado. Os dados sao cifrados, mas as
   * mensagens de commit dizem quem fez o que e quando ("Novo
   * registro em lancamento (Ana)") -- isso e da familia, nao do
   * mundo.
   */
  const { privado } = await github.lerInformacoes();
  if (!privado) {
    throw new ErroDaApi(
      'Este repositório é público. Para guardar finanças, ele precisa ser privado: no GitHub, abra Settings do repositório e mude a visibilidade para Private.',
      { codigo: 'repositorio_publico', status: 400 },
    );
  }

  const armazem = criarArmazem({ github, chave: await importarChave(chave) });

  // A chave acabou de nascer, entao nao abre um cofre que ja
  // existe: "chave errada" aqui quer dizer "ja tem grupo".
  const preparado = await armazem.carregar().then(
    (r) => r.preparado,
    (erro) => {
      if (erro.codigo === 'chave_errada') return true;
      throw erro;
    },
  );
  if (preparado) {
    throw new ErroDaApi(
      'Este repositório já tem um grupo do Cashapp. Para entrar nele, use um convite ou "Recuperar acesso".',
      { codigo: 'ja_preparado', status: 409 },
    );
  }

  const { modelo, admin } = modeloInicial({ nomeGrupo, moeda, nomePerfil, cor }, geradorSimples());
  await armazem.preparar(modelo);

  return { configuracao: { ...credenciais, perfilId: admin.id }, chave };
}

// ---------------------------------------------------------------
// 2 e 3. Abrir um grupo que ja existe
// ---------------------------------------------------------------

/**
 * Abre um grupo so para ver o que tem: o nome e quem participa.
 * E o que a tela mostra antes de a pessoa confirmar "sou eu".
 *
 * @param {object} credenciais  modo, dono, repositorio, token, chave
 * @returns {Promise<{grupo: {nome: string}, perfis: object[]}>}
 */
export async function espiarGrupo(credenciais) {
  if ((credenciais.modo === 'simulado') !== modoSimulado()) {
    throw new ErroDaApi(
      credenciais.modo === 'simulado'
        ? 'Este convite é do modo de teste do app e não serve aqui.'
        : 'Este convite é de um grupo de verdade; o app está em modo de teste.',
      { codigo: 'convite_de_outro_modo', status: 400 },
    );
  }

  let chave;
  try {
    chave = await importarChave(credenciais.chave);
  } catch {
    throw new ErroDaApi('A chave de criptografia não está no formato certo. Confira se copiou inteira.', {
      codigo: 'chave_invalida',
      status: 400,
    });
  }

  const armazem = criarArmazem({ github: clienteDoGitHub(credenciais), chave });
  const { preparado, modelo } = await armazem.carregar();

  if (!preparado) {
    throw new ErroDaApi('Este repositório ainda não tem um grupo do Cashapp.', {
      codigo: 'nao_preparado',
      status: 404,
    });
  }

  const dados = normalizarModelo(modelo);
  return {
    grupo: { nome: grupoDo(dados)?.nome ?? 'Grupo' },
    perfis: dados.perfis
      .filter((p) => p.ativo)
      .map((p) => ({ id: p.id, nome: p.nome, avatar_cor: p.avatar_cor, papel: p.papel })),
  };
}

// ---------------------------------------------------------------
// O link do convite
// ---------------------------------------------------------------

const PREFIXO = 'convite=';

/**
 * Monta o link de convite.
 *
 * Tudo vai DEPOIS do "#". Essa parte do endereco o navegador nunca
 * envia a servidor nenhum -- nem ao GitHub Pages, que hospeda o
 * app. Ela so existe no aparelho de quem abre o link.
 *
 * Mesmo assim: o link e a chave da casa. Quem o tiver entra no
 * grupo. Por isso a tela pede para manda-lo so a pessoa certa, por
 * mensagem particular.
 *
 * @param {object} configuracao  a deste aparelho
 * @param {string} perfilId  quem vai usar o aparelho convidado
 * @param {string} [base]  o endereco do app
 */
export function montarConvite(configuracao, perfilId, base = enderecoDoApp()) {
  const carga = {
    v: 1,
    m: configuracao.modo,
    d: configuracao.dono,
    r: configuracao.repositorio,
    t: configuracao.token ?? null,
    k: configuracao.chave,
    p: perfilId,
  };

  const codigo = bytesParaBase64url(new TextEncoder().encode(JSON.stringify(carga)));
  return `${base}#${PREFIXO}${codigo}`;
}

/** O endereco do app, sem o "#" e o que vem depois. */
function enderecoDoApp() {
  return `${window.location.origin}${import.meta.env.BASE_URL ?? '/'}`;
}

/**
 * Le um convite: o link inteiro, so o pedaco depois do "#", ou o
 * codigo sozinho.
 *
 * @returns {{credenciais: object, perfilId: string} | null}
 */
export function lerConvite(entrada) {
  const textoBruto = String(entrada ?? '').trim();
  if (!textoBruto) return null;

  const posicao = textoBruto.indexOf(PREFIXO);
  const codigo = posicao >= 0 ? textoBruto.slice(posicao + PREFIXO.length) : textoBruto;

  let carga;
  try {
    carga = JSON.parse(new TextDecoder().decode(base64urlParaBytes(codigo.split(/[&\s]/)[0])));
  } catch {
    return null;
  }

  if (carga?.v !== 1 || !carga.k || !carga.p || !carga.d || !carga.r) return null;

  return {
    credenciais: {
      modo: carga.m === 'simulado' ? 'simulado' : 'github',
      dono: carga.d,
      repositorio: carga.r,
      token: carga.t ?? null,
      chave: carga.k,
    },
    perfilId: carga.p,
  };
}

/** O convite que veio no endereco, se veio. */
export function conviteNoEndereco() {
  const hash = window.location.hash ?? '';
  return hash.includes(PREFIXO) ? lerConvite(hash) : null;
}

/**
 * Tira o convite do endereco.
 *
 * Sem isso, o link ficaria no historico do navegador e na barra de
 * endereco, ao alcance de quem pegar o aparelho -- e um F5 tentaria
 * aceitar o convite de novo.
 */
export function limparEndereco() {
  if (!window.location.hash) return;
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
}

// ---------------------------------------------------------------
// Trocar a chave de acesso do GitHub
// ---------------------------------------------------------------

/**
 * Testa um token novo com o grupo deste aparelho e, se abrir,
 * devolve a configuracao nova (sem gravar).
 *
 * Serve para quando o token venceu ou vazou. Os outros aparelhos
 * continuam com o antigo ate receberem um convite novo -- e o
 * antigo so para de funcionar quando for revogado no GitHub.
 *
 * @param {object} configuracao  a deste aparelho
 * @param {string} token
 */
export async function testarTokenNovo(configuracao, token) {
  const nova = { ...configuracao, token: conferirToken(token) };
  await espiarGrupo(nova);
  return nova;
}

/**
 * ===============================================================
 * Passkeys no navegador
 *
 * Conversa com a API de credenciais do navegador e traduz entre
 * o formato dele (bytes crus) e o do servidor (texto base64url).
 *
 * Escrito a mao de proposito, sem biblioteca: o trabalho aqui e
 * basicamente conversao de formato, e o caminho do login e o
 * lugar menos indicado do app para depender de codigo de terceiro
 * que ninguem leu.
 * ===============================================================
 */

import { base64urlParaBytes, bytesParaBase64url } from './base64url.js';

/** O navegador conhece passkeys? */
export function passkeySuportada() {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential === 'function' &&
    !!navigator.credentials?.create
  );
}

/**
 * O aparelho tem autenticador proprio (digital, rosto, Windows
 * Hello)? Se nao tiver, ainda da para usar o celular via QR code
 * ou uma chave USB — so muda o texto que mostramos na tela.
 */
export async function verificacaoLocalDisponivel() {
  if (!passkeySuportada()) return false;
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/**
 * Cria uma passkey a partir das opcoes que o servidor mandou.
 *
 * @param {object} opcoes  PublicKeyCredentialCreationOptionsJSON
 * @returns {Promise<object>} resposta pronta para mandar ao servidor
 */
export async function criarPasskey(opcoes) {
  const chavePublica = {
    ...opcoes,
    challenge: base64urlParaBytes(opcoes.challenge),
    user: {
      ...opcoes.user,
      id: base64urlParaBytes(opcoes.user.id),
    },
    excludeCredentials: (opcoes.excludeCredentials ?? []).map((credencial) => ({
      ...credencial,
      id: base64urlParaBytes(credencial.id),
    })),
  };

  let credencial;
  try {
    credencial = await navigator.credentials.create({ publicKey: chavePublica });
  } catch (erro) {
    throw new ErroDePasskey(traduzirErro(erro, 'cadastro'), erro);
  }

  if (!credencial) {
    throw new ErroDePasskey('O cadastro da passkey foi cancelado.');
  }

  const resposta = credencial.response;

  return {
    id: credencial.id,
    rawId: bytesParaBase64url(credencial.rawId),
    type: credencial.type,
    clientExtensionResults: credencial.getClientExtensionResults(),
    authenticatorAttachment: credencial.authenticatorAttachment ?? undefined,
    response: {
      clientDataJSON: bytesParaBase64url(resposta.clientDataJSON),
      attestationObject: bytesParaBase64url(resposta.attestationObject),
      // Diz por onde o autenticador conversou (chip interno, USB,
      // celular). O servidor usa para dar nome ao dispositivo.
      transports:
        typeof resposta.getTransports === 'function' ? resposta.getTransports() : undefined,
    },
  };
}

/**
 * Usa uma passkey ja cadastrada para entrar.
 *
 * @param {object} opcoes  PublicKeyCredentialRequestOptionsJSON
 * @returns {Promise<object>} resposta pronta para mandar ao servidor
 */
export async function usarPasskey(opcoes) {
  const chavePublica = {
    ...opcoes,
    challenge: base64urlParaBytes(opcoes.challenge),
    allowCredentials: (opcoes.allowCredentials ?? []).map((credencial) => ({
      ...credencial,
      id: base64urlParaBytes(credencial.id),
    })),
  };

  let credencial;
  try {
    credencial = await navigator.credentials.get({ publicKey: chavePublica });
  } catch (erro) {
    throw new ErroDePasskey(traduzirErro(erro, 'entrada'), erro);
  }

  if (!credencial) {
    throw new ErroDePasskey('A entrada foi cancelada.');
  }

  const resposta = credencial.response;

  return {
    id: credencial.id,
    rawId: bytesParaBase64url(credencial.rawId),
    type: credencial.type,
    clientExtensionResults: credencial.getClientExtensionResults(),
    authenticatorAttachment: credencial.authenticatorAttachment ?? undefined,
    response: {
      clientDataJSON: bytesParaBase64url(resposta.clientDataJSON),
      authenticatorData: bytesParaBase64url(resposta.authenticatorData),
      signature: bytesParaBase64url(resposta.signature),
      userHandle: resposta.userHandle ? bytesParaBase64url(resposta.userHandle) : undefined,
    },
  };
}

/** Erro de passkey ja com mensagem apresentavel na tela. */
export class ErroDePasskey extends Error {
  constructor(mensagem, original) {
    super(mensagem);
    this.name = 'ErroDePasskey';
    this.original = original;
  }
}

/**
 * Traduz o erro tecnico do navegador para algo que ajude.
 *
 * As mensagens originais sao inuteis para quem nao e programador
 * ("The operation either timed out or was not allowed"), e alem
 * disso vem em ingles.
 */
function traduzirErro(erro, contexto) {
  const nome = erro?.name;

  if (nome === 'NotAllowedError') {
    return contexto === 'cadastro'
      ? 'O cadastro foi cancelado ou demorou demais. Tente de novo e confirme com sua digital, rosto ou PIN.'
      : 'A entrada foi cancelada ou demorou demais. Tente de novo.';
  }

  if (nome === 'InvalidStateError') {
    return 'Este dispositivo já está cadastrado neste perfil. Use o botão de entrar.';
  }

  if (nome === 'NotSupportedError') {
    return 'Este dispositivo não oferece um método de segurança compatível com passkeys.';
  }

  if (nome === 'SecurityError') {
    return (
      'O endereço do site não confere com o configurado no servidor. ' +
      'Passkeys exigem que os dois sejam idênticos — confira RP_ID e ORIGEM_ESPERADA no arquivo .env.'
    );
  }

  if (nome === 'ConstraintError') {
    return 'Seu dispositivo não conseguiu atender aos requisitos de segurança pedidos.';
  }

  if (nome === 'AbortError') {
    return 'A operação foi interrompida.';
  }

  return `Não foi possível usar a passkey (${nome ?? 'erro desconhecido'}).`;
}

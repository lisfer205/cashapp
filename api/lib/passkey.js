/**
 * ===============================================================
 * Passkeys (WebAuthn)
 *
 * Como funciona, em duas frases: o aparelho gera um par de
 * chaves, guarda a privada num chip protegido pela sua digital e
 * manda so a publica para ca. Depois disso, entrar e assinar um
 * numero aleatorio com a chave que nunca sai do aparelho.
 *
 * O que isso significa na pratica:
 *   - nao existe senha para vazar deste servidor
 *   - a chave privada nao sai do aparelho nem se voce quiser
 *   - a credencial e amarrada ao dominio, entao um site falso
 *     nao consegue usa-la (phishing simplesmente nao funciona)
 *
 * Este arquivo concentra as quatro operacoes do protocolo e
 * esconde o resto do app da complexidade do WebAuthn.
 * ===============================================================
 */

import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';

import { passkeysDoPerfil } from './bd.js';
import { config } from './config.js';

/**
 * Monta o convite para o aparelho criar uma passkey nova.
 *
 * @param {object} banco
 * @param {object} perfil
 * @param {object} grupo
 */
export async function gerarOpcoesDeRegistro(banco, perfil, grupo) {
  const jaCadastradas = passkeysDoPerfil(banco, perfil.id);

  return generateRegistrationOptions({
    rpName: config.passkey.rpNome,
    rpID: config.passkey.rpId,

    // Identificador interno do perfil. Vai como bytes por
    // exigencia do protocolo.
    userID: new TextEncoder().encode(perfil.id),
    userName: perfil.nome,
    userDisplayName: `${perfil.nome} · ${grupo.nome}`,

    // Nao pedimos atestado do fabricante do autenticador: nao
    // temos o que fazer com essa informacao, e pedir sem
    // necessidade e coleta de dado a toa.
    attestationType: 'none',

    // Impede cadastrar duas vezes o mesmo aparelho. Sem isto, o
    // navegador criaria uma segunda credencial em silencio.
    excludeCredentials: jaCadastradas.map((k) => ({
      id: k.id,
      transports: k.transportes,
    })),

    authenticatorSelection: {
      // "discoverable credential": o aparelho lembra a qual conta
      // a chave pertence. E o que permite entrar so apertando
      // "Entrar", sem digitar quem voce e.
      residentKey: 'preferred',
      // Pede digital, rosto ou PIN — nao so a presenca fisica.
      userVerification: 'preferred',
    },
  });
}

/**
 * Confere a resposta do aparelho ao registro.
 *
 * @param {object} resposta  o JSON devolvido pelo navegador
 * @param {string} desafio   o desafio que tinhamos guardado
 */
export async function conferirRegistro(resposta, desafio) {
  return verifyRegistrationResponse({
    response: resposta,
    expectedChallenge: desafio,
    expectedOrigin: config.passkey.origemEsperada,
    expectedRPID: config.passkey.rpId,
    // Aceitamos autenticadores que nao fazem verificacao de
    // usuario, mas registramos se ela aconteceu. Windows Hello,
    // Face ID e Android sempre fazem; algumas chaves USB antigas
    // nao. Melhor registrar do que impedir o cadastro.
    requireUserVerification: false,
  });
}

/**
 * Monta o desafio de entrada.
 *
 * Repare que nao passamos "allowCredentials": assim o navegador
 * mostra as passkeys que ele conhece para este site e a pessoa
 * escolhe. E por isso que da para entrar sem digitar nada — e
 * tambem por isso que o servidor nao precisa revelar quais
 * perfis existem antes de alguem se autenticar.
 */
export async function gerarOpcoesDeLogin() {
  return generateAuthenticationOptions({
    rpID: config.passkey.rpId,
    userVerification: 'preferred',
  });
}

/**
 * Desafio para reconfirmar quem ja esta logado.
 *
 * Usado antes de operacao sem volta — hoje, a transferencia da
 * administracao. Estar logado prova que voce entrou algum dia;
 * isto prova que e voce, agora, com o dedo no leitor.
 *
 * Diferente do login, aqui passamos allowCredentials: so as
 * passkeys DESTA pessoa servem. Sem isso, outra pessoa do grupo
 * com acesso ao mesmo aparelho poderia confirmar no lugar dela.
 *
 * @param {object[]} passkeysDoPerfil
 */
export async function gerarOpcoesDeReautenticacao(passkeysDoPerfil) {
  return generateAuthenticationOptions({
    rpID: config.passkey.rpId,
    allowCredentials: passkeysDoPerfil.map((k) => ({
      id: k.id,
      transports: k.transportes,
    })),
    // Aqui a digital nao e opcional: e o ponto da confirmacao.
    userVerification: 'required',
  });
}

/**
 * Confere a assinatura de entrada contra a chave publica salva.
 *
 * @param {object} resposta  o JSON devolvido pelo navegador
 * @param {object} passkey   o registro salvo no db.json
 * @param {string} desafio
 */
export async function conferirLogin(resposta, passkey, desafio) {
  return verifyAuthenticationResponse({
    response: resposta,
    expectedChallenge: desafio,
    expectedOrigin: config.passkey.origemEsperada,
    expectedRPID: config.passkey.rpId,
    credential: {
      id: passkey.id,
      publicKey: Buffer.from(passkey.chave_publica, 'base64'),
      counter: passkey.contador,
      transports: passkey.transportes,
    },
    requireUserVerification: false,
  });
}

/**
 * Da um nome amigavel ao aparelho, a partir de como ele conversou
 * com o navegador. Aparece na lista de dispositivos conectados.
 */
export function apelidarDispositivo(transportes, tipoDispositivo) {
  const lista = transportes ?? [];

  if (lista.includes('internal') || lista.includes('hybrid')) {
    return tipoDispositivo === 'multiDevice' ? 'Celular ou tablet' : 'Este computador';
  }
  if (lista.includes('usb') || lista.includes('nfc') || lista.includes('ble')) {
    return 'Chave de segurança';
  }
  return 'Dispositivo';
}

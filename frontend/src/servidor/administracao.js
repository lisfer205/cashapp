/**
 * ===============================================================
 * Devolver a administracao -- fora do app
 *
 * A saida de emergencia. Transferir a administracao pelo app e sem
 * volta: quem transfere deixa de ser administrador na hora, e so o
 * novo administrador pode devolver. Se ele perder o celular, viajar
 * ou nao quiser devolver, nao ha botao no app que resolva.
 *
 * O script scripts/promover-admin.mjs resolve, usando estas
 * funcoes. Ele exige a chave de criptografia e um token do GitHub
 * -- ou seja, exige ser dono dos dados. Quem tem isso ja podia
 * mexer no repositorio de qualquer jeito; o script so torna o
 * caminho seguro e obvio.
 * ===============================================================
 */

import { grupoDo, normalizarModelo, perfilPorId } from './modelo.js';
import { permissoesEfetivas } from './regras/permissoes.js';

/**
 * Os perfis do grupo, para o script listar.
 *
 * @returns {{grupo: string, perfis: Array<{id, nome, admin, ativo, entrou}>}}
 */
export function listarPerfis(modeloBruto) {
  const modelo = normalizarModelo(modeloBruto);
  return {
    grupo: grupoDo(modelo)?.nome ?? '(sem nome)',
    perfis: modelo.perfis.map((p) => ({
      id: p.id,
      nome: p.nome,
      admin: p.papel === 'admin',
      ativo: Boolean(p.ativo),
      // Convite pendente = a pessoa nunca abriu o link.
      entrou: !p.convite,
    })),
  };
}

/**
 * Promove um perfil a administrador, alterando o modelo no lugar.
 *
 * Mesma regra da transferencia pelo app: um administrador por
 * grupo. O anterior vira membro e fica com as permissoes de um
 * membro.
 *
 * @returns {{promovido: string, anterior: string | null, nadaAFazer?: boolean}}
 * @throws {Error} perfil inexistente ou desativado
 */
export function promoverAdmin(modelo, alvoId) {
  const alvo = perfilPorId(modelo, alvoId);

  if (!alvo) {
    throw new Error(`Não encontrei nenhum perfil com o id ${alvoId}. Rode sem o id para ver a lista.`);
  }
  if (!alvo.ativo) {
    throw new Error(`${alvo.nome} está com o perfil desativado. Reative antes de promover.`);
  }
  if (alvo.papel === 'admin') {
    return { promovido: alvo.nome, anterior: null, nadaAFazer: true };
  }

  let anterior = null;
  for (const perfil of modelo.perfis) {
    if (perfil.papel === 'admin') {
      perfil.papel = 'membro';
      perfil.permissoes = permissoesEfetivas(perfil);
      anterior = perfil.nome;
    }
  }

  alvo.papel = 'admin';
  alvo.permissoes = null;

  return { promovido: alvo.nome, anterior };
}

import { describe, expect, it } from 'vitest';

import { criarArmazem } from '../nuvem/armazem.js';
import { gerarChave, importarChave } from '../nuvem/cifra.js';
import { criarGitHubFalso } from '../nuvem/github-falso.js';
import { listarPerfis, promoverAdmin } from './administracao.js';
import { criarPerfil, geradorSimples, modeloInicial } from './modelo.js';
import { pode } from './regras/permissoes.js';

/** Um grupo com Ana (admin) e Beto (membro), no GitHub simulado. */
async function grupoDeTeste() {
  const gerar = geradorSimples();
  const { modelo, admin } = modeloInicial(
    { nomeGrupo: 'Casa', moeda: 'BRL', nomePerfil: 'Ana', cor: '#2a78d6' },
    gerar,
  );
  const beto = criarPerfil(modelo, { nome: 'Beto', avatarCor: '#c2410c', papel: 'membro' }, gerar);
  beto.convite = { criado_em: '2026-12-01T10:00:00.000Z', criado_por_perfil_id: admin.id };

  const armazem = criarArmazem({ github: criarGitHubFalso(), chave: await importarChave(gerarChave()) });
  await armazem.preparar(modelo);
  return { armazem, ana: admin, beto };
}

describe('devolver a administração pelo script', () => {
  it('lista quem é quem, inclusive quem ainda não abriu o convite', async () => {
    const { armazem, ana, beto } = await grupoDeTeste();
    const { modelo } = await armazem.carregar();

    expect(listarPerfis(modelo)).toEqual({
      grupo: 'Casa',
      perfis: [
        expect.objectContaining({ id: ana.id, nome: 'Ana', admin: true, ativo: true, entrou: true }),
        expect.objectContaining({ id: beto.id, nome: 'Beto', admin: false, ativo: true, entrou: false }),
      ],
    });
  });

  it('o bastão passa: um administrador por grupo, e o anterior vira membro', async () => {
    const { armazem, ana, beto } = await grupoDeTeste();

    let resultado;
    await armazem.alterar((modelo) => {
      resultado = promoverAdmin(modelo, beto.id);
    }, 'Administração passada a Beto');

    expect(resultado).toEqual({ promovido: 'Beto', anterior: 'Ana' });

    // Gravado no "GitHub": quem abrir depois ja ve assim.
    const { modelo } = await armazem.carregar();
    const depoisAna = modelo.perfis.find((p) => p.id === ana.id);
    const depoisBeto = modelo.perfis.find((p) => p.id === beto.id);

    expect(depoisBeto.papel).toBe('admin');
    expect(depoisAna.papel).toBe('membro');
    // Ana continua lancando, mas nao administra.
    expect(pode(depoisAna, 'lancar_proprio')).toBe(true);
    expect(modelo.perfis.filter((p) => p.papel === 'admin')).toHaveLength(1);
  });

  it('quem já é administrador: nada a fazer, nada gravado', async () => {
    const { armazem, ana } = await grupoDeTeste();
    const { modelo } = await armazem.carregar();

    expect(promoverAdmin(modelo, ana.id)).toMatchObject({ nadaAFazer: true });
  });

  it('id que não existe e perfil desativado: erro que diz o que fazer', async () => {
    const { armazem, beto } = await grupoDeTeste();
    const { modelo } = await armazem.carregar();

    expect(() => promoverAdmin(modelo, 'nao-existe')).toThrow(/Rode sem o id para ver a lista/);

    modelo.perfis.find((p) => p.id === beto.id).ativo = false;
    expect(() => promoverAdmin(modelo, beto.id)).toThrow(/Reative antes de promover/);
  });
});

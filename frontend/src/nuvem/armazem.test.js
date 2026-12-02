import { describe, expect, it } from 'vitest';

import { criarArmazem } from './armazem.js';
import { gerarChave, importarChave } from './cifra.js';
import { copiaEmMemoria } from './copia.js';
import { criarGitHubFalso } from './github-falso.js';

/** Um lancamento minimo: o armazem so exige id. */
function lancamento(id, data, descricao = `Gasto ${id}`) {
  return { id, data, descricao, valor: 1000 };
}

const INICIAL = {
  perfis: [{ id: 'p1', nome: 'Ana' }],
  categorias: [{ id: 'c1', nome: 'Mercado' }],
  lancamentos: [lancamento('l1', '2026-08-20', 'Mercado do mês')],
};

/** Um repositorio ja preparado, e uma forma de abrir "aparelhos". */
async function cenario({ aoGravar } = {}) {
  const github = criarGitHubFalso({ aoGravar });
  const textoDaChave = gerarChave();
  const chave = await importarChave(textoDaChave);

  const aparelho = () => criarArmazem({ github, chave });

  await aparelho().preparar(INICIAL);
  return { github, chave, textoDaChave, aparelho };
}

describe('primeiro acesso', () => {
  it('repositório vazio aparece como "não preparado"', async () => {
    const github = criarGitHubFalso();
    const armazem = criarArmazem({ github, chave: await importarChave(gerarChave()) });

    expect(await armazem.carregar()).toEqual({ preparado: false, modelo: null });
  });

  it('preparar cria o LEIAME, o cofre e os dados; outro aparelho lê igual', async () => {
    const { github, aparelho } = await cenario();

    expect(github.caminhosAtuais()).toEqual([
      'LEIAME.md',
      'dados/categorias.json',
      'dados/cofre.json',
      'dados/lancamentos/2026.json',
      'dados/perfis.json',
    ]);

    const { preparado, modelo } = await aparelho().carregar();
    expect(preparado).toBe(true);
    expect(modelo).toEqual(INICIAL);
  });

  it('não deixa preparar duas vezes (apagaria tudo)', async () => {
    const { aparelho } = await cenario();
    await expect(aparelho().preparar({})).rejects.toMatchObject({ codigo: 'ja_preparado' });
  });

  it('gravar antes de preparar dá erro claro', async () => {
    const github = criarGitHubFalso();
    const armazem = criarArmazem({ github, chave: await importarChave(gerarChave()) });

    await expect(armazem.alterar(() => {}, 'x')).rejects.toMatchObject({ codigo: 'nao_preparado' });
  });
});

describe('o que fica no GitHub', () => {
  it('nenhum dado legível: nomes, descrições e valores estão cifrados', async () => {
    const { github } = await cenario();

    const tudo = github
      .caminhosAtuais()
      .filter((c) => c.startsWith('dados/'))
      .map((c) => github.arquivoAtual(c))
      .join('\n');

    expect(tudo).not.toContain('Ana');
    expect(tudo).not.toContain('Mercado');
    expect(tudo).not.toContain('1000');
  });

  it('outra chave não abre: erro de chave errada, não dado embaralhado', async () => {
    const { github } = await cenario();
    const intruso = criarArmazem({ github, chave: await importarChave(gerarChave()) });

    await expect(intruso.carregar()).rejects.toMatchObject({ codigo: 'chave_errada' });
  });

  it('registro adulterado no repositório é detectado', async () => {
    const { github, aparelho } = await cenario();
    const original = github.arquivoAtual('dados/perfis.json');
    const linhas = original.split('\n');
    // Troca um caractere no meio do texto cifrado do registro.
    linhas[1] = linhas[1].replace(/\.(.)/, (_, c) => `.${c === 'A' ? 'B' : 'A'}`);
    await github.gravarPorFora({ 'dados/perfis.json': linhas.join('\n') });

    await expect(aparelho().carregar()).rejects.toMatchObject({ codigo: 'dado_corrompido' });
  });

  it('dados sem o cofre: para em vez de adivinhar', async () => {
    const github = criarGitHubFalso();
    await github.iniciar('dados/perfis.json', '{"formato":1,"colecao":"perfis","registros":[]}');
    const armazem = criarArmazem({ github, chave: await importarChave(gerarChave()) });

    await expect(armazem.carregar()).rejects.toMatchObject({ codigo: 'cofre_ausente' });
  });
});

describe('gravações pequenas (o repositório não pode inchar)', () => {
  it('lançamentos ficam um arquivo por ano', async () => {
    const { github, aparelho } = await cenario();

    await aparelho().alterar((m) => {
      m.lancamentos.push(lancamento('l2', '2027-01-05'));
    }, 'novo');

    expect(github.caminhosAtuais()).toContain('dados/lancamentos/2027.json');
  });

  it('acrescentar um lançamento muda só o arquivo do ano dele, e só acrescenta uma linha', async () => {
    const { github, aparelho } = await cenario();
    const perfisAntes = github.arquivoAtual('dados/perfis.json');
    const anoAntes = github.arquivoAtual('dados/lancamentos/2026.json');

    await aparelho().alterar((m) => {
      m.lancamentos.push(lancamento('l2', '2026-08-21'));
    }, 'novo');

    expect(github.arquivoAtual('dados/perfis.json')).toBe(perfisAntes);

    const linhaDoL1 = anoAntes.split('\n')[1];
    const anoDepois = github.arquivoAtual('dados/lancamentos/2026.json').split('\n');
    // O registro que nao mudou continua com os MESMOS bytes.
    expect(anoDepois[1]).toBe(`${linhaDoL1},`);
    expect(anoDepois[2]).toMatch(/^\["l2",/);
  });

  it('editar um lançamento muda só a linha dele', async () => {
    const { github, aparelho } = await cenario();
    const armazem = aparelho();
    await armazem.alterar((m) => {
      m.lancamentos.push(lancamento('l2', '2026-08-21'));
    }, 'novo');
    const antes = github.arquivoAtual('dados/lancamentos/2026.json').split('\n');

    await armazem.alterar((m) => {
      m.lancamentos.find((l) => l.id === 'l1').descricao = 'Feira';
    }, 'editar');

    const depois = github.arquivoAtual('dados/lancamentos/2026.json').split('\n');
    expect(depois[1]).not.toBe(antes[1]);
    expect(depois[2]).toBe(antes[2]);
  });

  it('mudar a data de ano muda o lançamento de arquivo, num commit só', async () => {
    const { github, aparelho } = await cenario();
    const commitsAntes = github.totalDeCommits;

    await aparelho().alterar((m) => {
      m.lancamentos[0].data = '2025-12-31';
    }, 'mudar de ano');

    expect(github.totalDeCommits).toBe(commitsAntes + 1);
    expect(github.caminhosAtuais()).toContain('dados/lancamentos/2025.json');
    // O arquivo de 2026 ficou vazio e saiu.
    expect(github.caminhosAtuais()).not.toContain('dados/lancamentos/2026.json');
  });

  it('alteração que não muda nada não cria commit', async () => {
    const { github, aparelho } = await cenario();
    const commitsAntes = github.totalDeCommits;

    await aparelho().alterar((m) => {
      m.perfis[0].nome = 'Ana';
    }, 'nada');

    expect(github.totalDeCommits).toBe(commitsAntes);
  });

  it('não mexe em arquivos fora de dados/', async () => {
    const { github, aparelho } = await cenario();
    const leiame = github.arquivoAtual('LEIAME.md');

    await aparelho().alterar((m) => {
      m.perfis = [];
    }, 'esvaziar');

    expect(github.arquivoAtual('LEIAME.md')).toBe(leiame);
  });

  it('a mensagem do commit é a que foi pedida', async () => {
    const { github, aparelho } = await cenario();
    await aparelho().alterar((m) => {
      m.perfis.push({ id: 'p2', nome: 'Beto' });
    }, 'Novo perfil');

    expect(github.ultimaMensagem).toBe('Novo perfil');
  });
});

describe('duas pessoas salvando ao mesmo tempo', () => {
  it('quem grava desatualizado relê e reaplica: nada se perde', async () => {
    const { github, aparelho } = await cenario();
    const celularDaAna = aparelho();
    const celularDoBeto = aparelho();

    // Os dois abrem o app com a mesma versao.
    await celularDaAna.carregar();
    await celularDoBeto.carregar();

    await celularDaAna.alterar((m) => {
      m.lancamentos.push(lancamento('da-ana', '2026-08-22'));
    }, 'Ana');

    // O Beto nao sabe do lancamento da Ana; grava em cima da
    // versao velha. O GitHub recusa, ele rele e refaz.
    await celularDoBeto.alterar((m) => {
      m.lancamentos.push(lancamento('do-beto', '2026-08-22'));
    }, 'Beto');

    expect(github.chamadas.conflitos).toBe(1);

    const { modelo } = await aparelho().carregar();
    expect(modelo.lancamentos.map((l) => l.id)).toEqual(['l1', 'da-ana', 'do-beto']);
  });

  it('a função roda de novo sobre os dados novos, e não sobre os velhos', async () => {
    let jaGravouPorFora = false;
    let outroAparelho;

    const { aparelho } = await cenario({
      aoGravar: async () => {
        if (jaGravouPorFora || !outroAparelho) return;
        jaGravouPorFora = true;
        // Bem no meio da gravacao, outro aparelho muda o saldo.
        await outroAparelho.alterar((m) => {
          m.perfis[0].saldo = 50;
        }, 'outro');
      },
    });

    outroAparelho = aparelho();
    await outroAparelho.carregar();

    const meu = aparelho();
    await meu.carregar();

    const vistos = [];
    await meu.alterar((m) => {
      vistos.push(m.perfis[0].saldo ?? 0);
      m.perfis[0].saldo = (m.perfis[0].saldo ?? 0) + 10;
    }, 'somar');

    // Primeira vez viu 0; depois do conflito, viu os 50 do outro.
    expect(vistos).toEqual([0, 50]);
    const { modelo } = await aparelho().carregar();
    expect(modelo.perfis[0].saldo).toBe(60);
  });

  it('conflito que não acaba nunca vira erro claro', async () => {
    let outroAparelho;
    let numero = 0;

    const { aparelho } = await cenario({
      aoGravar: async (falso) => {
        if (!outroAparelho) return;
        numero += 1;
        await falso.gravarPorFora({ [`dados/x${numero}.json`]: '{"formato":1,"colecao":"x","registros":[\n\n]}\n' });
      },
    });
    outroAparelho = true;

    await expect(
      aparelho().alterar((m) => {
        m.perfis[0].nome = 'Outra';
      }, 'x'),
    ).rejects.toMatchObject({ codigo: 'conflito_persistente' });
  });
});

describe('segurança da operação', () => {
  it('se a função lança erro, nada é gravado', async () => {
    const { github, aparelho } = await cenario();
    const commitsAntes = github.totalDeCommits;

    await expect(
      aparelho().alterar((m) => {
        m.lancamentos = [];
        throw new Error('validação falhou');
      }, 'x'),
    ).rejects.toThrow('validação falhou');

    expect(github.totalDeCommits).toBe(commitsAntes);
  });

  it('o modelo devolvido é uma cópia: mexer nele não grava nem estraga nada', async () => {
    const { aparelho } = await cenario();
    const armazem = aparelho();
    const { modelo } = await armazem.carregar();
    modelo.perfis[0].nome = 'Hackeado';

    const { modelo: denovo } = await armazem.carregar();
    expect(denovo.perfis[0].nome).toBe('Ana');
  });

  it('id repetido é recusado antes de gravar', async () => {
    const { aparelho } = await cenario();
    await expect(
      aparelho().alterar((m) => {
        m.perfis.push({ id: 'p1', nome: 'Clone' });
      }, 'x'),
    ).rejects.toThrow(/Id repetido/);
  });

  it('registro sem id é recusado', async () => {
    const { aparelho } = await cenario();
    await expect(
      aparelho().alterar((m) => {
        m.perfis.push({ nome: 'Sem id' });
      }, 'x'),
    ).rejects.toThrow(/sem id/);
  });

  it('gravações no mesmo aparelho saem em fila, uma por vez', async () => {
    const { github, aparelho } = await cenario();
    const armazem = aparelho();

    await Promise.all(
      ['a', 'b', 'c'].map((id) =>
        armazem.alterar((m) => {
          m.lancamentos.push(lancamento(id, '2026-08-23'));
        }, id),
      ),
    );

    // Em fila, nenhuma atropela a outra: zero conflitos.
    expect(github.chamadas.conflitos).toBe(0);
    const { modelo } = await aparelho().carregar();
    expect(modelo.lancamentos.map((l) => l.id)).toEqual(['l1', 'a', 'b', 'c']);
  });
});

describe('leitura econômica', () => {
  it('sem mudanças, recarregar não baixa nenhum arquivo', async () => {
    const { github, aparelho } = await cenario();
    const armazem = aparelho();
    await armazem.carregar();
    const baixados = github.chamadas.lerArquivo;

    await armazem.carregar();
    expect(github.chamadas.lerArquivo).toBe(baixados);
  });

  it('quando outro aparelho grava, baixa só o arquivo que mudou', async () => {
    const { github, aparelho } = await cenario();
    const meu = aparelho();
    await meu.carregar();

    await aparelho().alterar((m) => {
      m.lancamentos.push(lancamento('l2', '2026-08-21'));
    }, 'outro');

    const baixados = github.chamadas.lerArquivo;
    const { modelo } = await meu.carregar();

    expect(github.chamadas.lerArquivo).toBe(baixados + 1);
    expect(modelo.lancamentos).toHaveLength(2);
  });
});

describe('a cópia no aparelho (abrir sem internet)', () => {
  /** Um GitHub sem internet: toda chamada falha. */
  const semInternet = new Proxy(
    {},
    {
      get: () => async () => {
        throw Object.assign(new Error('Sem conexão com o GitHub.'), { codigo: 'sem_conexao' });
      },
    },
  );

  it('depois de ler, a cópia guarda os arquivos cifrados — nada legível', async () => {
    const { github, chave } = await cenario();
    const copia = copiaEmMemoria();

    await criarArmazem({ github, chave, copia }).carregar();

    const guardado = JSON.stringify(copia.espiar());
    expect(guardado).toContain('dados/lancamentos/2026.json');
    expect(guardado).not.toContain('Mercado');
    expect(guardado).not.toContain('Ana');
  });

  it('sem internet, abre pela cópia com os mesmos dados', async () => {
    const { github, chave } = await cenario();
    const copia = copiaEmMemoria();
    const { modelo: online } = await criarArmazem({ github, chave, copia }).carregar();

    const offline = await criarArmazem({ github: semInternet, chave, copia }).abrirCopia();

    expect(offline.modelo).toEqual(online);
    expect(offline.quando).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('o que foi gravado vai para a cópia', async () => {
    const { github, chave } = await cenario();
    const copia = copiaEmMemoria();

    await criarArmazem({ github, chave, copia }).alterar((m) => {
      m.lancamentos.push(lancamento('l2', '2026-08-21', 'Farmácia'));
    }, 'teste');

    const { modelo } = await criarArmazem({ github: semInternet, chave, copia }).abrirCopia();
    expect(modelo.lancamentos.map((l) => l.descricao)).toEqual(['Mercado do mês', 'Farmácia']);
  });

  it('abrir pela cópia e depois conferir o GitHub sem novidade: uma consulta só', async () => {
    const { github, chave } = await cenario();
    const copia = copiaEmMemoria();
    await criarArmazem({ github, chave, copia }).carregar();

    const armazem = criarArmazem({ github, chave, copia });
    await armazem.abrirCopia();
    const antes = { ...github.chamadas };
    await armazem.carregar();

    expect(github.chamadas.lerPonta - antes.lerPonta).toBe(1);
    expect(github.chamadas.listarArquivos - antes.listarArquivos).toBe(0);
    expect(github.chamadas.lerArquivo - antes.lerArquivo).toBe(0);
  });

  it('cópia desatualizada: a gravação dá conflito, relê, e nada se perde', async () => {
    const { github, chave, aparelho } = await cenario();
    const copia = copiaEmMemoria();
    await criarArmazem({ github, chave, copia }).carregar();

    // Outra pessoa grava depois que a cópia foi feita.
    await aparelho().alterar((m) => {
      m.lancamentos.push(lancamento('l2', '2026-08-21', 'De outra pessoa'));
    }, 'outra');

    const armazem = criarArmazem({ github, chave, copia });
    await armazem.abrirCopia();
    await armazem.alterar((m) => {
      m.lancamentos.push(lancamento('l3', '2026-08-22', 'Minha'));
    }, 'minha');

    const { modelo } = await aparelho().carregar();
    expect(modelo.lancamentos.map((l) => l.descricao)).toEqual(['Mercado do mês', 'De outra pessoa', 'Minha']);
  });

  it('cópia que esta chave não abre é descartada', async () => {
    const { github, chave } = await cenario();
    const copia = copiaEmMemoria();
    await criarArmazem({ github, chave, copia }).carregar();

    const outraChave = await importarChave(gerarChave());
    expect(await criarArmazem({ github: semInternet, chave: outraChave, copia }).abrirCopia()).toBeNull();
    expect(copia.espiar()).toBeNull();
  });

  it('sem cópia, abrirCopia devolve null', async () => {
    const { chave } = await cenario();
    expect(await criarArmazem({ github: semInternet, chave, copia: copiaEmMemoria() }).abrirCopia()).toBeNull();
    expect(await criarArmazem({ github: semInternet, chave }).abrirCopia()).toBeNull();
  });
});

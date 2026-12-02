// @vitest-environment jsdom

/**
 * ===============================================================
 * O app inteiro, de ponta a ponta
 *
 * Monta o <App /> de verdade, como o navegador monta, em modo de
 * desenvolvimento: GitHub simulado guardado no localStorage.
 * Confere os caminhos completos que nenhum teste de peca isolada
 * cobre:
 *
 *   criar o grupo -> guardar a chave -> salvar -> aparecer na
 *   hora -> chegar ao "GitHub" -> fechar e abrir -> continuar la
 *
 *   convidar -> abrir o link em "outro aparelho" -> confirmar
 *
 *   perder o aparelho -> recuperar com a chave
 * ===============================================================
 */

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import App from './App.jsx';
import { AvisoDeAtualizacao, AvisosDeEnvio, SeloDeEnvio, quandoFoi } from './components/IndicadorDeEnvio.jsx';
import { usePwa } from './store/pwa.js';
import { montarConvite } from './servidor/acesso.js';
import { definirServidor, servidorAtual } from './lib/api.js';
import { fecharServidor, lerAparelho, zerarGitHubSimulado } from './servidor/conectar.js';
import { useDados } from './store/dados.js';
import { useSessao } from './store/sessao.js';

beforeEach(() => {
  if (!window.matchMedia) {
    window.matchMedia = (consulta) => ({
      matches: false,
      media: consulta,
      addEventListener() {},
      removeEventListener() {},
    });
  }
});

afterEach(() => {
  fecharApp();
});

/** O repositorio simulado, como ficou guardado no navegador. */
function repositorioGuardado() {
  return JSON.parse(localStorage.getItem('cashapp:github-falso') ?? 'null');
}

/** Um navegador novo em folha: sem grupo, sem GitHub simulado. */
function navegadorLimpo() {
  localStorage.clear();
  zerarGitHubSimulado();
  window.history.replaceState(null, '', '/');
}

/**
 * "Fecha a aba": desmonta o app e esquece tudo o que estava na
 * memoria -- como o navegador faz de verdade ao fechar.
 */
function fecharApp() {
  cleanup();
  fecharServidor(servidorAtual());
  definirServidor(null);
  useDados.getState().esquecer();
  useSessao.setState({ estado: 'carregando', convite: null, erro: null, ocupado: false });
}

async function abrirApp() {
  render(<App />);
  await waitFor(() => expect(useSessao.getState().estado).not.toBe('carregando'), { timeout: 5000 });
}

async function esperarDados() {
  await waitFor(
    () => {
      expect(useSessao.getState().estado).toBe('logado');
      expect(useDados.getState().carregado).toBe(true);
    },
    { timeout: 5000 },
  );
}

function digitar(rotulo, valor) {
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
}

/** Cria o grupo pelas telas, como uma pessoa faria. Devolve a chave. */
async function criarGrupoPelasTelas() {
  await abrirApp();
  expect(useSessao.getState().estado).toBe('boas-vindas');

  fireEvent.click(screen.getByText('Criar um grupo novo'));
  digitar('Nome da família', 'Casa de teste');
  digitar('Seu nome', 'Ana');
  fireEvent.click(screen.getByText('Criar o grupo'));

  // ---- A chave: nao deixa seguir sem confirmar que guardou ----
  await screen.findByText('Guarde esta chave');
  const chave = useSessao.getState().chaveNova;
  expect(screen.getByLabelText('Chave de criptografia').textContent).toBe(chave);

  const comecar = screen.getByText('Começar a usar');
  expect(comecar.disabled).toBe(true);
  fireEvent.click(screen.getByLabelText('Guardei a chave em dois lugares'));
  expect(comecar.disabled).toBe(false);

  fireEvent.click(comecar);
  await esperarDados();
  return chave;
}

describe('o app em modo de desenvolvimento', () => {
  it('cria o grupo, salva na hora, envia, e os dados sobrevivem a reabrir', async () => {
    navegadorLimpo();

    await criarGrupoPelasTelas();
    expect(useSessao.getState().grupo.nome).toBe('Casa de teste');
    expect(useSessao.getState().perfil.papel).toBe('admin');

    const repositorio = repositorioGuardado();
    expect(Object.keys(repositorio.arquivos)).toContain('dados/cofre.json');
    // Nada legivel no que foi guardado como "GitHub".
    expect(JSON.stringify(repositorio)).not.toContain('Casa de teste');

    // ---- Salvar: aparece na hora ----
    const { item: conta } = await useDados.getState().criar('formas_pagamento', {
      tipo: 'conta_corrente',
      nome: 'Conta da casa',
    });
    const categoria = useDados.getState().categorias.find((c) => c.tipo === 'despesa');

    await useDados.getState().criar('lancamentos', {
      tipo: 'despesa',
      valor: 1890,
      data: '2026-08-20',
      descricao: 'Pão e leite',
      perfil_id: useSessao.getState().perfil.id,
      categoria_id: categoria.id,
      forma_pagamento_id: conta.id,
    });

    expect(useDados.getState().lancamentos.map((l) => l.descricao)).toEqual(['Pão e leite']);

    // ---- Em segundo plano, chega ao "GitHub" ----
    await waitFor(() => expect(useDados.getState().envio.pendentes).toBe(0));
    expect(Object.keys(repositorioGuardado().arquivos)).toContain('dados/lancamentos/2026.json');

    // ---- Fechar e abrir de novo: direto nos dados, sem tela de entrada ----
    fecharApp();
    await abrirApp();
    await esperarDados();

    expect(useDados.getState().lancamentos.map((l) => l.descricao)).toEqual(['Pão e leite']);
    expect(useSessao.getState().grupo.nome).toBe('Casa de teste');
  });

  it('convite: o link abre a confirmação, e a pessoa entra como ela mesma', async () => {
    navegadorLimpo();
    await criarGrupoPelasTelas();

    // ---- Ana cria o perfil do Beto e gera o link ----
    const { item: beto } = await useDados.getState().criarPerfil({ nome: 'Beto' });
    expect(beto.convite_pendente).toBe(true);
    const link = montarConvite(lerAparelho(), beto.id, 'http://localhost/');
    await waitFor(() => expect(useDados.getState().envio.pendentes).toBe(0));

    // ---- "Outro aparelho": sem grupo, abrindo o link ----
    fecharApp();
    localStorage.removeItem('cashapp:aparelho');
    window.history.replaceState(null, '', `/#${link.split('#')[1]}`);

    await abrirApp();
    expect(useSessao.getState().estado).toBe('convite');
    expect(screen.getByText('Casa de teste')).toBeTruthy();
    // O convite sai da barra de endereco assim que e lido.
    expect(window.location.hash).toBe('');

    fireEvent.click(screen.getByText('Sou Beto, entrar'));
    await esperarDados();

    expect(useSessao.getState().perfil.nome).toBe('Beto');
    expect(useSessao.getState().perfil.papel).toBe('membro');
    // A marca de "convite pendente" some quando ele entra.
    await waitFor(() =>
      expect(useDados.getState().perfis.find((p) => p.id === beto.id).convite_pendente).toBe(false),
    );
  });

  it('recuperar: sem aparelho nenhum, a chave devolve o acesso', async () => {
    navegadorLimpo();
    const chave = await criarGrupoPelasTelas();

    // ---- O aparelho se perdeu: so sobrou a chave guardada ----
    act(() => useSessao.getState().desconectar());
    expect(useSessao.getState().estado).toBe('boas-vindas');

    fireEvent.click(await screen.findByText('Recuperar acesso com a chave'));

    // Chave errada: erro claro, e continua na mesma tela.
    digitar('Chave de criptografia', chave.replace(/^./, chave[0] === 'A' ? 'B' : 'A'));
    fireEvent.click(screen.getByText('Continuar'));
    const aviso = await screen.findByRole('alert');
    expect(aviso.textContent).toMatch(/chave de criptografia não abre/i);
    expect(useSessao.getState().estado).toBe('boas-vindas');

    digitar('Chave de criptografia', chave);
    fireEvent.click(screen.getByText('Continuar'));

    // Sem perfil no "convite": a pessoa escolhe quem e.
    await screen.findByText('Quem vai usar este aparelho?');
    fireEvent.click(screen.getByLabelText('Ana · administrador'));
    fireEvent.click(screen.getByText('Entrar'));
    await esperarDados();

    expect(useSessao.getState().perfil.nome).toBe('Ana');
  });
});

describe('o app instalado', () => {
  afterEach(() => usePwa.setState({ atualizacaoDisponivel: false, podeInstalar: false }));

  it('versão nova baixada: aviso com "Atualizar agora"; sem versão nova, nada', () => {
    const { rerender } = render(<AvisoDeAtualizacao />);
    expect(screen.queryByText('Atualizar agora')).toBeNull();

    act(() => usePwa.setState({ atualizacaoDisponivel: true }));
    rerender(<AvisoDeAtualizacao />);
    expect(screen.getByText('Atualizar agora')).toBeTruthy();
  });

  it('o botão de instalar só aparece quando o navegador oferece', async () => {
    navegadorLimpo();
    await criarGrupoPelasTelas();
    window.history.replaceState(null, '', '/mais');
    fecharApp();
    await abrirApp();
    await esperarDados();
    expect(screen.queryByText(/Instalar o app/)).toBeNull();

    act(() => usePwa.setState({ podeInstalar: true }));
    expect(await screen.findByText(/Instalar o app neste aparelho/)).toBeTruthy();
  });
});

describe('o indicador de envio', () => {
  const ENVIO = { pendentes: 0, enviando: false, erro: null, recusados: [], desatualizado: false, contato: null };

  function mostrar(envio) {
    useDados.setState({ envio: { ...ENVIO, ...envio } });
    render(
      <>
        <AvisosDeEnvio />
        <SeloDeEnvio />
      </>,
    );
  }

  it('tudo enviado: não mostra nada', () => {
    mostrar({});
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('sem internet e nada aguardando: diz de quando são os dados', () => {
    const contato = new Date();
    contato.setHours(9, 5, 0, 0);
    mostrar({ desatualizado: true, contato: contato.toISOString() });
    expect(screen.getByRole('status').textContent).toBe('⏸ Sem internet · dados de 09:05');
  });

  it('a hora dos dados: hoje, ontem, ou com a data', () => {
    const agora = new Date(2026, 11, 2, 15, 0);
    expect(quandoFoi(new Date(2026, 11, 2, 9, 5).toISOString(), agora)).toBe('09:05');
    expect(quandoFoi(new Date(2026, 11, 1, 22, 40).toISOString(), agora)).toBe('ontem, 22:40');
    expect(quandoFoi(new Date(2026, 10, 25, 8, 0).toISOString(), agora)).toBe('25/11, 08:00');
  });

  it('chave recusada sem nada aguardando: aviso fala do GitHub, não de envio', () => {
    mostrar({
      erro: { mensagem: 'O GitHub recusou a chave de acesso.', codigo: 'token_invalido', definitivo: true },
    });
    const aviso = screen.getByRole('alert').textContent;
    expect(aviso).toContain('Não foi possível falar com o GitHub');
    expect(aviso).toContain('da última vez que deu certo');
  });

  it('enviando: selo discreto', () => {
    mostrar({ pendentes: 1, enviando: true });
    expect(screen.getByRole('status').textContent).toContain('Enviando…');
  });

  it('sem internet: diz quantas alterações aguardam', () => {
    mostrar({ pendentes: 3, erro: { mensagem: 'Sem conexão', codigo: 'sem_conexao', definitivo: false } });
    expect(screen.getByRole('status').textContent).toContain('3 alterações aguardando');
    // Nao e caso de alarme: o app tenta sozinho.
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('envio parado: aviso no topo, com o motivo e "Tentar de novo"', () => {
    mostrar({
      pendentes: 1,
      erro: { mensagem: 'O GitHub recusou a chave de acesso.', codigo: 'token_invalido', definitivo: true },
    });
    expect(screen.getByRole('alert').textContent).toContain('O GitHub recusou a chave de acesso.');
    expect(screen.getByText('Tentar de novo')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('alteração recusada: aparece com o motivo até a pessoa dispensar', () => {
    mostrar({
      recusados: [
        { id: 'r1', descricao: 'Novo registro em lançamento', mensagem: 'A categoria não existe mais.' },
      ],
    });
    const aviso = screen.getByRole('alert').textContent;
    expect(aviso).toContain('Uma alteração não pôde ser salva');
    expect(aviso).toContain('A categoria não existe mais.');
    expect(screen.getByText('Entendi')).toBeTruthy();
  });
});

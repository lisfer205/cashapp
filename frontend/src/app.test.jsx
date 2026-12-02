// @vitest-environment jsdom

/**
 * ===============================================================
 * O app inteiro, de ponta a ponta
 *
 * Monta o <App /> de verdade, como o navegador monta, em modo de
 * desenvolvimento: GitHub simulado guardado no localStorage, grupo
 * de teste criado sozinho. Confere o caminho completo que nenhum
 * teste de peca isolada cobre:
 *
 *   abrir -> salvar -> aparecer na hora -> chegar ao "GitHub" ->
 *   fechar e abrir de novo -> continuar la
 * ===============================================================
 */

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import App from './App.jsx';
import { AvisosDeEnvio, SeloDeEnvio } from './components/IndicadorDeEnvio.jsx';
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
  cleanup();
  useDados.getState().esquecer();
});

/** O repositorio simulado, como ficou guardado no navegador. */
function repositorioGuardado() {
  return JSON.parse(localStorage.getItem('cashapp:github-falso') ?? 'null');
}

async function abrirApp() {
  render(<App />);
  await waitFor(() => expect(useDados.getState().carregado).toBe(true), { timeout: 5000 });
}

describe('o app em modo de desenvolvimento', () => {
  it('abre do zero, salva na hora, envia, e os dados sobrevivem a reabrir', async () => {
    localStorage.clear();

    // ---- Abrir pela primeira vez: cria o grupo de teste ----
    await abrirApp();
    expect(useSessao.getState().grupo.nome).toBe('Família de teste');
    expect(useSessao.getState().perfil.papel).toBe('admin');

    const repositorio = repositorioGuardado();
    expect(Object.keys(repositorio.arquivos)).toContain('dados/cofre.json');
    // Nada legivel no que foi guardado como "GitHub".
    expect(JSON.stringify(repositorio)).not.toContain('Família de teste');

    // ---- Salvar: aparece na hora ----
    const dados = useDados.getState();
    const { item: conta } = await dados.criar('formas_pagamento', {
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

    // ---- Fechar e abrir de novo ----
    cleanup();
    useDados.getState().esquecer();
    await abrirApp();

    expect(useDados.getState().lancamentos.map((l) => l.descricao)).toEqual(['Pão e leite']);
    expect(useSessao.getState().grupo.nome).toBe('Família de teste');
  });
});

describe('o indicador de envio', () => {
  const ENVIO = { pendentes: 0, enviando: false, erro: null, recusados: [] };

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

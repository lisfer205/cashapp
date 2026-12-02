import { describe, expect, it } from 'vitest';

import { ErroDeCifra, cifrar, decifrar, gerarChave, importarChave } from './cifra.js';

describe('criptografia por registro', () => {
  it('cifra e decifra de volta o mesmo texto, com acento', async () => {
    const chave = await importarChave(gerarChave());
    const pacote = await cifrar(chave, '{"descricao":"Pão de queijo"}', 'lancamentos:1');

    expect(await decifrar(chave, pacote, 'lancamentos:1')).toBe('{"descricao":"Pão de queijo"}');
  });

  it('o texto cifrado não deixa ver nada do original', async () => {
    const chave = await importarChave(gerarChave());
    const pacote = await cifrar(chave, 'Mercado do mês', 'lancamentos:1');

    expect(pacote).not.toContain('Mercado');
    expect(pacote).toMatch(/^[\w-]+\.[\w-]+$/);
  });

  it('cifrar duas vezes o mesmo texto dá resultados diferentes (IV novo)', async () => {
    const chave = await importarChave(gerarChave());
    const a = await cifrar(chave, 'igual', 'x:1');
    const b = await cifrar(chave, 'igual', 'x:1');

    expect(a).not.toBe(b);
  });

  it('chave errada não abre', async () => {
    const certa = await importarChave(gerarChave());
    const errada = await importarChave(gerarChave());
    const pacote = await cifrar(certa, 'segredo', 'x:1');

    await expect(decifrar(errada, pacote, 'x:1')).rejects.toBeInstanceOf(ErroDeCifra);
  });

  it('registro colado no lugar de outro não abre', async () => {
    // O contexto amarra o texto cifrado ao lugar de onde ele veio.
    const chave = await importarChave(gerarChave());
    const pacote = await cifrar(chave, '{"valor":100}', 'lancamentos:a');

    await expect(decifrar(chave, pacote, 'lancamentos:b')).rejects.toBeInstanceOf(ErroDeCifra);
  });

  it('um byte alterado é detectado', async () => {
    const chave = await importarChave(gerarChave());
    const pacote = await cifrar(chave, '{"valor":100}', 'x:1');
    const [iv, corpo] = pacote.split('.');
    const trocado = corpo[0] === 'A' ? `B${corpo.slice(1)}` : `A${corpo.slice(1)}`;

    await expect(decifrar(chave, `${iv}.${trocado}`, 'x:1')).rejects.toBeInstanceOf(ErroDeCifra);
  });

  it('lixo no lugar do pacote vira ErroDeCifra, não exceção genérica', async () => {
    const chave = await importarChave(gerarChave());
    await expect(decifrar(chave, 'nada disso', 'x:1')).rejects.toBeInstanceOf(ErroDeCifra);
  });

  it('recusa chave em formato inválido', async () => {
    await expect(importarChave('curta')).rejects.toBeInstanceOf(ErroDeCifra);
    await expect(importarChave('')).rejects.toBeInstanceOf(ErroDeCifra);
    await expect(importarChave(undefined)).rejects.toBeInstanceOf(ErroDeCifra);
  });

  it('a chave gerada tem 32 bytes e importa sem erro', async () => {
    const texto = gerarChave();
    expect(texto).toMatch(/^[\w-]{43}$/);
    await expect(importarChave(texto)).resolves.toBeTruthy();
  });

  it('aceita a chave com espaços em volta (colada de mensagem)', async () => {
    const texto = gerarChave();
    await expect(importarChave(`  ${texto}\n`)).resolves.toBeTruthy();
  });
});

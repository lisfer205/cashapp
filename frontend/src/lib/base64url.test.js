import { describe, expect, it } from 'vitest';

import { base64urlParaBytes, bytesParaBase64url } from './base64url.js';

describe('base64url', () => {
  it('converte ida e volta sem perder nenhum byte', () => {
    const original = new Uint8Array([0, 1, 2, 127, 128, 254, 255]);
    const texto = bytesParaBase64url(original);

    expect(Array.from(base64urlParaBytes(texto))).toEqual(Array.from(original));
  });

  it('nao usa os caracteres que atrapalham em URL', () => {
    // Esta sequencia produz "+" e "/" no base64 comum, que sao
    // justamente os que o base64url precisa substituir.
    const bytes = new Uint8Array([251, 255, 190, 255]);
    const texto = bytesParaBase64url(bytes);

    expect(texto).not.toContain('+');
    expect(texto).not.toContain('/');
    expect(texto).not.toContain('=');
  });

  it('aceita texto sem o preenchimento "=" no final', () => {
    // "A" sozinho vira 1 byte; em base64 comum seria "AA==".
    expect(Array.from(base64urlParaBytes('AA'))).toEqual([0]);
    expect(Array.from(base64urlParaBytes('AAA'))).toEqual([0, 0]);
  });

  it('lida com entrada vazia', () => {
    expect(bytesParaBase64url(new Uint8Array([]))).toBe('');
    expect(base64urlParaBytes('').length).toBe(0);
  });

  it('aguenta uma entrada grande sem estourar a pilha', () => {
    // Um ArrayBuffer de 200 mil bytes quebraria uma implementacao
    // ingenua feita com String.fromCharCode(...bytes).
    const grande = new Uint8Array(200_000).map((_, i) => i % 256);
    const texto = bytesParaBase64url(grande);

    expect(base64urlParaBytes(texto).length).toBe(grande.length);
  });

  it('aceita ArrayBuffer, que e o que o navegador devolve', () => {
    const buffer = new Uint8Array([10, 20, 30]).buffer;
    expect(bytesParaBase64url(buffer)).toBe(bytesParaBase64url(new Uint8Array([10, 20, 30])));
  });

  it('recusa entrada que nao e texto', () => {
    expect(() => base64urlParaBytes(null)).toThrow(TypeError);
    expect(() => base64urlParaBytes(123)).toThrow(TypeError);
  });
});

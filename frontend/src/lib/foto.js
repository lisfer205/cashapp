/**
 * ===============================================================
 * Foto de perfil
 *
 * Não há servidor de arquivos: a foto vai dentro do próprio perfil,
 * como texto (data URL), cifrada junto com o resto. Por isso ela é
 * reduzida aqui, no aparelho, antes de sair dele: um quadrado de
 * 192 px em JPEG fica perto de 10 kB, contra os vários MB da foto
 * original do celular. Ela viaja em toda abertura do app, para
 * todo o grupo, e precisa ser pequena.
 *
 * O recorte é o quadrado do meio: rosto costuma estar no centro, e
 * não vale uma tela de recorte para um avatar de 34 px.
 * ===============================================================
 */

export const LADO_DA_FOTO = 192;
export const PREFIXO_DA_FOTO = 'data:image/jpeg;base64,';
/** Folga generosa sobre os ~10 kB esperados; a regra fica no servidor. */
export const TAMANHO_MAXIMO_DA_FOTO = 60_000;

/** Lê o arquivo escolhido como imagem desenhável. */
function carregarImagem(arquivo) {
  return new Promise((resolver, rejeitar) => {
    const endereco = URL.createObjectURL(arquivo);
    const imagem = new Image();
    imagem.onload = () => {
      URL.revokeObjectURL(endereco);
      resolver(imagem);
    };
    imagem.onerror = () => {
      URL.revokeObjectURL(endereco);
      rejeitar(new Error('Não deu para abrir essa imagem. Tente outra foto (JPG ou PNG).'));
    };
    imagem.src = endereco;
  });
}

/**
 * Do arquivo escolhido para a data URL pequena que vai no perfil.
 *
 * @param {File} arquivo
 * @returns {Promise<string>}
 */
export async function reduzirFoto(arquivo) {
  if (!arquivo?.type?.startsWith('image/')) {
    throw new Error('Escolha um arquivo de imagem.');
  }

  const imagem = await carregarImagem(arquivo);
  const menorLado = Math.min(imagem.naturalWidth, imagem.naturalHeight);
  if (!menorLado) throw new Error('Essa imagem parece vazia. Tente outra.');

  // O quadrado do meio.
  const x = (imagem.naturalWidth - menorLado) / 2;
  const y = (imagem.naturalHeight - menorLado) / 2;

  const tela = document.createElement('canvas');
  tela.width = LADO_DA_FOTO;
  tela.height = LADO_DA_FOTO;
  const contexto = tela.getContext('2d');
  contexto.imageSmoothingQuality = 'high';
  contexto.drawImage(imagem, x, y, menorLado, menorLado, 0, 0, LADO_DA_FOTO, LADO_DA_FOTO);

  // Desce a qualidade até caber (quase sempre cabe de primeira).
  for (const qualidade of [0.85, 0.7, 0.55]) {
    const dados = tela.toDataURL('image/jpeg', qualidade);
    if (dados.length <= TAMANHO_MAXIMO_DA_FOTO) return dados;
  }
  throw new Error('Essa foto ficou grande demais mesmo reduzida. Tente outra.');
}

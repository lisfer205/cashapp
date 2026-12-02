"""
===============================================================
Gera os icones PNG do app a partir do desenho do icone.svg

O Android e o iPhone pedem icones em PNG, em tamanhos fixos, para
instalar o app. O desenho e o mesmo do frontend/public/icone.svg:
um quadrado verde com tres barras subindo.

Como rodar (precisa do Python com Pillow):

    python scripts/gerar-icones.py

Se mudar o icone.svg, mude as medidas aqui tambem.
===============================================================
"""

from pathlib import Path

from PIL import Image, ImageDraw

PASTA = Path(__file__).resolve().parent.parent / "frontend" / "public"

VERDE = (13, 122, 86, 255)  # #0d7a56

# As barras no quadro de 64x64 do SVG: (x, y, largura, altura, opacidade)
BARRAS = [
    (15, 36, 8, 14, 0.5),
    (28, 27, 8, 23, 0.75),
    (41, 16, 8, 34, 1.0),
]


def desenhar(tamanho, *, cantos_redondos, margem_segura=1.0):
    """
    Desenha o icone em `tamanho` pixels.

    cantos_redondos  False para o iPhone e para o "maskable" do
                     Android: o proprio sistema recorta o formato.
    margem_segura    o "maskable" pode ser recortado em circulo; o
                     desenho encolhe para caber no circulo central.
    """
    # Desenha 4x maior e reduz: bordas suaves, sem serrilhado.
    escala = 4
    grande = tamanho * escala
    unidade = grande / 64

    imagem = Image.new("RGBA", (grande, grande), (0, 0, 0, 0))
    lapis = ImageDraw.Draw(imagem)

    raio = 15 * unidade if cantos_redondos else 0
    lapis.rounded_rectangle((0, 0, grande - 1, grande - 1), radius=raio, fill=VERDE)

    # Barras centralizadas, encolhidas pela margem segura.
    centro = grande / 2
    for x, y, largura, altura, opacidade in BARRAS:
        def ajustar(v):
            return centro + (v * unidade - centro) * margem_segura

        x0, y0 = ajustar(x), ajustar(y)
        x1, y1 = ajustar(x + largura), ajustar(y + altura)
        camada = Image.new("RGBA", imagem.size, (0, 0, 0, 0))
        ImageDraw.Draw(camada).rounded_rectangle(
            (x0, y0, x1, y1),
            radius=2.5 * unidade * margem_segura,
            fill=(255, 255, 255, round(255 * opacidade)),
        )
        imagem = Image.alpha_composite(imagem, camada)

    return imagem.resize((tamanho, tamanho), Image.LANCZOS)


ICONES = {
    "icone-192.png": dict(tamanho=192, cantos_redondos=True),
    "icone-512.png": dict(tamanho=512, cantos_redondos=True),
    # O Android recorta em circulo, gota... O desenho precisa caber
    # nos 80% centrais.
    "icone-maskable-512.png": dict(tamanho=512, cantos_redondos=False, margem_segura=0.8),
    # O iPhone arredonda sozinho; canto transparente viraria preto.
    "apple-touch-icon.png": dict(tamanho=180, cantos_redondos=False),
}

for nome, opcoes in ICONES.items():
    desenhar(**opcoes).save(PASTA / nome, optimize=True)
    print(f"  {nome}")

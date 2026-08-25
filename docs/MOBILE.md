# Cashapp no celular

> Documento escrito nas Fases 5 e 6.

Vão existir dois caminhos para ter o Cashapp no celular, e eles não são excludentes:

## 1. PWA — instalar direto do navegador (Fase 5)

Abrir o app no Chrome do celular e escolher "Adicionar à tela inicial". Vira um ícone como
qualquer outro app, abre em tela cheia, sem barra de navegador, e funciona offline para
consulta.

Não precisa de Android Studio, não precisa compilar nada.

## 2. APK Android — app nativo sideloadable (Fase 6)

Um arquivo `.apk` de verdade, gerado com Capacitor, instalado direto no celular sem passar
por loja nenhuma.

O guia completo virá aqui, cobrindo:

- instalar o Android Studio e o JDK
- gerar a chave de assinatura (`keystore`) e onde guardá-la
- compilar o APK assinado
- transferir e instalar no celular, habilitando "fontes desconhecidas"

### 📌 Prepare-se com antecedência

O Android Studio tem cerca de **15 GB** de download. Quando chegarmos na Fase 6, isso vai ser
o passo mais demorado de todo o projeto. Vale começar o download num momento tranquilo.

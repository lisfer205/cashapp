# Guia da família

Como usar o Cashapp no dia a dia, sem precisar entender nada de técnico.

---

## Entrar pela primeira vez

1. Quem administra o grupo te manda um **link de convite**, por mensagem particular.
2. Toque no link. O Cashapp abre no navegador e mostra o nome do grupo e o seu nome.
3. Confira se é você mesmo e toque em **"Sou Fulano, entrar"**.

Pronto. Não tem senha, e não precisa entrar de novo a cada uso: o aparelho fica no grupo.

**Instale o app**, para abrir como qualquer outro, com ícone próprio e até sem internet:

- **Android (Chrome):** no app, toque em **Mais → 📲 Instalar o app neste aparelho**. Se o
  botão não aparecer, use o menu do Chrome **⋮ → Instalar app**.
- **iPhone (Safari):** botão **Compartilhar** (o quadrado com a seta) → **Adicionar à Tela de
  Início**.

> Já tinha criado um atalho com **"Adicionar à tela inicial"** antes de o app ser
> instalável? Esse atalho continua abrindo no navegador. Apague o atalho e instale como
> acima. Você não precisa entrar de novo.

> 📱 **No iPhone**, o ícone da tela inicial às vezes abre na tela de boas-vindas, como se
> você nunca tivesse entrado. É coisa do iPhone, que separa o ícone do Safari. Toque em
> **Tenho um convite**, cole o mesmo link e entre de novo, desta vez pelo ícone.

### O link do convite é a chave da casa

Quem tiver o link entra no grupo e vê tudo. Por isso:

- não encaminhe o seu link para ninguém;
- não poste em grupo de mensagens nem em rede social;
- se o link escapar, avise quem administra.

---

## No dia a dia

Ao salvar um lançamento, ele **aparece na hora**. Em segundo plano o app o envia para o
GitHub, onde os dados da família ficam guardados. No canto da tela pode aparecer:

| O que aparece | O que quer dizer | O que fazer |
|---|---|---|
| **Enviando…** | está indo agora | nada |
| **Aguardando envio…** | vai daqui a pouco | nada |
| **⏸ Sem conexão · N alterações aguardando** | sem internet | nada: sai sozinho quando a internet voltar |

**Pode fechar o app mesmo com alteração aguardando.** Ela fica guardada no aparelho e é
enviada na próxima vez que você abrir o app com internet.

Avisos que pedem a sua atenção aparecem no topo:

- **"Uma alteração não pôde ser salva."** Alguém mudou os mesmos dados enquanto a sua
  alteração esperava para ser enviada, por exemplo apagou a categoria que você usou. O aviso
  diz o motivo. Confira e faça de novo, se ainda fizer sentido.
- **"O envio parou"** ou **"Não foi possível falar com o GitHub".** O app não consegue mais
  falar com o GitHub (veja *Problemas* abaixo). O que você salvou **não se perde**: fica
  guardado no aparelho até o problema ser resolvido.

O que outra pessoa lançou aparece para você quando você volta para o app, ou em até um
minuto com ele aberto.

### Sem internet

O app abre mesmo assim, com os dados da última vez que conversou com o GitHub. No canto
aparece **⏸ Sem internet · dados de 14:32**. Pode lançar normalmente: os lançamentos ficam
aguardando e saem sozinhos quando a internet voltar.

A primeira vez num aparelho precisa de internet, porque é quando o app é baixado.

### Versão nova do app

Quando sai uma versão nova, aparece no topo **"Nova versão do Cashapp · Atualizar agora"**.
Toque quando estiver à vontade: o app recarrega em um segundo, e nada se perde (nem o que
estiver aguardando envio).

---

## Usar em mais de um aparelho

No aparelho onde você já usa o app: **Configurações → Este aparelho → Usar em outro
aparelho**. Ele gera um link que entra como você. Abra esse link no outro aparelho.

## Trocou de celular, perdeu ou foi roubado

Os dados não estão no celular, estão no GitHub. Nada se perde.

- **Celular novo:** peça um convite novo a quem administra, ou use *"Usar em outro aparelho"*
  num aparelho seu que ainda funcione.
- **Perdido ou roubado:** avise quem administra. Quem achar o celular e conseguir
  desbloqueá-lo vê o app aberto, como veria seu WhatsApp. Por isso a proteção é o
  **bloqueio de tela**: use senha, digital ou rosto. Para cortar o acesso daquele aparelho,
  quem administra troca a chave de acesso do GitHub (veja *Para quem administra*).

## Sair do grupo neste aparelho

**Mais → Desconectar este aparelho.** Os dados continuam no GitHub; só este aparelho deixa
de acessá-los. Para voltar, use um convite novo. Se houver alteração ainda não enviada, o app
avisa antes.

---

## Para quem administra

### A chave de criptografia

Ao criar o grupo, o app mostra uma **chave de criptografia**, uma vez só. Ela também fica em
**Configurações → Este aparelho → Chave de criptografia**.

**Sem essa chave, ninguém abre os dados se todos os aparelhos se perderem.** Ela não fica no
GitHub, e não existe "esqueci a chave". Guarde em **dois lugares** fora dos celulares: um
gerenciador de senhas e um papel guardado em casa, por exemplo.

As pessoas da família não precisam dela, porque os convites já a levam junto.

### Convidar

**Configurações → Pessoas e permissões → Adicionar pessoa.** O app gera o link do convite.
Toque em **Compartilhar** (ou **Copiar link**) e mande só para essa pessoa, por mensagem
particular. A lista mostra **convite pendente** até a pessoa entrar. O link não expira, e dá
para gerar outro quando quiser.

### Um link escapou, ou o GitHub avisou que a chave de acesso vai expirar

Troque a **chave de acesso do GitHub**. As chaves velhas deixam de funcionar, e com elas
todos os links antigos.

1. Crie uma chave de acesso nova no GitHub, do mesmo jeito da primeira:
   [github.com/settings/personal-access-tokens/new](https://github.com/settings/personal-access-tokens/new),
   só o repositório de dados, *Contents: Read and write*.
2. No app: **Configurações → Este aparelho → Trocar a chave de acesso do GitHub**. O app
   confere se a nova funciona antes de trocar.
3. Mande um convite novo para cada pessoa, inclusive para os seus outros aparelhos.
4. Depois que todos tiverem entrado, **apague a chave antiga** no GitHub, em
   [github.com/settings/personal-access-tokens](https://github.com/settings/personal-access-tokens).
   Só então os links antigos param de funcionar.

**Se a chave já expirou**, o app nem abre: aparece *"O GitHub recusou a chave de acesso"*.
Crie a chave nova (passo 1). No app, toque em **Tenho um convite novo ou uma chave de acesso
nova → Continuar → Recuperar acesso com a chave**, e preencha o repositório, a chave nova e a
chave de criptografia. Depois siga do passo 3.

### Backup

O GitHub guarda **o histórico inteiro**: cada alteração é um registro, e dá para voltar a
qualquer ponto. Além disso, em **Configurações → Backup → Exportar JSON** você baixa tudo
num arquivo.

> ⚠️ O arquivo exportado **não é cifrado**: tem todos os números da família em texto puro.
> Guarde com o mesmo cuidado de um extrato bancário.

### Transferir a administração

**Configurações → Pessoas e permissões → tornar administrador**, ao lado da pessoa. Não tem volta pelo app: você deixa de
administrar na hora, e só a outra pessoa pode devolver. Se ela não puder devolver, existe uma
saída técnica, que exige a chave de criptografia (veja o
[README](../README.md#-devolver-a-administração)).

---

## Problemas

**"Não foi possível abrir os dados" + "Sem conexão"**
Falta internet. Toque em **Tentar de novo** quando ela voltar.

**"O GitHub recusou a chave de acesso"**
A chave de acesso expirou ou foi apagada. Quem administra cria uma nova (veja acima) e manda
convites novos. Quem recebe um convite novo toca em **Tenho um convite novo… → Continuar** e
cola o link.

**"Não foi possível acessar o repositório de dados"**
A chave de acesso não tem permissão no repositório. Normalmente é a configuração dela no
GitHub: só o repositório de dados, *Contents: Read and write*.

**"A chave de criptografia não abre estes dados"**
O convite ou a chave é de outro grupo, ou foi copiado pela metade. Peça o link de novo.

**"Limite de acessos ao GitHub atingido"**
Raro. Espere alguns minutos; o que você salvou continua guardado e sai sozinho.

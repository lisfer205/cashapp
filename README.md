# Cashapp

Controle financeiro familiar. Sincroniza entre celular e computador, sem servidor para
manter, de graça.

O app roda inteiro no navegador. Os dados ficam num **repositório privado do GitHub** da
família, **cifrados no aparelho antes de sair dele** (AES-256-GCM). O GitHub guarda, mas não
consegue ler. Sem telemetria, sem analytics, sem CDN: o app só conversa com a API do GitHub.

> 👪 **Vai usar o app?** Leia o [guia da família](docs/GUIA.md).
>
> 📍 **Retomando o projeto?** Comece por [`docs/ONDE-PARAMOS.md`](docs/ONDE-PARAMOS.md):
> estado atual, decisões tomadas com o porquê de cada uma, e o que falta.

---

## Como funciona

```
 celular / computador                         GitHub
┌──────────────────────────┐          ┌────────────────────────────┐
│ app (GitHub Pages)       │          │ repositório PÚBLICO        │
│  telas ── "servidor" ──┐ │  código  │  este aqui: só o código    │
│  local (regras, rotas) │ │ ◄─────── │                            │
│                        │ │          ├────────────────────────────┤
│  cifra cada registro ──┘ │  dados   │ repositório PRIVADO        │
│  com a chave do grupo    │ ◄──────► │  dados/…  (tudo cifrado)   │
└──────────────────────────┘          └────────────────────────────┘
```

- **Dois repositórios.** O do código é público: o GitHub Pages gratuito exige isso, e não há
  segredo nele. O dos dados é privado e só tem texto cifrado.
- **Salvar na hora, enviar depois.** A tela mostra o resultado imediatamente. A alteração vai
  para uma fila no aparelho, e a fila segue para o GitHub em segundo plano. Sem internet, ela
  espera e tenta de novo sozinha.
- **Abre sem internet.** O app se instala no celular (PWA) e guarda uma cópia cifrada dos
  dados no aparelho. Abre na hora com ela e confere o GitHub em segundo plano.
- **Duas pessoas gravando ao mesmo tempo** não se atropelam. O GitHub recusa a segunda
  gravação, e o app refaz a operação sobre a versão nova.
- **O histórico do Git é o backup.** Toda alteração é um commit, e dá para voltar a qualquer
  ponto.

Os detalhes, com o porquê de cada escolha, estão em [`docs/ONDE-PARAMOS.md`](docs/ONDE-PARAMOS.md).

### Segurança, com franqueza

- Um aparelho entra no grupo com duas coisas: a **chave de acesso** do GitHub (o token) e a
  **chave de criptografia**. Uma sem a outra não abre nada. O **convite** é um link que leva
  as duas, e por isso deve ir só para a pessoa certa, por mensagem particular.
- **Perdeu a chave de criptografia, perdeu os dados.** Ela não fica no GitHub. O app a mostra
  uma vez, ao criar o grupo, e ela precisa ser guardada em dois lugares.
- As **permissões** (quem vê e mexe no quê) organizam o uso, mas não trancam nada: todo
  aparelho do grupo tem a chave dos dados inteiros. Elas evitam enganos, não impedem alguém
  técnico e decidido. É uma escolha consciente para um app de família.
- O aparelho guarda o token e a chave no navegador. A proteção é o bloqueio de tela do
  celular, e uma política de segurança de conteúdo que só deixa rodar o JavaScript do próprio
  app.
- Todo site do GitHub Pages de uma conta divide o mesmo endereço (`usuario.github.io`) e,
  com ele, o armazenamento do navegador. **Não publique outros sites no Pages da mesma
  conta**: eles poderiam ler o token e a chave.

---

## Desenvolvimento

Precisa apenas de **Node.js 22 ou superior**.

```bash
npm run instalar   # instala as dependências
npm run dev        # abre em http://localhost:5173
```

Em desenvolvimento o GitHub é **simulado** e mora no próprio navegador, então dá para criar
grupo, convidar e lançar sem tocar em repositório nenhum. Para usar o GitHub de verdade no
desenvolvimento: `VITE_GITHUB=real npm --prefix frontend run dev`.

| Comando | O que faz |
|---|---|
| `npm run dev` | app em desenvolvimento, com recarga automática |
| `npm test` | todos os testes (cálculos, regras, telas, armazém, motor) |
| `npm run build` | gera a versão publicável em `frontend/dist` |
| `npm run testar-github -- USUARIO REPO` | confere o app contra um repositório real **de teste** |
| `npm run promover-admin -- USUARIO/REPO` | saída de emergência da administração (abaixo) |

## Estrutura

```
financas/
├── frontend/
│   └── src/
│       ├── nuvem/        GitHub, criptografia e o armazém (dados ↔ arquivos cifrados)
│       ├── servidor/     o "servidor" que roda no navegador: rotas, regras, fila de envio,
│       │                 entrada no grupo (criar, convite, recuperar)
│       ├── lib/          lógica de negócio pura (dinheiro, datas, orçamento) + testes
│       ├── store/        estado global (Zustand)
│       ├── components/   peças de interface
│       └── pages/        uma tela por arquivo
├── scripts/              teste contra o GitHub real; devolver a administração
├── docs/                 guia da família, ONDE-PARAMOS, briefing, mobile
└── .github/workflows/    publicação automática no GitHub Pages
```

---

## Publicar o seu

Uma vez, por quem vai administrar. São dois repositórios.

**1. O do código (público).** Um repositório com este código, por exemplo `cashapp`. Em
*Settings → Pages → Build and deployment → Source*, escolha **GitHub Actions**. A cada envio
ao ramo `main`, o workflow [`publicar.yml`](.github/workflows/publicar.yml) roda os testes e,
se todos passarem, publica em `https://SEU-USUARIO.github.io/cashapp/`.

**2. O dos dados (privado).** Abra o app publicado e toque em **Criar um grupo novo**. A
própria tela ensina a criar o repositório privado e a chave de acesso, que é um token
*fine-grained* que só abre esse repositório, com *Contents: Read and write*. O app recusa
repositório público.

Depois, convide a família pelo app (Configurações → Pessoas e permissões).

---

## Quem pode o quê

Cada grupo tem **um** administrador. Ele pode tudo por definição: não tem permissões
marcadas, e não há como desmarcá-las. Todo o resto é ligado e desligado por pessoa, em
Configurações → Pessoas e permissões.

Três coisas **nunca** são concedidas a ninguém: conceder permissões, transferir a
administração e importar backup (que substitui tudo e não tem volta pelo app).

### 🆘 Devolver a administração

Transferir a administração pelo app é sem volta: quem transfere deixa de ser administrador
na hora, e só o novo pode devolver. Se essa pessoa perder o celular, viajar ou não devolver,
rode no computador, na pasta do projeto:

```bash
# Listar os perfis e ver os ids
node scripts/promover-admin.mjs seu-usuario/cashapp-dados

# Promover alguém
node scripts/promover-admin.mjs seu-usuario/cashapp-dados ID-DO-PERFIL
```

O script **pergunta** a chave de acesso do GitHub e a chave de criptografia. Ele não as
recebe no comando, para que não fiquem no histórico do terminal. Quem tem as duas já é dono
dos dados; o script só torna o caminho seguro e óbvio.

---

## Decisões que valem para todo o código

**Dinheiro é sempre inteiro, em centavos.** `R$ 1.234,56` é `123456`. Decimal em computador
não é exato (`0.1 + 0.2` dá `0.30000000000000004`), e num app de finanças isso vira centavo
sumindo. Arredondamento acontece só onde mandamos, em `dinheiro.js`.

**Data é sempre texto `"AAAA-MM-DD"`.** Sem hora, sem fuso, sem `Date` circulando.
`new Date('2026-08-25')` no horário de Brasília vira 24/08 às 21h, e um gasto do último dia do
mês cairia no resumo do mês errado. Como bônus, comparar as datas como texto dá a mesma ordem
do calendário.

**Configuração nunca é sobrescrita.** Toda mudança de regra cria uma versão nova com data de
vigência, e todo cálculo pergunta "o que valia *naquela* data?" via `configVigenteEm()`. Sem
isso, mudar os percentuais hoje reescreveria o resumo do mês passado.

**A lógica de negócio é feita de funções puras.** Tudo que calcula dinheiro vive em
`frontend/src/lib/`, sem React e sem rede, com teste ao lado.

**Nada é apagado.** Lançamentos e perfis são arquivados, nunca removidos: apagar um perfil
corromperia todo resumo antigo em que ele aparece. O botão diz **Excluir** porque, para quem
usa, é isso que acontece: o lançamento some das listas e de todos os totais.

**Toda despesa pertence a alguém.** Não existe bolso comum. Uma conta rachada continua sendo
um lançamento só, com uma divisão dizendo quanto pesa no limite de cada participante, e a
soma das partes bate no centavo com o valor.

### Onde isto se afasta do briefing original

O briefing ([`docs/BRIEFING.md`](docs/BRIEFING.md)) previa:

- um servidor próprio com Docker e login por passkey. Isso virou o GitHub, porque não havia
  máquina para manter ligada e exposta; ver `ONDE-PARAMOS`;
- uma despesa **compartilhada**, abatida de um orçamento do grupo. Isso virou a **divisão
  explícita entre pessoas**, porque um bolso que não é de ninguém não respondia ao caso mais
  comum: dois saem para jantar, e cada um precisa sentir a sua metade no próprio limite.

O briefing fica como está, registrando o que foi pedido.

## Andamento

| Fase | Estado |
|---|---|
| 0 a 4 — Esqueleto, cálculos, telas | ✅ |
| A a D — Dados cifrados no GitHub, servidor no navegador, convites, publicação | ✅ |
| 5 — PWA (instalável, abre sem internet) | ✅ |
| 6 — APK Android | ⬜ |
| 7 — Documentação final | ⬜ |

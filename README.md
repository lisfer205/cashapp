# Cashapp

Controle financeiro familiar **self-hosted**. Roda no seu próprio servidor, sincroniza entre
celular e computador, e login é por passkey — Face ID ou digital, sem senha.

Sem nuvem de terceiros, sem telemetria, sem analytics, sem CDN externa. Os dados são seus e
ficam na sua máquina, criptografados em repouso.

---

## Rodando em desenvolvimento

Precisa apenas de **Node.js 22 ou superior**.

```bash
npm run instalar   # instala as dependências do frontend e da API
npm run dev        # sobe os dois juntos
```

Abra **http://localhost:5173**.

Para parar: `Ctrl + C`.

| Comando | O que faz |
|---|---|
| `npm run instalar` | instala as dependências das duas partes |
| `npm run dev` | sobe API + frontend juntos, com recarga automática |
| `npm run dev:api` | sobe só a API |
| `npm run dev:web` | sobe só o frontend |
| `npm test` | roda todos os testes (cálculos, telas e API) |
| `npm run test:calculos` | só a lógica de negócio e as telas |
| `npm run test:api` | só a API, numa pasta de dados descartável |
| `npm run build` | gera a versão de produção do frontend |

## Rodando em produção (servidor)

```bash
cp .env.example .env      # e preencha a CHAVE_MESTRA
docker compose up -d --build
```

Abra **http://localhost:8080**. Detalhes em [`docs/SELF_HOSTING.md`](docs/SELF_HOSTING.md).

---

## Estrutura

```
financas/
├── api/                  API em Node puro, sem framework
│   ├── lib/              configuração, HTTP, roteador
│   ├── routes/           uma rota por assunto
│   └── Dockerfile
├── frontend/             React 19 + Vite
│   └── src/
│       ├── components/   peças de interface reutilizáveis
│       ├── pages/        uma tela por arquivo
│       ├── lib/          lógica de negócio pura + testes
│       ├── store/        estado global (Zustand)
│       └── i18n/         textos e formatação pt-BR
├── web/                  nginx: serve o app e faz proxy de /api
├── docs/                 self-hosting, backup, mobile e ONDE-PARAMOS
├── scripts/dev.js        sobe tudo junto no desenvolvimento
├── data/                 SEUS DADOS (fora do Git, criptografados)
└── docker-compose.yml
```

### Decisões de arquitetura

**A API não tem framework.** O roteamento e os utilitários de HTTP cabem em ~200 linhas
(`api/lib/`). Menos dependência é menos superfície de ataque e menos coisa para atualizar por
causa de CVE — o que importa quando o que está guardado é dinheiro.

**A API não expõe porta.** Todo acesso passa pelo nginx, na mesma origem. Isso é exigência
das passkeys, não preciosismo: o navegador recusa autenticação quando o site e a API estão em
endereços diferentes.

**A lógica de negócio é feita de funções puras.** Tudo que calcula dinheiro vive em
`frontend/src/lib/`, sem React e sem rede, com teste ao lado. Regra financeira errada é bug
caro, e função pura é o que dá para testar de verdade.

**Nada é apagado.** Lançamentos e perfis são arquivados, nunca removidos — apagar um perfil
corromperia todo resumo antigo em que ele aparece. O botão diz **Excluir** porque é isso que
acontece do ponto de vista de quem usa: o lançamento some das listas e de todos os totais. O
registro fica no arquivo porque apagar de verdade quebraria um parcelamento pela metade.

**Toda despesa pertence a alguém.** Não existe bolso comum. Uma conta rachada continua sendo
um lançamento só, com uma divisão dizendo quanto pesa no limite de cada participante — e a
soma das partes bate no centavo com o valor. Por isso as fatias dos perfis precisam somar
exatamente 100%: percentual sem dono seria limite que ninguém pode gastar.

**Um campo por pergunta.** "De quem é este lançamento" e "dividir esta despesa com" diziam
quase a mesma coisa por caminhos diferentes, e quem preenchia tinha que adivinhar qual usar.
Viraram um só: **Responsáveis**. O mesmo aconteceu no patrimônio, onde "Compartilhado"
aparecia no ranking ao lado das pessoas como se fosse uma, e nos empréstimos, onde três
campos em cascata guardavam uma ligação que nenhuma tela consumia.

---

> 📍 **Retomando o projeto?** Comece por
> [`docs/ONDE-PARAMOS.md`](docs/ONDE-PARAMOS.md) — estado atual,
> decisões tomadas com o porquê de cada uma, e o que falta.

## Andamento

| Fase | Estado |
|---|---|
| 0 — Preparação do ambiente | ✅ concluída |
| 1 — Esqueleto | ✅ concluída |
| 2 — Backend e login por passkey | ✅ concluída |
| 3 — Cálculos e testes | ✅ concluída |
| 4 — Telas do aplicativo | ✅ concluída — 402 + 74 testes |
| 5 — PWA | ⬜ |
| 6 — APK Android | ⬜ |
| 7 — Documentação final | ⬜ |

### Onde isto se afasta do briefing original

O briefing (`docs/BRIEFING.md`) previa uma despesa marcada como **compartilhada**, abatida de
um orçamento do grupo separado dos limites pessoais. Na prática isso criava um bolso que não
era de ninguém, e não respondia ao caso mais comum: dois saem para jantar, a conta dá R$ 200,
e cada um precisa sentir R$ 100 no próprio limite.

O bolso comum foi substituído pela **divisão explícita entre pessoas**. O briefing fica como
está, registrando o que foi pedido; esta seção registra o que mudou e por quê.

---

## Quem pode o quê

Cada grupo tem **um** administrador. Ele pode tudo por definição — não tem
permissões marcadas, e não há como desmarcá-las. Todo o resto é ligado e
desligado por pessoa, em Configurações → Pessoas → permissões.

Três coisas **nunca** são concedidas a ninguém: conceder permissões, transferir a
administração e importar backup (que apaga tudo e não tem volta).

O que a pessoa não pode ver não aparece no menu — mas o que realmente protege é o
servidor, que nem manda esses dados na resposta. Esconder no menu é experiência;
o filtro no backend é a tranca.

### Entrando pela primeira vez

Quem administra cria o perfil e recebe um **código de convite** (`XXXX-XXXX-XXXX`).
A pessoa abre o app, toca em *"Primeira vez? Tenho um convite"*, digita o código e
cadastra a própria passkey. O código vale 72 horas, serve uma vez só, e o servidor
guarda apenas um hash dele — se perder, gera-se outro.

### 🆘 Recuperar a administração pelo servidor

Transferir a administração pelo app é sem volta: quem transfere deixa de ser
administrador na hora, e só o novo pode devolver. Se a outra pessoa perder o
celular, viajar ou simplesmente não devolver, use isto **na máquina onde o Cashapp
está instalado**:

```bash
# Listar os perfis e ver os ids
node --env-file=.env api/scripts/promover-admin.mjs

# Promover alguém
node --env-file=.env api/scripts/promover-admin.mjs <id-do-perfil>
```

Isso exige acesso ao servidor e à `CHAVE_MESTRA` — ou seja, exige ser dono da
máquina onde os dados moram. Quem tem isso já podia editar os arquivos de qualquer
jeito; o script só torna o caminho seguro e óbvio.

---

### Convenções que valem para todo o código de cálculo

Estas três regras estão em `frontend/src/lib/` e existem para evitar classes
inteiras de bug. Vale conhecê-las antes de mexer em qualquer conta.

**Dinheiro é sempre inteiro, em centavos.** `R$ 1.234,56` é `123456`. Decimal em
computador não é exato (`0.1 + 0.2` dá `0.30000000000000004`), e num app de
finanças isso vira centavo somindo. Arredondamento acontece só onde mandamos, em
`dinheiro.js`.

**Data é sempre texto `"AAAA-MM-DD"`.** Sem hora, sem fuso, sem `Date` circulando.
`new Date('2026-08-25')` no horário de Brasília vira 24/08 às 21h — e um gasto do
último dia do mês cairia no resumo do mês errado. Como bônus, comparar as datas
como texto dá a mesma ordem do calendário.

**Configuração nunca é sobrescrita.** Toda mudança de regra cria uma versão nova
com data de vigência, e todo cálculo pergunta "o que valia *naquela* data?" via
`configVigenteEm()`. Sem isso, mudar os percentuais hoje reescreveria o resumo do
mês passado.

### ⚠️ Pendência conhecida

O `docker compose up` **ainda não foi executado nem uma vez**. Os arquivos
(`docker-compose.yml`, `api/Dockerfile`, `web/Dockerfile`, `web/nginx.conf`) estão escritos e
completos, mas foram validados apenas por leitura — a máquina de desenvolvimento não tem
Docker instalado, por decisão consciente (é um notebook corporativo, e Docker Desktop tem
restrição de licença em empresa).

**Isso precisa ser testado no servidor de casa antes de considerar o projeto pronto.** Até
lá, todo o desenvolvimento acontece via `npm run dev`, que não usa Docker.

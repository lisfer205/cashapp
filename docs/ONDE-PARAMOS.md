# Onde paramos

Documento de continuidade. Serve para retomar o projeto em outra
máquina — ou depois de meses parado — sem depender de lembrar
nada de cabeça.

**Última atualização:** 28 de agosto de 2026.

---

## Em uma frase

O Cashapp está completo até a Fase 4 (todas as telas funcionando,
com testes). Falta colocá-lo para rodar num servidor de verdade,
e depois PWA, APK e documentação final.

| Fase | Estado |
|---|---|
| 0 — Preparação do ambiente | ✅ |
| 1 — Esqueleto | ✅ |
| 2 — Backend e login por passkey | ✅ |
| 3 — Cálculos e testes | ✅ |
| 4 — Telas do aplicativo | ✅ |
| **Instalação no servidor de casa** | 🔄 **em andamento** |
| 5 — PWA (instalável, offline) | ⬜ |
| 6 — APK Android (Capacitor) | ⬜ |
| 7 — Documentação final | ⬜ |

**402 testes de cálculo e tela + 74 de API**, todos passando.
Build limpo.

---

## O que está rodando agora

Nada. O desenvolvimento acontecia num notebook corporativo, e o
projeto está sendo movido para o PC de casa (Windows 11).

Para rodar em desenvolvimento, em qualquer máquina com Node 22+:

```bash
npm run instalar
npm run dev          # abre em http://localhost:5173
npm test             # os 476 testes
```

---

## As decisões que moldaram o app

Estas não estão no código de forma óbvia, e são o que mais custa
redescobrir. Cada uma tem o motivo junto, porque decisão sem
motivo vira dogma.

### Dinheiro, datas e configuração

**Dinheiro é inteiro, em centavos.** `R$ 1.234,56` é `123456`.
Decimal em computador não é exato, e num app de finanças isso
vira centavo sumindo.

**Data é texto `"AAAA-MM-DD"`.** Sem hora, sem fuso, sem objeto
`Date` circulando. `new Date('2026-08-25')` em Brasília vira dia
24 às 21h, e um gasto do último dia do mês cairia no mês errado.

**Configuração nunca é sobrescrita.** Toda mudança cria uma versão
com data de vigência, e todo cálculo pergunta "o que valia
*naquela* data?". Sem isso, mudar os percentuais hoje reescreveria
o resumo do mês passado.

### Modelo de gastos

**Não existe bolso comum.** Toda despesa pertence a pessoas. Havia
um conceito de "despesa compartilhada" que saía de um bolso sem
dono; foi abolido porque não respondia ao caso mais comum — duas
pessoas jantam fora e cada uma precisa sentir sua parte no limite.

**Uma conta rachada é UM lançamento**, com uma `divisao`
`[{perfil_id, valor}]`. Não vira dois lançamentos porque a conta
aconteceu uma vez, a fatura do cartão precisa do valor inteiro, e
dois registros gêmeos sempre acabam com metade editada.

**A soma das partes bate no centavo com o valor.** O servidor
recusa o que não fecha, em vez de arredondar calado.

**Por consequência: as fatias dos perfis somam exatamente 100%.**
Percentual sem dono seria limite que ninguém pode gastar.

### Permissões

Um administrador por grupo, que pode tudo por definição. Catorze
permissões concedidas uma a uma. Três **nunca** são concedidas:
conceder permissões, transferir a administração e importar backup.

**Esconder no menu é experiência; o filtro no servidor é a
tranca.** O que a pessoa não pode ver não sai de `/api/dados`.

**Exceção deliberada:** a despesa dividida com você chega até você
mesmo sem a permissão de ver lançamentos alheios. Ela pesa no seu
limite — escondê-la deixaria a barra consumida por um gasto que
você não acha em lugar nenhum.

`lancar_por_outros` controla o campo **Responsáveis** inteiro: sem
ela, a pessoa lança só para si mesma e não divide com ninguém.
Vem desligada por padrão.

### Interface

**Um campo por pergunta.** "De quem é" e "dividir com" viraram
**Responsáveis**. O mesmo no patrimônio (onde "Compartilhado"
aparecia no ranking como se fosse uma pessoa) e nos empréstimos
(três campos em cascata guardando uma ligação que nenhuma tela
usava).

**Nada de "Mais opções"** no lançamento: tudo à mostra.

**Obrigatórios:** valor, descrição, data, categoria, forma de
pagamento/recebimento e ao menos um responsável. Observação é
opcional. O servidor recusa de qualquer jeito; a checagem na tela
existe só para o botão ficar cinza em vez de a pessoa preencher
tudo e levar um erro genérico de volta.

**"Excluir" na tela, arquivar no arquivo.** Some das listas e dos
totais, que é o que a pessoa quer dizer com excluir. O registro
fica porque apagar de verdade quebraria um parcelamento pela
metade.

### Migração

Nada de script de migração com janela de manutenção. Os ajustes
rodam **na leitura** (`normalizarBanco` e `normalizarEstado` em
`api/lib/bd.js`), são idempotentes, e assim um backup antigo
restaurado também se conserta sozinho.

---

## Instalação no servidor de casa — o plano

**Máquina:** PC de casa, Windows 11.
**Acesso:** de qualquer lugar, pelo celular, com Face ID.
**Caminho escolhido:** Tailscale.

### Por que Tailscale

Passkey **não funciona por endereço de IP**. A regra do WebAuthn é
`localhost` ou um domínio com HTTPS válido — não tem meio-termo.
Acessar `http://192.168.0.10:8080` carrega o app, mas o Face ID
não aparece.

O Tailscale dá um domínio (`maquina.tailnet.ts.net`) com
certificado HTTPS automático, sem abrir nenhuma porta no roteador
e sem endereço público. As alternativas eram Cloudflare Tunnel
(que descriptografa o tráfego no meio) e domínio próprio com porta
aberta (mais trabalho e mais exposição).

### Blocos

| # | O quê | Estado |
|---|---|---|
| 1 | Instalar Docker Desktop, Node, Git e Tailscale | 🔄 |
| 2 | Levar o projeto para `C:\dev\financas` | 🔄 |
| 3 | Tailscale: pegar o endereço e ligar o HTTPS | ⬜ |
| 4 | Preencher o `.env` | ⬜ |
| 5 | `docker compose up` | ⬜ |
| 6 | Cadastrar a passkey no endereço definitivo | ⬜ |
| 7 | Instalar no celular (PWA) | ⬜ |

### Decisões já tomadas sobre a instalação

**Começa com dados zerados.** Não vale carregar o `data` do
notebook: a passkey de lá está amarrada a `localhost` e não
funcionaria no endereço novo de qualquer forma. O que havia era
teste.

**Chave mestra nova**, gerada no PC de casa. Em PowerShell, sem
precisar do Node:

```powershell
$bytes = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[Convert]::ToBase64String($bytes)
```

Guardar em dois lugares. **Perdeu a chave, perdeu os dados** — não
existe recuperação.

**Tailscale antes do `.env`**, porque o endereço que ele dá é
justamente o que vai em `RP_ID` e `ORIGEM_ESPERADA`.

**O Windows não pode dormir.** Se suspender, o servidor fica
inacessível mesmo com o PC "ligado". Configurar em
*Sistema → Energia*: tela desliga, PC nunca suspende.

---

## ⚠️ Pendências conhecidas

**`docker compose up` nunca foi executado.** Os arquivos
(`docker-compose.yml`, `api/Dockerfile`, `web/Dockerfile`,
`web/nginx.conf`) estão escritos e completos, mas validados apenas
por leitura — a máquina de desenvolvimento não tinha Docker. É
provável que a primeira execução dê erro. Este é o bloco 5.

**O nginx serve só HTTP na porta 80.** O HTTPS vem do
`tailscale serve`, por fora do container. Se um dia sair do
Tailscale, o `web/nginx.conf` precisa ganhar TLS.

**Não existe modo offline.** É a Fase 5. Vale mesmo com o servidor
sempre ligado — celular perde sinal em elevador e estacionamento.
Atenção: duas pessoas editando o mesmo dado offline geram
conflito, e resolver conflito em dinheiro é onde nascem bugs
caros. Não é item pequeno.

---

## Como retomar

Abra o Claude Code dentro de `C:\dev\financas` e diga que quer
continuar de onde parou, apontando este arquivo. O essencial está
aqui; o resto está no `README.md`, nos comentários do código e nas
mensagens de commit — que explicam o *porquê*, não o *o quê*.

Convenções de trabalho combinadas:

- Trabalhar por fases, parando ao fim de cada uma para confirmação
- Guiar passo a passo em tudo que for manual, com comando literal,
  o que é sucesso, e o que fazer se falhar
- Assumir zero conhecimento de terminal, Docker e Android
- Avisar com antecedência do que só a pessoa pode fazer
- **Comentários de código em português**

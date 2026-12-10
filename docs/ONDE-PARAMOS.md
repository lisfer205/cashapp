# Onde paramos

Documento de continuidade. Serve para retomar o projeto em outra
máquina — ou depois de meses parado — sem depender de lembrar
nada de cabeça.

**Última atualização:** 10 de dezembro de 2026.

---

## Em uma frase

O Cashapp trocou o servidor de casa (Docker) pelo **GitHub**: os
dados ficam cifrados num repositório privado, e o próprio navegador
lê e grava neles. O app em si mora no GitHub Pages. As Fases A a D
estão prontas; o servidor antigo (`api/`, Docker, nginx) foi
removido e continua no histórico do Git.

| Fase | Estado |
|---|---|
| 0 a 4 — Esqueleto, backend, cálculos, telas | ✅ |
| ~~Instalação no servidor de casa~~ | ❌ abandonada em 02/12/2026 (ver abaixo) |
| **A — Dados cifrados no GitHub** | ✅ |
| **B — Servidor dentro do navegador** | ✅ |
| **C — Entrada: primeiro acesso e convite por link** | ✅ |
| **D — Publicar no GitHub Pages; remover `api/`, Docker e nginx** | ✅ |
| 5 — PWA (instalável, offline) | ✅ |
| 6 — APK Android (Capacitor) | ⬜ talvez desnecessária: o PWA já instala |
| 7 — Documentação final | ⬜ |
| Visual — ícones no lugar de emoji; temas e cores | ✅ (10/12/2026, ver "Ícones e aparência") |
| Simplificar — patrimônio, cartões, foto, metas, orçamento | ✅ (10/12/2026, ver "Mais simples") |
| Bancos — saldo pelos lançamentos, pagar fatura, conferência do dia 1 | ✅ (10/12/2026, ver "Saldo dos bancos") |

**660 testes**, todos passando. Os 74 da API antiga viraram os
testes de `servidor/servidor.test.js`.
Build limpo.

---

## O que está rodando agora

Em desenvolvimento, só o frontend:

```bash
npm --prefix frontend run dev    # abre em http://localhost:5173
npm test
```

Em modo de desenvolvimento o app usa um **GitHub simulado**, guardado
no próprio navegador. Nada toca repositório de verdade. As telas de
entrada são as mesmas da versão publicada, só sem os campos de
repositório e token. Para zerar: o botão "Zerar o GitHub simulado"
na tela de boas-vindas.

Para testar o app de desenvolvimento contra o GitHub de verdade:
`VITE_GITHUB=real npm --prefix frontend run dev`.

**Publicação:** `.github/workflows/publicar.yml`. A cada envio ao
`main`, roda os testes e, se passarem, publica no GitHub Pages. O
endereço base (`/nome-do-repositorio/`) entra pela variável
`VITE_BASE`; o `404.html` é cópia do `index.html`, para rotas como
`/metas` abrirem direto. A política de segurança de conteúdo, que
era do nginx, vai numa `<meta>` gerada no build (`vite.config.js`).

Restos locais do servidor antigo, fora do Git e **não apagados**:
`.env` (a `CHAVE_MESTRA`), `data/` e `data-backup-*/` (dados de
teste de agosto). Podem ser apagados quando quiser.

---

## Por que o GitHub, e não o servidor de casa

O notebook de trabalho não tem Docker, e manter um PC de casa ligado
e exposto era o ponto frágil do plano. Com o GitHub: custo zero,
nenhum servidor para manter, e o histórico do Git vira backup de
graça.

**O que se perdeu, conscientemente:**

- **Login por passkey.** Sem servidor, não há quem confira a
  assinatura. Quem tem o convite (que leva token e chave) entra. Um
  aparelho entra uma vez e fica; não há "sair e entrar" a cada uso.
- **Permissões como tranca.** Continuam todas no código e são
  conferidas a cada pedido, mas agora organizam o uso: todo
  aparelho do grupo tem a chave dos dados inteiros. Impedem o
  engano, não alguém técnico decidido.
- **Trava no aparelho.** Decidido *sem trava*: o bloqueio de tela
  do celular é a proteção. O aparelho guarda no `localStorage` o
  token, a chave e a fila de envio (esta, em texto claro).

### Como funciona (src/nuvem e src/servidor)

**`nuvem/` — o armazém.** Os dados viram arquivos em `dados/` no
repositório: uma coleção por arquivo, lançamentos um arquivo por
ano. Cada **registro** é cifrado em separado (AES-256-GCM), para
que um lançamento novo seja uma linha nova no Git — cifrar o
arquivo inteiro geraria uma cópia completa a cada gravação e o
repositório incharia gigabytes por ano. Gravar usa a API de baixo
nível do Git com `force: false`: se outra pessoa gravou antes, o
GitHub recusa, e o armazém **refaz a operação** sobre a versão nova
(em vez de tentar juntar arquivos).

**`servidor/` — o servidor que roda no navegador.** As mesmas rotas
e regras do servidor antigo (`/api/lancamentos` etc.), portadas. As telas
não mudaram: continuam chamando `pedir()`.

**Salvar na hora, enviar depois** (`servidor/motor.js`). A rota
roda na hora sobre os dados em memória (validação incluída), a
tela já mostra o resultado, e o pedido vai para uma fila guardada
no aparelho. Em segundo plano a fila vai ao GitHub num commit só.
Sem internet, espera e tenta de novo sozinha. Pedido que deixou de
valer no envio (alguém mudou o que ele usava) é **recusado com o
motivo na tela**, nunca some calado. Cada pedido guarda os ids e a
data que gerou, para dar o mesmo resultado toda vez que é refeito.

**Medido no GitHub de verdade:** gravar leva ~2,2 s (três chamadas
em sequência) — por isso o envio é em segundo plano. Abrir o app
sem novidades: ~0,7 s.

**Teste contra o GitHub real:** `scripts/testar-github.mjs`, no
repositório privado de teste `lisfer205/cashapp-teste`.

### Abrir sem internet e instalar (Fase 5)

- **Cópia no aparelho** (`nuvem/copia.js`, IndexedDB): os arquivos
  de dados **como estão no GitHub, cifrados**, gravados depois de
  cada leitura com novidade e de cada envio. Ao abrir, o motor
  monta os dados pela cópia **na hora** e pergunta ao GitHub em
  segundo plano. Sem novidade, isso custa uma consulta. Sem
  internet, a tela mostra "Sem internet · dados de 14:32".
- **Service worker** (`pwa/service-worker.js`, gerado no build com
  a lista exata dos arquivos daquela versão): serve o app do
  aparelho, com ou sem internet. Não toca na API do GitHub. Versão
  nova é baixada e **espera** o toque em "Atualizar agora".
- **Manifesto e ícones** (`public/`; os PNG saem de
  `scripts/gerar-icones.py`): o Android oferece "Instalar app", e o
  botão também aparece em Mais.
- **Envio que chegou mas não respondeu.** Se a internet cai depois
  de o GitHub gravar, o aparelho reenviaria: lançamento duplicado
  (a fila travava no id repetido) ou **aporte somado em dobro**.
  Cada envio agora anota no repositório os ids dos pedidos que
  levou (coleção `envios`, 30 dias); pedido anotado sai da fila sem
  ser refeito. Havia esse problema desde a Fase B; os testes o
  reproduziam antes da correção.

**Cuidado com o endereço:** todo site do GitHub Pages de uma conta
mora no mesmo endereço (`usuario.github.io`), e o navegador
compartilha o `localStorage` entre eles. Qualquer outro site
publicado nessa conta poderia ler o token e a chave guardados pelo
Cashapp. **Não publique outros sites no Pages da conta lisfer205**
(ou mude o Cashapp para uma conta/organização só dele).

### Entrar no grupo (servidor/acesso.js)

Um aparelho entra quando tem duas coisas: o **token** do GitHub
(acesso ao repositório) e a **chave** de criptografia. Três jeitos:

- **Criar o grupo** (uma vez, quem administra). A tela traz o passo
  a passo do GitHub: criar o repositório privado e o token
  fine-grained (só esse repositório; *Contents: Read and write*;
  *No expiration*). O app recusa repositório público (as mensagens
  de commit dizem quem fez o quê) e repositório que já tem grupo.
  Gera a chave e a **mostra uma vez**, sem deixar seguir sem
  confirmar que foi guardada: perdeu a chave, perdeu os dados.
- **Convite.** Um **link** com repositório, token, chave e perfil,
  tudo depois do `#` (que o navegador não envia a servidor nenhum).
  Tocar no link abre a confirmação "Sou Fulano, entrar"; o app tira
  o convite da barra de endereço na hora. O link não expira e vale
  pela chave da casa — a tela insiste em mandar por mensagem
  particular. A lista de pessoas mostra "convite pendente" até a
  pessoa entrar (`POST /api/eu/entrou`). "Usar em outro aparelho"
  é um convite para si mesmo.
- **Recuperar com a chave.** Repositório + token + chave digitados;
  a pessoa escolhe quem é. Para quando todos os aparelhos se
  perderam.

**Link vazou ou token venceu:** em Configurações → Este aparelho, o
admin troca o token (o app confere se o novo abre o grupo antes de
trocar), manda convites novos e, depois, apaga o token antigo no
GitHub — só aí os links antigos param de funcionar. A chave de
criptografia não muda (trocá-la exigiria recifrar tudo; fica para
quando houver necessidade real).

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

**Esconder no menu é experiência; o filtro de `/api/dados` é a
regra.** O que a pessoa não pode ver não sai de lá para as telas.
Desde a troca pelo GitHub isso deixou de ser tranca (ver "O que se
perdeu" acima): o aparelho tem os dados inteiros.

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

### Ícones e aparência

**Ícones, não emoji.** Emoji muda de desenho em cada celular e não
aceita cor. Os ícones são da Lucide (`lucide-react`), todos por
`components/Icone.jsx`. O dado guarda um **nome** em português
(`carrinho`, `casa`), não o componente. Dado antigo com emoji
**não é reescrito**: `resolverIcone` traduz na hora de desenhar, e a
categoria passa a guardar o nome quando alguém a edita e salva.
Estilo escolhido: só o traço, na cor da categoria (ou na cor de
destaque, quando a coisa não tem cor própria). Dentro de `<select>`
não cabe ícone: lá fica só o texto.

**Aparência é da pessoa, não do aparelho.** Modo (Automático, Claro,
Escuro, Preto, Sépia) e cor de destaque (sete, sem vermelho, que já
significa "estourou"/"excluir") ficam no perfil (`PATCH
/api/eu/aparencia`, sem permissão nenhuma) e valem em todos os
aparelhos dela. Cada aparelho guarda uma cópia (`cashapp:aparencia`)
para o `tema-inicial.js` pintar antes da primeira imagem; perfil sem
escolha nunca apaga a cópia local. O CSS lê três atributos no
`<html>`: `data-tema`, `data-base` (claro/escuro) e `data-destaque`.
Toda cor de destaque passou a 4,5:1 de contraste nos quatro temas.
As cores de **sentido** (`--sucesso`, `--alerta`, `--perigo`) não
mudam com o destaque.

### Mais simples

Pedido do dono: "antes eu usava uma planilha, não pode complicar".
A regra que saiu disso: **o essencial à vista, o resto em "Mais
opções" (recolhido) ou fora da tela** — mas nada é apagado do dado.

- **Patrimônio** é uma lista: o que é (seis tipos), nome, quanto
  vale. Atualizar o saldo = tocar e mudar o valor (vira avaliação
  com a data de hoje). É tudo do grupo: o formulário não pergunta
  dono. Tipos antigos (CDB, ações…) entram no grupo simples
  equivalente via `grupoDoTipo`.
- **Cartão** pede nome, banco, final (4 dígitos, nunca o número
  inteiro), fechamento e vencimento. Bandeira, limite etc. saíram da
  tela; editar mantém o que a forma já tinha.
- **Foto de perfil**: reduzida no aparelho (`lib/foto.js`, 192 px
  JPEG) e guardada no perfil (`PATCH /api/eu/foto`). O servidor só
  aceita JPEG em base64 pequeno, porque vira `<img>` no grupo todo.
- **Meta**: o percentual da renda se escolhe **na própria meta**,
  com o prazo calculado na hora. Salvar grava a meta e uma versão
  nova do orçamento só com esse percentual trocado
  (`versaoComPercentualDaMeta`, numa escrita só via `salvarMeta`).
  O valor guardado continua mudando só por "Guardar dinheiro": o
  percentual é previsão. Sem orçamento ainda, a meta pede a renda.
- **Orçamento**: renda e livre para gastar à vista; divisão entre
  pessoas, regra 50/30/20 e vigência recolhidos; sem tela de
  confirmação (toda mudança já é versão nova com data).

### Saldo dos bancos

O foco do app: o que compramos, o que temos de pagar, o que ganhamos
— e no fim **tudo bate no centavo** com os bancos.

- **Banco = bem de "dinheiro no banco"** no Patrimônio (o
  vale-alimentação também). O lançamento ganhou `conta_id` ("Sai
  de"/"Entra em"), opcional, já marcado com o último banco que a
  pessoa usou para o mesmo tipo.
- **Saldo é calculado**, não guardado: último valor registrado +
  receitas − despesas − faturas pagas **depois** dele
  (`valorEm` com `comMovimentos`). No mesmo dia, decide a hora:
  avaliações e pagamentos guardam `registrado_em`, lançamentos têm
  `criado_em`. Assim o que já estava no saldo digitado não conta
  duas vezes.
- **Cartão de crédito não tira do banco na compra.** Tira quando a
  fatura é paga: `pagamentos_fatura` no próprio cartão (`POST` e
  `DELETE /api/formas-pagamento/:id/pagamentos`). Pagar não é
  despesa — as compras já foram. Pagamento parcial deixa o resto
  em aberto; fatura paga não gera mais aviso.
- **Conferência do dia 1** (`lib/conferencia.js`): do dia 1 em
  diante o Início pede para conferir o mês anterior, até alguém
  conferir. Para cada banco, "no app" × "no banco"; a diferença vira
  **lançamento de ajuste** (`ajuste: true`, sem forma de pagamento,
  com banco e categoria — rendimento já vem marcado). Ajuste
  aparece nos resumos, mas **não come o limite de gastos**
  (`lib/limites.js`). O mês fica em `grupo.conferencias`.
- Banco já cadastrado **não tem o saldo trocado à mão**: o botão é
  "Conferir com o banco", e a diferença vira ajuste. Nada some sem
  explicação.

### Migração

Nada de script de migração com janela de manutenção. Os ajustes
rodam **na leitura** (`normalizarModelo` em
`frontend/src/servidor/modelo.js`), são idempotentes e
determinísticos (nada de id aleatório: todo aparelho normaliza e
precisa chegar ao mesmo resultado), e assim um backup antigo
restaurado também se conserta sozinho.

---

## O que falta

**No ar desde 02/12/2026:** https://lisfer205.github.io/cashapp/
(código em https://github.com/lisfer205/cashapp, público). Falta
criar o grupo de verdade, no app publicado, num repositório privado
novo (`cashapp-teste` foi só para teste).

**Ainda não verificado num navegador de verdade:** as telas novas e
a política de segurança de conteúdo. A primeira abertura do app
publicado é esse teste.

QR code no convite: ficou de fora para não trazer dependência; o
link já funciona por mensagem.

**Fase 6 — APK.** Com o PWA instalável, o APK serve só se
quiserem algo que o navegador não dá (notificações no iPhone, por
exemplo). Decidir antes de começar.

---

## Como retomar

Abra o Claude Code dentro de `C:\dev\financas` e diga que quer
continuar de onde parou (Fases 0 a 5 e A a D prontas), apontando este
arquivo. O essencial está
aqui; o resto está no `README.md`, nos comentários do código e nas
mensagens de commit — que explicam o *porquê*, não o *o quê*.

Convenções de trabalho combinadas:

- Trabalhar por fases, parando ao fim de cada uma para confirmação
- Guiar passo a passo em tudo que for manual, com comando literal,
  o que é sucesso, e o que fazer se falhar
- Assumir zero conhecimento de terminal, Docker e Android
- Avisar com antecedência do que só a pessoa pode fazer
- **Comentários de código em português**

# Onde paramos

Documento de continuidade. Serve para retomar o projeto em outra
máquina — ou depois de meses parado — sem depender de lembrar
nada de cabeça.

**Última atualização:** 2 de dezembro de 2026.

---

## Em uma frase

O Cashapp trocou o servidor de casa (Docker) pelo **GitHub**: os
dados ficam cifrados num repositório privado, e o próprio navegador
lê e grava neles. A camada nova está pronta e testada (Fases A e
B); falta a entrada no app (Fase C) e a publicação (Fase D).

| Fase | Estado |
|---|---|
| 0 a 4 — Esqueleto, backend, cálculos, telas | ✅ |
| ~~Instalação no servidor de casa~~ | ❌ abandonada em 02/12/2026 (ver abaixo) |
| **A — Dados cifrados no GitHub** | ✅ |
| **B — Servidor dentro do navegador** | ✅ |
| **C — Entrada: primeiro acesso e convite por link** | ⬜ próxima |
| **D — Publicar no GitHub Pages; remover `api/`, Docker e nginx** | ⬜ |
| 5 — PWA (instalável, offline) | ⬜ |
| 6 — APK Android (Capacitor) | ⬜ |
| 7 — Documentação final | ⬜ |

**551 testes no frontend + 74 da API antiga**, todos passando.
Build limpo.

---

## O que está rodando agora

Em desenvolvimento, só o frontend:

```bash
npm --prefix frontend run dev    # abre em http://localhost:5173
npm test
```

Em modo de desenvolvimento o app usa um **GitHub simulado**, guardado
no próprio navegador, e cria sozinho um grupo "Família de teste".
Nada toca repositório de verdade. Para zerar: apagar o localStorage
do site.

A pasta `api/` ainda existe e seus testes ainda rodam, mas o app não
a usa mais. Sai na Fase D.

---

## Por que o GitHub, e não o servidor de casa

O notebook de trabalho não tem Docker, e manter um PC de casa ligado
e exposto era o ponto frágil do plano. Com o GitHub: custo zero,
nenhum servidor para manter, e o histórico do Git vira backup de
graça.

**O que se perdeu, conscientemente:**

- **Login por passkey.** Sem servidor, não há quem confira a
  assinatura. Quem tem a chave do grupo (que chega pelo convite)
  entra.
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
e regras de `api/` (`/api/lancamentos` etc.), portadas. As telas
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

### Migração

Nada de script de migração com janela de manutenção. Os ajustes
rodam **na leitura** (`normalizarModelo` em
`frontend/src/servidor/modelo.js`), são idempotentes e
determinísticos (nada de id aleatório: todo aparelho normaliza e
precisa chegar ao mesmo resultado), e assim um backup antigo
restaurado também se conserta sozinho.

---

## O que falta

**Fase C — entrada no app.** Hoje, em produção, um aparelho novo
não tem como entrar (as telas de primeiro acesso e convite ainda
são as de passkey). Plano:

- primeiro acesso: o admin informa o repositório e um token do
  GitHub (fine-grained, só esse repositório, Contents: leitura e
  escrita); o app gera a chave de criptografia e prepara o
  repositório;
- convite: vira um **link** (ou QR code) com repositório, token,
  chave e perfil. Um código de 12 letras não cabe tudo isso. A
  parte sensível vai depois do `#` do link, que o navegador não
  envia a servidor nenhum;
- a chave de criptografia precisa ser mostrada ao admin para
  guardar em dois lugares: **perdeu a chave, perdeu os dados.**

**Fase D — publicar.** Repositório do código (público, exigência do
GitHub Pages gratuito) + repositório de dados (privado). Remover
`api/`, Docker, nginx e o proxy do Vite.

**Fase 5 — offline de verdade.** A fila já sobrevive a fechar o
app, mas abrir o app sem internet ainda não funciona: falta guardar
uma cópia dos dados no aparelho (IndexedDB) e o service worker.

---

## Como retomar

Abra o Claude Code dentro de `C:\dev\financas` e diga que quer
continuar de onde parou (próxima: Fase C), apontando este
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

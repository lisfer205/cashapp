# Prompt para o Claude Code — App Financeiro Self-Hosted

> **Como usar:** abra o Claude Code numa pasta vazia e cole todo o conteúdo abaixo (da linha `---` em diante) como primeira mensagem.

---

Você vai construir comigo, do zero, um aplicativo de controle financeiro familiar completo. Leia todo este briefing antes de escrever qualquer código.

## Regras de trabalho (importantes)

1. **Trabalhe em fases.** Ao final de cada fase, pare, me mostre o que foi feito e espere minha confirmação antes de seguir.
2. **Me guie passo a passo em tudo que for manual.** Sempre que eu precisar instalar algo, rodar um comando, criar uma conta, gerar uma chave, assinar um APK ou configurar um arquivo, você deve:
   - Dizer exatamente o que fazer, com o comando literal para copiar e colar
   - Dizer o que eu devo ver na tela se der certo
   - Dizer o que fazer se der errado (erros mais comuns)
   - Perguntar se funcionou antes de continuar
3. **Assuma que eu não sei nada de terminal, Docker ou Android.** Explique como se fosse a primeira vez.
4. **Nunca me deixe travado.** Se um passo depende de algo que só eu posso fazer (ex: baixar o Android Studio), me avise com antecedência na fase anterior para eu já ir preparando.
5. **Comente o código em português.**
6. Antes de começar a Fase 1, me faça as perguntas de configuração que precisar (nome do app, moeda, etc.).

## Visão geral do produto

Um app de finanças pessoais/familiares **self-hosted**, inspirado na arquitetura do projeto openGym. Características:

- Roda no meu próprio servidor com `docker compose up`
- Sincroniza entre celular e computador
- Login por **passkey** (Face ID / digital), sem senha
- Instalável como PWA e também empacotado como **APK Android sideloadable** (sem loja)
- Sem telemetria, sem nuvem de terceiros, sem serviço externo
- Interface em português, com tema claro/escuro

## Stack técnica

- **frontend/** — React 19 + Vite, React Router, Zustand (estado), Recharts (gráficos)
- **api/** — Node.js sem framework, única dependência `@simplewebauthn/server`, dados em arquivos JSON em `./data`
- **web/** — imagem Docker multi-stage: builda o frontend e serve com nginx, fazendo proxy de `/api` para o backend (tudo na mesma origem — passkeys exigem isso)
- **Capacitor** — para gerar o app Android nativo a partir do mesmo frontend
- **Docker Compose** — orquestração
- Toda a lógica de negócio (cálculos de limite, metas, rateio, resumos) em **funções puras** em `frontend/src/lib/`, com testes em Vitest

Estrutura de pastas:

```
financas/
├── api/
│   ├── server.js
│   ├── routes/
│   ├── lib/
│   └── data/              (gerado em runtime, no .gitignore)
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── lib/           (lógica pura + testes)
│   │   ├── store/         (Zustand)
│   │   └── i18n/
│   └── vite.config.js
├── web/
│   └── Dockerfile
├── docs/
│   ├── SELF_HOSTING.md
│   ├── MOBILE.md
│   └── BACKUP.md
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## Modelo de dados

Todos os dados ficam em JSON sob `./data`:
- `db.json` — grupos, perfis e passkeys públicas
- `state-<grupo>.json` — todos os dados financeiros do grupo
- `secret` — chave do cookie de sessão

### Grupo financeiro
Um "grupo" é a unidade familiar. Contém N perfis (pessoas). Todos os perfis do grupo compartilham a mesma finança.

```
Grupo {
  id, nome, moeda (default BRL), criado_em,
  configuracoes_versionadas: [ConfigVersion]   // ver seção "Configuração versionada"
}
```

### Perfil
```
Perfil {
  id, grupo_id, nome, avatar_cor, papel ("admin" | "membro"),
  passkeys: [...], criado_em, ativo (bool)
}
```
- **admin** — configura regras, percentuais, limites, cria/desativa perfis
- **membro** — registra lançamentos e vê os próprios limites
- Perfil nunca é deletado, só desativado (para não quebrar o histórico)

### Formas de pagamento

```
FormaPagamento {
  id, grupo_id, tipo: "cartao_credito" | "cartao_debito" | "pix" | "dinheiro" | "vale_refeicao" | "vale_alimentacao",
  nome, perfil_dono_id (ou null = compartilhado), ativo
}
```

Campos específicos de **cartão de crédito**:
```
{
  banco, bandeira ("visa"|"mastercard"|"elo"|"amex"|"hipercard"|"outro"),
  ultimos_digitos, dia_fechamento (1-31), dia_vencimento (1-31),
  limite_total, cartao_virtual (bool), cartao_adicional_de (id do cartão pai ou null)
}
```

Cálculos derivados obrigatórios para cartão de crédito:
- **Fatura atual** — soma das compras entre o último fechamento e o próximo
- **Próxima fatura** — compras que já caíram no ciclo seguinte
- **Limite disponível** — limite total menos faturas em aberto
- **Regra de parcelamento** — uma compra parcelada em N vezes gera N lançamentos futuros, cada um caindo na fatura correta conforme o dia de fechamento

Campos de **PIX**: chave (opcional), tipo da chave, banco.

### Lançamentos (transações)

```
Lancamento {
  id, grupo_id, perfil_id, tipo: "despesa" | "receita",
  valor, data, descricao, categoria_id, forma_pagamento_id,
  compartilhado (bool),        // despesa do grupo (rateada) ou pessoal
  parcelas: { total, numero, id_grupo_parcelamento } | null,
  recorrente: { frequencia, ate } | null,
  observacao, criado_em, criado_por_perfil_id
}
```

**Despesa compartilhada** = despesa do lar, abatida do orçamento do grupo.
**Despesa pessoal** = abatida do limite individual daquele perfil.

### Categorias
Vêm com um conjunto padrão em português, editável pelo usuário:
- **Essenciais:** Moradia, Alimentação/Mercado, Transporte, Saúde, Educação, Contas (água/luz/internet)
- **Desejos:** Lazer, Restaurantes, Compras, Assinaturas, Viagens, Estética
- **Outros:** Impostos, Presentes, Doações, Pet

Cada categoria tem: nome, ícone, cor, e um campo `natureza: "essencial" | "desejo" | "investimento"` (usado pela regra 50/30/20).

### Patrimônio

```
Patrimonio {
  id, grupo_id, perfil_id (ou "compartilhado"),
  nome, tipo, valor_atual, data_aquisicao, valor_aquisicao,
  historico_valores: [{ data, valor }],
  observacao
}
```

Tipos suportados:
- **Financeiro:** poupança, CDB, Tesouro Direto, ações, FIIs, fundos, criptomoedas, previdência
- **Físico:** imóvel, veículo, eletrônicos, joias, outros bens

Para itens físicos, campo opcional `taxa_variacao_anual` (%) para projetar depreciação (carro) ou valorização (imóvel) automaticamente, sem eu precisar atualizar manualmente todo mês.

Para itens financeiros com aportes: `aportes: [{ data, valor }]` e cálculo de rentabilidade (valor atual vs total aportado).

### Metas

```
Meta {
  id, grupo_id, nome, icone,
  valor_alvo, valor_acumulado,
  percentual_da_renda,          // quanto da renda mensal vai pra ela
  tipo: "sonho" | "reserva_emergencia" | "despesa_anual",
  prazo_desejado (opcional),
  perfis_participantes: [ids] ou "todos",
  concluida (bool), historico_aportes: [{ data, valor, perfil_id }]
}
```

Cálculos obrigatórios:
- Data estimada de conclusão = (valor_alvo − valor_acumulado) ÷ aporte mensal
- % de progresso
- Alerta se o prazo desejado não for alcançável com o percentual atual (e sugestão de qual % seria necessário)

**Reserva de emergência** é uma meta pré-configurada, criada no onboarding. Pergunte meu tipo de renda e sugira o valor-alvo:
- CLT/assalariado → 6 meses de despesas essenciais
- Servidor público concursado → 3 meses
- Autônomo/renda variável → 12 meses

**Despesa anual** é uma meta para gastos previsíveis (IPVA, IPTU, matrícula escolar): eu informo o valor anual e a data, e o app divide por 12 e guarda todo mês, para o boleto não virar emergência.

### Empréstimos

```
Emprestimo {
  id, grupo_id, direcao: "emprestei" | "peguei_emprestado",
  contraparte: { tipo: "perfil" | "externo", perfil_id | nome },
  valor_original, data, prazo_acordado (opcional),
  pagamentos: [{ data, valor }],
  status: "pendente" | "parcial" | "quitado",
  observacao
}
```

Empréstimos **não entram** no limite de gastos mensal. Eles afetam o patrimônio líquido:
- "Emprestei" → ativo a receber
- "Peguei emprestado" → passivo/dívida

---

## Configuração versionada (parte crítica da arquitetura)

Esta é a parte mais importante e mais fácil de errar. **Leia com atenção.**

Nunca sobrescreva uma configuração. Toda configuração que muda ao longo do tempo é guardada como uma **versão com data de vigência**:

```
ConfigVersion {
  id,
  vigente_a_partir_de: "2026-09-10",
  criada_em,
  criada_por_perfil_id,

  renda_mensal_estimada,
  percentual_gasto_livre,           // ex: 35 = até 35% da renda pode ser gasto
  regra_orcamento: "50-30-20" | "50-15-35" | "personalizada",

  alocacao_por_perfil: [
    { perfil_id, percentual }       // soma deve ser <= 100
  ],

  alocacao_metas: [
    { meta_id, percentual_da_renda }
  ],

  modo_divisao: "percentual_fixo" | "proporcional_renda"
}
```

**Regra fundamental:** todo cálculo de período (resumo de agosto, limite de setembro, etc.) deve buscar a ConfigVersion **vigente naquela data**, nunca a mais recente.

Implemente isso como uma função pura:
```js
function configVigenteEm(configs, data) { ... }
```
E use ela em **todos** os cálculos. Escreva testes cobrindo especificamente este cenário:

> Cenário obrigatório de teste: em agosto existe só o Perfil 1 com 100% do limite. Em 10/setembro eu crio o Perfil 2 e configuro 50%/50%. O resumo de agosto deve continuar mostrando 100% para o Perfil 1. O de setembro em diante deve usar 50/50. Nenhum lançamento antigo pode ser alterado.

Quando eu adicionar um novo perfil pelo app, ele deve:
1. Perguntar como redistribuir os percentuais (sugerindo divisão igualitária)
2. Criar uma nova ConfigVersion com vigência a partir de hoje
3. Me mostrar um preview do que muda antes de salvar
4. Deixar explícito que o histórico anterior fica intacto

---

## Telas do aplicativo

### 1. Início (Dashboard)
- Saldo do mês: quanto entrou, quanto saiu, quanto sobrou
- Barra de progresso do limite de gastos: "Você gastou R$ 1.240 de R$ 2.000 (62%)" — verde/amarelo/vermelho
- Barra individual do perfil logado
- Próximas faturas de cartão a vencer
- Progresso resumido das metas
- Botão flutuante grande de "+ Novo lançamento" (registrar gasto tem que ser rápido, em 3 toques)

### 2. Lançamentos
- Lista filtrável por perfil, categoria, forma de pagamento, período
- Adicionar despesa/receita, com suporte a parcelamento e recorrência
- Busca por descrição

### 3. Cartões e formas de pagamento
- Lista de cartões com fatura atual, vencimento e limite disponível
- Detalhe do cartão: lançamentos da fatura atual, faturas futuras (parcelas), histórico
- Cadastro/edição com todos os campos descritos acima

### 4. Metas
- Cards de progresso com barra e data estimada
- Configuração de % da renda por meta
- Aviso quando a soma dos percentuais (gasto livre + metas) passar de 100% da renda
- Histórico de aportes

### 5. Patrimônio
- Patrimônio líquido total: ativos − dívidas
- Divisão por perfil e por tipo (gráfico de pizza)
- Evolução ao longo do tempo (gráfico de linha)
- Lista de itens, agrupada por financeiro/físico
- Atualização manual de valor com registro no histórico

### 6. Empréstimos
- Duas abas: "Me devem" e "Eu devo"
- Registro de pagamentos parciais com saldo restante
- Total a receber e total a pagar no topo

### 7. Resumos
Seletor de período: **diário, semanal, mensal, trimestral, semestral, anual** (e intervalo personalizado). Cada resumo mostra:
- Total ganho, total gasto, total guardado (metas), quanto sobrou
- Gasto por categoria (gráfico de barras/pizza)
- Gasto por perfil
- Comparativo com o período anterior (↑/↓ em % )
- Aderência ao orçamento: ficou dentro ou estourou, e em quais categorias
- Heatmap estilo GitHub dos dias com gasto (visão anual)

### 8. Configurações
- Renda mensal e percentuais (gasto livre, metas)
- Escolha da regra de orçamento: 50-30-20, 50-15-35 ou personalizada
- Alocação de limite por perfil (% fixo ou proporcional à renda de cada um)
- Gerenciar perfis (criar, editar papel, desativar)
- Categorias
- Tema, cor de destaque
- Exportar/importar backup em JSON
- Notificações

---

## Regras de negócio

1. **Reserva antes do gasto.** Quando uma receita é registrada, o app já separa automaticamente o valor das metas e da reserva, e só o restante entra no "disponível para gastar". O dinheiro das metas nunca aparece como disponível.
2. **Validação de percentuais.** A soma de (gasto livre + todas as metas) não pode passar de 100% da renda. Bloqueie e explique.
3. **Alocação por perfil.** A soma dos percentuais dos perfis não pode passar de 100% do limite de gasto. O que sobrar fica como "não alocado".
4. **Modo proporcional à renda.** Alternativa ao % fixo: se cada perfil tem renda própria cadastrada, o limite de cada um é proporcional ao que ele ganha.
5. **Despesa compartilhada** abate do orçamento do grupo; **despesa pessoal** abate do limite do perfil.
6. **Alertas inteligentes:**
   - Aviso em 70%, 90% e 100% do limite (do grupo e individual)
   - Se um perfil estourar o limite 3 meses seguidos, sugerir revisão dos percentuais
   - Aviso de fatura de cartão vencendo em 3 dias
   - Aviso quando a meta não vai bater o prazo desejado
7. **Empréstimos não contam como despesa** no limite, mas entram no patrimônio líquido.
8. **Nada é deletado de verdade.** Lançamentos e perfis são arquivados, para não corromper resumos antigos.

---

## Segurança

Isso são dados financeiros — trate com mais cuidado do que um app comum:
- Nenhuma chamada para serviço externo, nenhum analytics, nenhuma fonte/CDN de terceiros
- Criptografe os arquivos de estado em repouso (chave derivada de um segredo no `.env`)
- Passkeys via WebAuthn; chave privada nunca sai do dispositivo
- Cookie de sessão `httpOnly`, `secure`, `sameSite=strict`
- Rate limiting no endpoint de autenticação
- Cada perfil só acessa dados do próprio grupo (valide no backend, não só no frontend)
- Documente em `docs/BACKUP.md` como fazer backup da pasta `./data`

---

## Fases de execução

**Fase 0 — Preparação**
Verifique o que já tenho instalado (Node, Docker, Git) e me guie na instalação do que faltar, para o meu sistema operacional. Me pergunte qual sistema eu uso.

**Fase 1 — Esqueleto**
Estrutura de pastas, `docker-compose.yml`, `Dockerfile`, `nginx.conf`, `.env.example`, `package.json`. Ao final, `docker compose up` deve subir uma página "Olá" funcionando em `http://localhost:8080`. Me guie no teste.

**Fase 2 — Backend + autenticação**
API Node, persistência em JSON, criação de grupo e perfil, login por passkey. Me guie no primeiro cadastro.

**Fase 3 — Lógica de negócio pura + testes**
Todas as funções de `frontend/src/lib/`: config versionada, cálculo de limites, rateio por perfil, fatura de cartão, metas, patrimônio líquido, agregação de resumos. Com testes Vitest passando, incluindo o cenário obrigatório do novo perfil.

**Fase 4 — Interface**
Todas as telas descritas, tema claro/escuro, navegação inferior estilo app, responsivo (mobile-first).

**Fase 5 — PWA**
Manifest, service worker, funcionamento offline, instalável na tela inicial.

**Fase 6 — App Android (Capacitor)**
Configuração do Capacitor, geração do projeto Android, e um guia detalhado em `docs/MOBILE.md` me ensinando a:
- Instalar o Android Studio e o JDK
- Gerar uma chave de assinatura (`keystore`) e guardá-la em segurança
- Compilar o APK assinado
- Transferir e instalar no celular (habilitar "fontes desconhecidas")

**Fase 7 — Finalização**
README completo, documentação de self-hosting, backup/restore, e um checklist final de tudo que eu devo verificar.

---

Comece pela Fase 0. Antes disso, me faça as perguntas de configuração inicial que precisar.

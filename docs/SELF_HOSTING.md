# Rodando o Cashapp no seu servidor

> Documento iniciado na Fase 1 e completado na Fase 7.

## Como as peças se encaixam

```
        seu navegador / celular
                 │
                 ▼
    ┌─────────────────────────┐
    │  web  (nginx)  :8080    │   entrega o app
    │                         │
    │   /api/*  ──────────────┼──┐  repassa para a API
    └─────────────────────────┘  │
                                 ▼
                   ┌──────────────────────────┐
                   │  api  (Node)   :3000     │  não exposta para fora
                   └──────────────────────────┘
                                 │
                                 ▼
                          ./data/*.json
                     (criptografado em repouso)
```

O detalhe que parece burocrático mas é essencial: **a API não tem porta publicada**. Ela só
existe dentro da rede interna do Docker, e todo acesso passa pelo nginx. Isso não é só
segurança — é requisito das passkeys, que exigem que o site e a API estejam exatamente no
mesmo endereço.

## Requisitos do servidor

- Docker e Docker Compose
- ~500 MB de disco para as imagens
- Qualquer coisa a partir de um Raspberry Pi 4 dá conta

## Subindo

```bash
git clone <seu-repositorio> cashapp
cd cashapp

cp .env.example .env
# gere a chave e cole no .env:
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"

docker compose up -d --build
```

Abra `http://localhost:8080`.

## ⚠️ Passkeys exigem HTTPS (com uma exceção)

O navegador só permite login por digital/Face ID em contexto seguro. Na prática:

| Endereço | Passkey funciona? |
|---|---|
| `http://localhost:8080` | ✅ sim — `localhost` é exceção da regra |
| `http://192.168.0.10:8080` | ❌ **não** — IP não é contexto seguro |
| `https://financas.suacasa.com` | ✅ sim |

Ou seja: para usar o app **do celular**, acessando o servidor de casa, você vai precisar de
um nome de domínio com HTTPS. Isso é tratado na Fase 7, com as opções disponíveis (túnel,
certificado local, domínio próprio) e o passo a passo de cada uma.

## Variáveis de ambiente

Todas estão documentadas com comentários em [`.env.example`](../.env.example).

## Atualizando

_A ser detalhado na Fase 7._

## Diagnóstico de problemas

_A ser detalhado na Fase 7._

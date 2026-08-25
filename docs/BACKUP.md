# Backup e restauração

> Documento iniciado na Fase 1 e completado na Fase 7.

## O que precisa de backup

Duas coisas, e só duas:

| O quê | Onde fica | Por quê |
|---|---|---|
| A pasta `data/` | raiz do projeto | contém **todos** os seus dados financeiros |
| O arquivo `.env` | raiz do projeto | contém a `CHAVE_MESTRA`, sem a qual o `data/` fica ilegível |

⚠️ **Os dois juntos, ou nenhum serve.** Os arquivos de dados são criptografados com a
`CHAVE_MESTRA`. Um backup do `data/` sem a chave é um backup de ruído. E a chave sozinha não
tem valor nenhum.

Ao mesmo tempo, guardar os dois **no mesmo lugar** anula a criptografia — quem encontrar a
pasta encontra a chave junto. O ideal é:

- `data/` → no seu backup normal (HD externo, nuvem, o que você já usa)
- `CHAVE_MESTRA` → num gerenciador de senhas

## O que **não** precisa de backup

- `node_modules/` — reinstalável com `npm run instalar`
- `dist/` — regerado no build
- Qualquer coisa versionada no Git

## Como fazer o backup

_A ser detalhado na Fase 7, quando os arquivos de dados existirem de verdade._

## Como restaurar

_A ser detalhado na Fase 7._

## Exportar pelo aplicativo

A tela de Configurações vai ter exportação e importação de backup em JSON (Fase 4). É o
caminho mais simples para o dia a dia; o backup da pasta `data/` é a rede de segurança para o
caso de o servidor morrer.

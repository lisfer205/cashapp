# ===============================================================
# Imagem da API do Cashapp
#
# Alpine para ficar pequena (~60 MB) e rodando como usuario sem
# privilegio, para limitar o estrago caso a API seja invadida.
# ===============================================================

FROM node:24-alpine

# "tini" garante que o Ctrl+C / docker stop chegue ao Node como
# sinal de verdade, permitindo o encerramento limpo do server.js.
RUN apk add --no-cache tini

WORKDIR /app

ENV NODE_ENV=production

# Copiamos so os manifestos primeiro: assim o Docker reaproveita a
# camada de dependencias quando so o codigo muda.
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev --no-audit --no-fund

# Agora o codigo
COPY . .

# A pasta de dados e montada como volume, mas precisa existir e
# pertencer ao usuario "node" para ele conseguir escrever.
RUN mkdir -p /app/data && chown -R node:node /app

USER node

EXPOSE 3000

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "server.js"]

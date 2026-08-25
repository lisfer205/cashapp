# ===============================================================
# Imagem do site do Cashapp
#
# Construida em dois estagios:
#   1. um container Node compila o frontend
#   2. um container nginx recebe so o resultado compilado
#
# A imagem final nao contem Node, nem node_modules, nem codigo
# fonte — so os arquivos prontos. Fica pequena (~50 MB) e com
# muito menos superficie de ataque.
#
# O contexto de build e a RAIZ do projeto (ver docker-compose.yml),
# porque este arquivo precisa enxergar ./frontend e ./web.
# ===============================================================

# ---------------------------------------------------------------
# Estagio 1 — compilar o frontend
# ---------------------------------------------------------------
FROM node:24-alpine AS construcao

WORKDIR /app

# Manifestos primeiro: enquanto as dependencias nao mudarem, o
# Docker reaproveita esta camada e o build fica bem mais rapido.
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm ci --no-audit --no-fund

# Agora o codigo do frontend
COPY frontend/ ./

RUN npm run build

# ---------------------------------------------------------------
# Estagio 2 — servir com nginx
# ---------------------------------------------------------------
FROM nginx:1.27-alpine

# Remove a configuracao de exemplo que vem na imagem oficial.
RUN rm -f /etc/nginx/conf.d/default.conf

COPY web/nginx.conf /etc/nginx/conf.d/cashapp.conf
COPY --from=construcao /app/dist /usr/share/nginx/html

EXPOSE 80

# Verifica de dentro do proprio container se o site responde.
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD wget --quiet --tries=1 --spider http://127.0.0.1/ || exit 1

CMD ["nginx", "-g", "daemon off;"]

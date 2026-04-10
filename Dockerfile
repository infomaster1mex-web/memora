FROM node:20-alpine

# Dependencias nativas para better-sqlite3
RUN apk add --no-cache python3 make g++ git

WORKDIR /app

COPY package.json .
RUN npm install --omit=dev

COPY . .

# Carpeta de datos persistente
RUN mkdir -p data/auth

EXPOSE 3000

CMD ["node", "src/index.js"]

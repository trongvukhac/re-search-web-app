FROM node:24-alpine

WORKDIR /app

COPY package.json ./

COPY . .

RUN mkdir -p data && chmod 777 data

EXPOSE 3000

CMD ["npm", "start"]

FROM ghcr.io/puppeteer/puppeteer:24.12.0

ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/google-chrome-stable

WORKDIR /usr/src/app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx prisma generate
RUN mkdir -p /usr/src/app/dist && chmod -R 777 /usr/src/app/dist
RUN npm run build
CMD ["npm", "start"]
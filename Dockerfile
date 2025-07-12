FROM ghcr.io/puppeteer/puppeteer:24.12.0

ENV PUPPETEER_SKIP_CROMIUM_DONWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/google-chrome-stable

WORKDIR /usr/src/app
COPY package*.json ./
RUN npm ci
COPY . .
CMD ["npm", "start"]
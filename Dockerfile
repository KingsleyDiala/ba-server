FROM ghcr.io/puppeteer/puppeteer:24.12.0

ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/google-chrome-stable

WORKDIR /usr/src/app

# Use root for build steps
USER root

COPY package*.json ./
RUN npm ci
COPY . .
RUN npx prisma generate
RUN npm run build

# Switch back to the default user for runtime (safer)
USER pptruser

CMD ["npm", "start"]
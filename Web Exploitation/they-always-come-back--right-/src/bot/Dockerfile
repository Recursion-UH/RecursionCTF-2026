FROM oven/bun:1.4 AS deps

WORKDIR /app

COPY package.json bun.lock ./

RUN bun install --frozen-lockfile

FROM oven/bun:1.4

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl unzip \
    libasound2 libatk-bridge2.0-0 libatk1.0-0 libc6 libcairo2 libcups2 \
    libdbus-1-3 libdrm2 libexpat1 libgbm1 libglib2.0-0 libnspr4 libnss3 \
    libpango-1.0-0 libx11-6 libx11-xcb1 libxcb1 libxcomposite1 libxdamage1 \
    libxext6 libxfixes3 libxrandr2 libxrender1 libxshmfence1 libstdc++6 \
    libxkbcommon0 libxss1 \
    && curl -fsSL "https://storage.googleapis.com/chrome-for-testing-public/148.0.7778.215/linux64/chrome-linux64.zip" -o /tmp/chrome.zip \
    && unzip -q /tmp/chrome.zip -d /opt/chrome \
    && rm /tmp/chrome.zip \
    && rm -rf /var/lib/apt/lists/*

ENV CHROME_PATH=/opt/chrome/chrome-linux64/chrome

WORKDIR /app

COPY --from=deps /app/node_modules node_modules/
COPY bot.js ./

ENV APP_URL=http://web:3000

CMD ["bun", "bot.js"]

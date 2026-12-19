# Image for running the extension-host tests locally: Node (latest LTS line) plus the libraries Electron needs, and xvfb.
#   docker build -t rattle-vscode-test -f test/integration/Dockerfile test/integration
#   docker run --rm -v "$PWD":/app -w /app rattle-vscode-test xvfb-run -a npm run test:integration
FROM node:26-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends xvfb xauth libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libgtk-3-0 libgbm1 libasound2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libpango-1.0-0 libcairo2 libxshmfence1 libdbus-1-3 libx11-xcb1 ca-certificates && rm -rf /var/lib/apt/lists/*

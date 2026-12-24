FROM node:26
RUN apt-get update \
    && apt-get install --yes --no-install-recommends jq \
    && npm install --global pnpm@12.18.0 \
    && npx --yes playwright@1.66.1 install-deps chromium \
    && rm -rf /var/lib/apt/lists/*
# Not root, because Postgres refuses to run as root.
USER node

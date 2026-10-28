#!/bin/sh
set -eu

export JWT_SECRET=${JWT_SECRET:-$(openssl rand -hex 16)}
export JWT_REFRESH_SECRET=${JWT_REFRESH_SECRET:-$(openssl rand -hex 16)}
export SESSION_SECRET=${SESSION_SECRET:-$(openssl rand -hex 16)}

bunx prisma migrate deploy
bun prisma/seed.js

exec bun src/index.js

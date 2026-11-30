FROM node:26

# Set the working directory inside the container
WORKDIR /usr/src/app

# Copy the repository files into the container
COPY . .

# Install dependencies and build production bundle
RUN npm ci && npm run compile && npm run build && mkdir -p /data

ENV NODE_ENV=production \
    SERVER_HOST=0.0.0.0 \
    SERVER_PORT=3000 \
    APP_URL=http://localhost:3000/ \
    COOKIE_DOMAIN=localhost \
    COOKIE_SECURE=false \
    DATABASE_CLIENT=sqlite \
    DATABASE_FILENAME=/data/keybr.sqlite \
    DATA_DIR=/data \
    KEYTRACE_ENABLED=false \
    MAIL_DOMAIN=localhost \
    MAIL_KEY=dummy

VOLUME ["/data"]
EXPOSE 3000 3001

CMD ["node", "--experimental-sqlite", "./root/index.js"]

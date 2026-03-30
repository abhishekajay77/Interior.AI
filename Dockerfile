FROM node:20-slim

# Install system dependencies for Sharp
RUN apt-get update && apt-get install -y \
    libvips-dev \
    --no-install-recommends && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm install --production

COPY . .

# Create directories for uploads and outputs
RUN mkdir -p uploads outputs && chmod 777 uploads outputs

ENV PORT=8080
EXPOSE 8080

CMD ["node", "server.js"]

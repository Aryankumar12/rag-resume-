FROM node:20-alpine

WORKDIR /app

# Copy package files and install dependencies
COPY package*.json ./
RUN npm install

# Copy source code
COPY . .

# Ensure uploads directory exists inside container
RUN mkdir -p uploads

EXPOSE 5000

CMD ["node", "server.js"]
# Stage 1: Build Vite React SPA
FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY client/package.json ./client/
COPY server/package.json ./server/

RUN npm ci --workspace=@farm2near/shared --workspace=@farm2near/client --include-workspace-root

COPY packages/shared ./packages/shared
COPY client ./client

ARG VITE_API_URL=/api/v1
ARG VITE_SOCKET_URL=
ARG VITE_MAP_TILE_URL=https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png
ARG VITE_RAZORPAY_KEY_ID=
ARG VITE_DEFAULT_LAT=13.0827
ARG VITE_DEFAULT_LNG=80.2707

ENV VITE_API_URL=$VITE_API_URL \
    VITE_SOCKET_URL=$VITE_SOCKET_URL \
    VITE_MAP_TILE_URL=$VITE_MAP_TILE_URL \
    VITE_RAZORPAY_KEY_ID=$VITE_RAZORPAY_KEY_ID \
    VITE_DEFAULT_LAT=$VITE_DEFAULT_LAT \
    VITE_DEFAULT_LNG=$VITE_DEFAULT_LNG

RUN npm run build --workspace=@farm2near/shared
RUN npm run build --workspace=@farm2near/client

# Stage 2: Nginx static host with API/WS proxy
FROM nginx:1.27-alpine AS runner
COPY client/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/client/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]

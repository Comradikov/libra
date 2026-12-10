FROM node:22-alpine AS build
WORKDIR /client
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
FROM nginx:stable-alpine
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /client/dist /usr/share/nginx/html

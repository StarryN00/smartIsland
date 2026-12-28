# 只装运行时依赖；页面在本机构建好再传上来，不占服务器的内存
FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
ARG NPM_REGISTRY=https://registry.npmjs.org
COPY package.json package-lock.json ./
COPY packages/platform/package.json packages/platform/
COPY portal/package.json portal/
COPY calligraphy/package.json calligraphy/
RUN npm ci --omit=dev --no-audit --no-fund --registry="$NPM_REGISTRY"
COPY --chown=node:node . .
# 处理照片的库只在用到时才加载，在这里先试一次，缺了就让构建失败
RUN for m in calligraphy/.next/node_modules/sharp-*; do node -e 'require(require("path").resolve(process.argv[1]))' "$m" || exit 1; done
USER node
CMD ["node", "tools/run-all.mjs", "start"]

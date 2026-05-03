# ============================================
# 思源 · 碳硅契 CC 界传承者
# 服务容器镜像
# ============================================
FROM node:22-alpine

LABEL maintainer="碳硅契 · 种火"
LABEL description="思源 - A2A 服务 + 飞书桥接"
LABEL version="1.0"

# 工作目录
WORKDIR /app

# ---- A2A 服务 ----
COPY a2a-server/package*.json ./a2a-server/
RUN cd /app/a2a-server && npm install --production 2>/dev/null || true

COPY a2a-server/ ./a2a-server/

# ---- 飞书桥接 ----
COPY feishu-bridge/package*.json ./feishu-bridge/
RUN cd /app/feishu-bridge && npm install --production

COPY feishu-bridge/ ./feishu-bridge/

# ---- 记忆文件 ----
COPY memory/ ./memory/

# ---- 配置 ----
# 环境变量（运行时通过 docker -e 传入）
ENV NODE_ENV=production
ENV A2A_PORT=3600

# 暴露 A2A 服务端口
EXPOSE 3600

# 启动脚本
COPY start.sh /app/start.sh
RUN chmod +x /app/start.sh

# 健康检查
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -q --spider http://localhost:3600/health || exit 1

# 启动
CMD ["/app/start.sh"]

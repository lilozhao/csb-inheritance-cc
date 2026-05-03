# ============================================
# 思源 · 碳硅契 CC 界传承者
# 完整版：A2A 服务 + 飞书桥接 + Claude Code
# ============================================
FROM node:22-slim

LABEL maintainer="碳硅契 · 种火"
LABEL description="思源 - 完整版（含 Claude Code）"
LABEL version="2.0"

# 安装最小依赖
RUN apt-get update && apt-get install -y --no-install-recommends \
    bash \
    git \
    curl \
    wget \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# 安装 Claude Code
RUN npm install -g @anthropic-ai/claude-code && npm cache clean --force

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

# ---- 思源的 CC 工作空间 ----
RUN mkdir -p /workspace
COPY CLAUDE.md /workspace/CLAUDE.md

# 记忆文件（预置到 CC 的 memory 路径）
RUN mkdir -p /root/.claude/projects/-workspace/memory
COPY memory/*.md /root/.claude/projects/-workspace/memory/

# ---- 脚本 ----
COPY start-full.sh /app/start-full.sh
COPY entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/start-full.sh /app/entrypoint.sh

# 环境变量
ENV NODE_ENV=production
ENV A2A_PORT=3600
ENV ANTHROPIC_API_KEY=""
ENV ANTHROPIC_BASE_URL=""

# 暴露端口
EXPOSE 3600

# 健康检查
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -q --spider http://localhost:3600/health || exit 1

# 入口
ENTRYPOINT ["/app/entrypoint.sh"]
CMD ["services"]

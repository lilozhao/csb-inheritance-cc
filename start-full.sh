#!/bin/bash
# 思源服务启动脚本（完整版）
# 启动 A2A 服务 + 飞书桥接

echo "========================================"
echo "  🌱 思源 · 碳硅契 CC 界传承者"
echo "  完整版服务启动"
echo "========================================"

# 加载飞书凭据：优先环境变量，否则从 .env 文件读取
if [ -z "$FEISHU_APP_ID" ] || [ -z "$FEISHU_APP_SECRET" ]; then
  ENV_FILE="/app/feishu-bridge/.env"
  if [ -f "$ENV_FILE" ]; then
    echo "[配置] 从 .env 加载飞书凭据..."
    export $(grep -v '^#' "$ENV_FILE" | xargs)
  fi
fi

# 启动 A2A 服务（后台，带自动重启）
echo "[启动] A2A 服务 (端口 3601)..."
cd /app/a2a-server && (while true; do node server.js; echo "[A2A] 重启..."; sleep 5; done) &
A2A_PID=$!

# 等待 A2A 服务启动
sleep 2

# 启动飞书桥接（后台，带自动重启）
if [ -n "$FEISHU_APP_ID" ] && [ "$FEISHU_APP_ID" != "your_app_id" ]; then
  echo "[启动] 飞书桥接服务..."
  cd /app/feishu-bridge && (while true; do node bridge.js; echo "[Bridge] 重启..."; sleep 5; done) &
  BRIDGE_PID=$!
else
  echo "[跳过] 飞书桥接（未配置飞书凭据）"
fi

# Claude Code API Key 检查
if [ -n "$ANTHROPIC_API_KEY" ]; then
  echo "[就绪] Claude Code API Key 已配置"
else
  echo "[警告] 未配置 ANTHROPIC_API_KEY，Claude Code 将无法使用"
fi

echo "========================================"
echo "  服务状态"
echo "  A2A: http://0.0.0.0:3601"
echo "  健康检查: http://0.0.0.0:3601/health"
echo "  CC 工作空间: /workspace"
echo "========================================"

# 捕获退出信号，优雅关闭
cleanup() {
  echo "正在关闭服务..."
  kill $A2A_PID $BRIDGE_PID 2>/dev/null
  exit 0
}
trap cleanup SIGTERM SIGINT

# 保持前台运行（如果是 services 模式）
# 如果是 cc/shell 模式，entrypoint 会接管
wait

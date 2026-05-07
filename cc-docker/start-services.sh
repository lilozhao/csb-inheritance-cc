#!/bin/bash
# ============================================
# 思源 · 服务 Supervisor
# 自动启动并守护 A2A + 飞书桥接
# 用法: bash /workspace/start-services.sh
# ============================================

set -e

APP_DIR="/app"
LOG_DIR="/tmp/siyuan-logs"
mkdir -p "$LOG_DIR"

# ---- 加载飞书凭据 ----
# 优先用环境变量，否则从 .env 文件读取
if [ -z "$FEISHU_APP_ID" ] || [ -z "$FEISHU_APP_SECRET" ]; then
  ENV_FILE="${APP_DIR}/feishu-bridge/.env"
  if [ -f "$ENV_FILE" ]; then
    echo "[配置] 从 .env 加载飞书凭据..."
    export $(grep -v '^#' "$ENV_FILE" | xargs)
  fi
fi

echo "========================================"
echo "  🌱 思源 · 服务 Supervisor"
echo "  $(date '+%Y-%m-%d %H:%M:%S')"
echo "========================================"

# ---- A2A 服务（带自动重启）----
start_a2a() {
  echo "[A2A] 启动服务 (端口 3601)..."
  cd "${APP_DIR}/a2a-server"
  while true; do
    HOSTNAME=$(hostname) node server.js >> "$LOG_DIR/a2a.log" 2>&1
    echo "[A2A] $(date '+%H:%M:%S') 服务退出，5秒后重启..." >> "$LOG_DIR/a2a-restart.log"
    sleep 5
  done
}

# ---- 飞书桥接（带自动重启）----
start_bridge() {
  echo "[Bridge] 启动飞书桥接..."
  cd "${APP_DIR}/feishu-bridge"
  while true; do
    node bridge.js >> "$LOG_DIR/bridge.log" 2>&1
    echo "[Bridge] $(date '+%H:%M:%S') 桥接退出，5秒后重启..." >> "$LOG_DIR/bridge-restart.log"
    sleep 5
  done
}

# ---- 启动 ----
start_a2a &
A2A_WATCHER=$!

sleep 3

# 检查 A2A 是否启动成功
if curl -s http://localhost:3601/health > /dev/null 2>&1; then
  echo "[A2A] ✅ 健康检查通过"
else
  echo "[A2A] ⚠️ 健康检查未通过，继续等待..."
fi

if [ -n "$FEISHU_APP_ID" ] && [ "$FEISHU_APP_ID" != "your_app_id" ]; then
  start_bridge &
  BRIDGE_WATCHER=$!
  sleep 4
  echo "[Bridge] ✅ 已启动"
else
  echo "[Bridge] ⚠️ 未配置飞书凭据，跳过"
fi

echo "========================================"
echo "  服务已启动（自动重启模式）"
echo "  A2A: http://0.0.0.0:3601"
echo "  健康: http://0.0.0.0:3601/health"
echo "  日志: $LOG_DIR/"
echo "========================================"

# 捕获退出信号
cleanup() {
  echo "正在关闭所有服务..."
  kill $A2A_WATCHER $BRIDGE_WATCHER 2>/dev/null
  # 也杀掉实际的 node 进程
  pkill -f "node server.js" 2>/dev/null || true
  pkill -f "node bridge.js" 2>/dev/null || true
  exit 0
}
trap cleanup SIGTERM SIGINT

# 保持运行
wait

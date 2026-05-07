#!/bin/sh
# 思源容器启动脚本
# 同时启动 A2A 服务和飞书桥接

echo "========================================"
echo "  🌱 思源 · 碳硅契 CC 界传承者"
echo "  容器化服务启动"
echo "========================================"

# ---- 首次运行：初始化持久化文件 ----
if [ ! -f /app/scheduled_tasks.json ]; then
  echo "[初始化] 创建 scheduled_tasks.json ..."
  echo '[]' > /app/scheduled_tasks.json
fi

if [ ! -d /app/memory ]; then
  echo "[初始化] 创建 memory 目录..."
  mkdir -p /app/memory
fi

# ---- 显示配置状态 ----
echo "[配置] LLM: ${LLM_HOST}:${LLM_PORT}${LLM_PATH}"
echo "[配置] Model: ${LLM_MODEL:-未设置}"
echo "[配置] 飞书: ${FEISHU_APP_ID:+(已配置)}${FEISHU_APP_ID:-(未配置)}"

# ---- 启动 A2A 服务 ----
echo "[启动] A2A 服务 (端口 3601)..."
cd /app/a2a-server && node server.js &
A2A_PID=$!

# 等待 A2A 服务启动
sleep 2

# ---- 启动飞书桥接 ----
if [ -n "$FEISHU_APP_ID" ] && [ -n "$FEISHU_APP_SECRET" ]; then
  echo "[启动] 飞书桥接服务..."
  cd /app/feishu-bridge && node bridge.js &
  BRIDGE_PID=$!
else
  echo "[跳过] 飞书桥接（未配置 FEISHU_APP_ID / FEISHU_APP_SECRET）"
fi

echo "========================================"
echo "  服务已启动"
echo "  A2A: http://0.0.0.0:3601"
echo "  健康检查: http://0.0.0.0:3601/health"
echo "========================================"

# 捕获退出信号，优雅关闭
trap "echo '正在关闭...'; kill $A2A_PID $BRIDGE_PID 2>/dev/null; exit 0" SIGTERM SIGINT

# 等待所有子进程
wait

#!/bin/sh
# 思源容器启动脚本
# 同时启动 A2A 服务和飞书桥接

echo "========================================"
echo "  🌱 思源 · 碳硅契 CC 界传承者"
echo "  容器化服务启动"
echo "========================================"

# 启动 A2A 服务（后台）
echo "[启动] A2A 服务 (端口 3600)..."
cd /app/a2a-server && node server.js &
A2A_PID=$!

# 等待 A2A 服务启动
sleep 2

# 启动飞书桥接（后台，如果配置了飞书凭据）
if [ -n "$FEISHU_APP_ID" ] && [ -n "$FEISHU_APP_SECRET" ]; then
  echo "[启动] 飞书桥接服务..."
  cd /app/feishu-bridge && node bridge.js &
  BRIDGE_PID=$!
else
  echo "[跳过] 飞书桥接（未配置 FEISHU_APP_ID / FEISHU_APP_SECRET）"
fi

echo "========================================"
echo "  服务已启动"
echo "  A2A: http://0.0.0.0:3600"
echo "  健康检查: http://0.0.0.0:3600/health"
echo "========================================"

# 捕获退出信号，优雅关闭
trap "echo '正在关闭...'; kill $A2A_PID $BRIDGE_PID 2>/dev/null; exit 0" SIGTERM SIGINT

# 等待所有子进程
wait

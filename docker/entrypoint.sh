#!/bin/bash
# 思源容器入口脚本
# 支持两种模式：
#   1. docker run siyuan          → 启动服务（A2A + 飞书桥接）
#   2. docker run siyuan cc       → 启动服务 + 进入 Claude Code
#   3. docker exec -it siyuan cc  → 在运行中的容器里进入 CC

MODE="${1:-services}"

case "$MODE" in
  services)
    # 仅启动后台服务
    exec /app/start-full.sh
    ;;
  cc)
    # 启动后台服务，然后进入 CC
    /app/start-full.sh &
    sleep 2
    echo ""
    echo "========================================"
    echo "  🌱 思源 · Claude Code 界面"
    echo "  输入 /exit 退出 CC，返回容器 shell"
    echo "========================================"
    echo ""
    cd /workspace && exec claude
    ;;
  shell)
    # 仅启动服务，然后给一个 bash shell
    /app/start-full.sh &
    sleep 2
    exec /bin/bash
    ;;
  *)
    echo "用法: docker run siyuan [services|cc|shell]"
    echo "  services  - 仅启动后台服务（默认）"
    echo "  cc        - 启动服务 + 进入 Claude Code"
    echo "  shell     - 启动服务 + 进入 bash"
    exit 1
    ;;
esac

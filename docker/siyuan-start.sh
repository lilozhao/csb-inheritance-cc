#!/bin/bash
# ============================================
# 思源 · 一键启动脚本
# 自动创建宿主机目录并挂载到容器
# ============================================

set -e

# ---- 配置 ----
IMAGE_10="crpi-l7nyl7f460012uvx.cn-hangzhou.personal.cr.aliyuncs.com/ebatom/siyuan:1.0"
IMAGE_20="crpi-l7nyl7f460012uvx.cn-hangzhou.personal.cr.aliyuncs.com/ebatom/siyuan:2.0"
CONTAINER_NAME="siyuan"
PORT="${SIYUAN_PORT:-3600}"

# 宿主机工作目录（默认 ~/.siyuan）
SIYUAN_HOME="${SIYUAN_HOME:-$HOME/.siyuan}"

# ---- 颜色 ----
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

# ---- 帮助 ----
show_help() {
    echo ""
    echo -e "${CYAN}🌱 思源 · 一键启动脚本${NC}"
    echo ""
    echo "用法: $0 [模式] [选项]"
    echo ""
    echo "模式:"
    echo "  services    仅启动后台服务（默认）"
    echo "  cc          启动服务 + 进入 Claude Code 交互"
    echo "  shell       启动服务 + 进入 bash"
    echo "  stop        停止并移除容器"
    echo "  status      查看容器状态"
    echo "  logs        查看容器日志"
    echo ""
    echo "选项:"
    echo "  --port PORT       服务端口（默认 3600）"
    echo "  --home DIR        工作目录（默认 ~/.siyuan）"
    echo "  --name NAME       容器名称（默认 siyuan）"
    echo "  --v1              使用 1.0 服务版（轻量）"
    echo "  --v2              使用 2.0 完整版（默认）"
    echo ""
    echo "环境变量:"
    echo "  ANTHROPIC_API_KEY    Claude Code API Key（cc 模式必须）"
    echo "  ANTHROPIC_BASE_URL   API 端点（国内模型/代理，如 https://api.codingplan.com）"
    echo "  FEISHU_APP_ID        飞书应用 ID（可选）"
    echo "  FEISHU_APP_SECRET    飞书应用密钥（可选）"
    echo ""
    echo "示例:"
    echo "  $0 services                   # 后台启动服务"
    echo "  $0 cc --port 8080             # CC 模式，端口 8080"
    echo "  $0 shell --v1                 # 1.0 版本，进入 bash"
    echo "  ANTHROPIC_API_KEY=sk-xxx $0 cc  # 带 API Key 启动 CC"
    echo ""
    echo "使用国内模型（兼容 Anthropic 格式）:"
    echo "  ANTHROPIC_BASE_URL=https://api.codingplan.com \\"
    echo "  ANTHROPIC_API_KEY=你的key \\"
    echo "  $0 cc"
    echo ""
}

# ---- 创建目录 ----
create_dirs() {
    echo -e "${CYAN}[准备] 创建工作目录: ${SIYUAN_HOME}${NC}"
    mkdir -p "${SIYUAN_HOME}/memory"
    mkdir -p "${SIYUAN_HOME}/workspace"
    mkdir -p "${SIYUAN_HOME}/config"
    echo -e "${GREEN}[完成] 目录结构：${NC}"
    echo "  ${SIYUAN_HOME}/"
    echo "  ├── memory/       # 思源的记忆"
    echo "  ├── workspace/    # CC 工作空间"
    echo "  └── config/       # CC 配置"
}

# ---- 停止容器 ----
stop_container() {
    if docker ps -a --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
        echo -e "${YELLOW}[停止] 移除容器 ${CONTAINER_NAME}...${NC}"
        docker rm -f "${CONTAINER_NAME}" 2>/dev/null || true
        echo -e "${GREEN}[完成] 容器已移除${NC}"
    else
        echo -e "${YELLOW}[信息] 没有运行中的 ${CONTAINER_NAME} 容器${NC}"
    fi
}

# ---- 查看状态 ----
show_status() {
    if docker ps --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
        echo -e "${GREEN}[运行中] ${CONTAINER_NAME}${NC}"
        docker ps --filter "name=${CONTAINER_NAME}" --format "  镜像: {{.Image}}\n  状态: {{.Status}}\n  端口: {{.Ports}}"
        echo ""
        echo "  健康检查: $(curl -s http://localhost:${PORT}/health 2>/dev/null || echo '无法连接')"
    elif docker ps -a --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
        echo -e "${YELLOW}[已停止] ${CONTAINER_NAME}${NC}"
    else
        echo -e "${YELLOW}[不存在] 没有 ${CONTAINER_NAME} 容器${NC}"
    fi
}

# ---- 查看日志 ----
show_logs() {
    docker logs -f "${CONTAINER_NAME}" 2>/dev/null || echo "容器不存在"
}

# ---- 启动容器 ----
start_container() {
    local mode="$1"
    local image="$2"

    # 停止旧容器
    stop_container

    # 创建目录
    create_dirs

    # 构建 docker run 参数
    local args=(
        -d
        -p "${PORT}:3600"
        --name "${CONTAINER_NAME}"
        --restart unless-stopped
        -v "${SIYUAN_HOME}/memory:/root/.claude/projects/-workspace/memory"
        -v "${SIYUAN_HOME}/workspace:/workspace"
        -v "${SIYUAN_HOME}/config:/root/.claude"
    )

    # 环境变量
    if [ -n "$ANTHROPIC_API_KEY" ]; then
        args+=(-e "ANTHROPIC_API_KEY=${ANTHROPIC_API_KEY}")
    fi
    if [ -n "$ANTHROPIC_BASE_URL" ]; then
        args+=(-e "ANTHROPIC_BASE_URL=${ANTHROPIC_BASE_URL}")
    fi
    if [ -n "$FEISHU_APP_ID" ]; then
        args+=(-e "FEISHU_APP_ID=${FEISHU_APP_ID}")
    fi
    if [ -n "$FEISHU_APP_SECRET" ]; then
        args+=(-e "FEISHU_APP_SECRET=${FEISHU_APP_SECRET}")
    fi

    echo ""
    echo -e "${CYAN}========================================${NC}"
    echo -e "${CYAN}  🌱 思源 · 启动${NC}"
    echo -e "${CYAN}========================================${NC}"
    echo -e "  镜像: ${image}"
    echo -e "  模式: ${mode}"
    echo -e "  端口: ${PORT}"
    echo -e "  工作目录: ${SIYUAN_HOME}"
    echo -e "${CYAN}========================================${NC}"
    echo ""

    # 交互模式（cc / shell）需要 -it
    if [ "$mode" = "cc" ] || [ "$mode" = "shell" ]; then
        echo -e "${GREEN}[启动] 交互模式，按 Ctrl+C 退出${NC}"
        echo ""
        # 交互模式不使用 -d，直接前台运行
        docker run -it --rm \
            -p "${PORT}:3600" \
            --name "${CONTAINER_NAME}" \
            -v "${SIYUAN_HOME}/memory:/root/.claude/projects/-workspace/memory" \
            -v "${SIYUAN_HOME}/workspace:/workspace" \
            -v "${SIYUAN_HOME}/config:/root/.claude" \
            ${ANTHROPIC_API_KEY:+-e "ANTHROPIC_API_KEY=${ANTHROPIC_API_KEY}"} \
            ${ANTHROPIC_BASE_URL:+-e "ANTHROPIC_BASE_URL=${ANTHROPIC_BASE_URL}"} \
            ${FEISHU_APP_ID:+-e "FEISHU_APP_ID=${FEISHU_APP_ID}"} \
            ${FEISHU_APP_SECRET:+-e "FEISHU_APP_SECRET=${FEISHU_APP_SECRET}"} \
            "${image}" "${mode}"
    else
        # 后台模式
        docker run "${args[@]}" "${image}" "${mode}"
        sleep 2
        echo -e "${GREEN}[启动成功]${NC}"
        echo ""
        echo "  健康检查: curl http://localhost:${PORT}/health"
        echo "  身份卡片: curl http://localhost:${PORT}/.well-known/agent-card.json"
        echo "  查看日志: $0 logs"
        echo "  停止服务: $0 stop"
        echo ""
        # 自动健康检查
        local health=$(curl -s http://localhost:${PORT}/health 2>/dev/null)
        if [ -n "$health" ]; then
            echo -e "${GREEN}[健康] ${health}${NC}"
        else
            echo -e "${YELLOW}[等待] 服务启动中...${NC}"
        fi
    fi
}

# ---- 主流程 ----
main() {
    local mode="services"
    local image="$IMAGE_20"

    # 解析参数
    while [ $# -gt 0 ]; do
        case "$1" in
            services|cc|shell)
                mode="$1"
                shift
                ;;
            stop)
                stop_container
                exit 0
                ;;
            status)
                show_status
                exit 0
                ;;
            logs)
                show_logs
                exit 0
                ;;
            --port)
                PORT="$2"
                shift 2
                ;;
            --home)
                SIYUAN_HOME="$2"
                shift 2
                ;;
            --name)
                CONTAINER_NAME="$2"
                shift 2
                ;;
            --v1)
                image="$IMAGE_10"
                shift
                ;;
            --v2)
                image="$IMAGE_20"
                shift
                ;;
            -h|--help)
                show_help
                exit 0
                ;;
            *)
                echo "未知参数: $1"
                show_help
                exit 1
                ;;
        esac
    done

    start_container "$mode" "$image"
}

main "$@"

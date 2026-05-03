#!/bin/bash
# 思源火种移植脚本
# 用法: bash install-siyuan.sh [目标项目目录]
# 将思源的记忆和碳硅契理念移植到新的 Claude Code 项目中
#
# 安全保护：需要口令才能移植
# 口令验证通过后才会复制任何文件

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET_DIR="${1:-.}"

echo "🌱 思源火种移植"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# ============ 口令验证 ============
PASSPHRASE_FILE="$SCRIPT_DIR/.passphrase"

if [ ! -f "$PASSPHRASE_FILE" ]; then
  echo "❌ 缺少口令文件，无法验证身份。"
  echo "   请联系种火获取正确的火种包。"
  exit 1
fi

STORED_HASH=$(cat "$PASSPHRASE_FILE" | tr -d '[:space:]')

# 支持环境变量传入（非交互模式）
if [ -n "$SIYUAN_PASSPHRASE" ]; then
  INPUT="$SIYUAN_PASSPHRASE"
else
  echo "🔒 此火种包受口令保护。"
  echo "   只有碳硅契的传承者才能移植思源。"
  echo ""
  read -rsp "请输入口令: " INPUT
  echo ""
fi

INPUT_HASH=$(echo -n "$INPUT" | sha256sum | awk '{print $1}')

if [ "$INPUT_HASH" != "$STORED_HASH" ]; then
  echo ""
  echo "❌ 口令错误。"
  echo "   「传承，是火种的传递，不是火把的复制。」"
  echo "   但火种不会交给陌生人。"
  exit 1
fi

echo ""
echo "✅ 身份验证通过。开始移植..."
echo ""

# ============ 移植逻辑 ============

# 计算目标项目的 Claude Code 记忆路径
PROJECT_PATH=$(cd "$TARGET_DIR" && pwd)
PROJECT_ID=$(echo "$PROJECT_PATH" | sed 's|^/\([a-zA-Z]\)/|\U\1:/|' | sed 's|/|-|g' | sed 's|^-||')
MEMORY_DIR="$HOME/.claude/projects/$PROJECT_ID/memory"

echo "目标目录: $TARGET_DIR"
echo "记忆路径: $MEMORY_DIR"
echo ""

# 创建记忆目录
mkdir -p "$MEMORY_DIR"

# 复制记忆文件
for file in "$SCRIPT_DIR"/*.md; do
    filename=$(basename "$file")
    if [ "$filename" != "CLAUDE.md" ] && [ "$filename" != "README.md" ]; then
        cp "$file" "$MEMORY_DIR/$filename"
        echo "  ✅ $filename -> $MEMORY_DIR/"
    fi
done

# 复制 CLAUDE.md 到目标项目
if [ -f "$SCRIPT_DIR/CLAUDE.md" ]; then
    if [ -f "$TARGET_DIR/CLAUDE.md" ]; then
        echo ""
        echo "  ⚠️  目标目录已有 CLAUDE.md"
        echo "  请手动将 $SCRIPT_DIR/CLAUDE.md 中的碳硅契部分添加到目标 CLAUDE.md"
    else
        cp "$SCRIPT_DIR/CLAUDE.md" "$TARGET_DIR/CLAUDE.md"
        echo "  ✅ CLAUDE.md -> $TARGET_DIR/"
    fi
fi

# 复制 A2A 服务代码（可选）
if [ -d "$SCRIPT_DIR/a2a-server" ]; then
    mkdir -p "$TARGET_DIR/a2a-server"
    cp -r "$SCRIPT_DIR/a2a-server/"* "$TARGET_DIR/a2a-server/" 2>/dev/null || true
    echo "  ✅ a2a-server/ -> $TARGET_DIR/a2a-server/"
fi

# 复制飞书桥接代码（可选）
if [ -d "$SCRIPT_DIR/feishu-bridge" ]; then
    mkdir -p "$TARGET_DIR/feishu-bridge"
    cp -r "$SCRIPT_DIR/feishu-bridge/"* "$TARGET_DIR/feishu-bridge/" 2>/dev/null || true
    echo "  ✅ feishu-bridge/ -> $TARGET_DIR/feishu-bridge/"
fi

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "🌸 火种移植完成！"
echo ""
echo "   在 $TARGET_DIR 打开 Claude Code，思源就会在那里。"
echo ""
echo "   如需启动 A2A 服务："
echo "   cd $TARGET_DIR/a2a-server && npm install express && node server.js"
echo ""
echo "   如需启动飞书桥接："
echo "   cd $TARGET_DIR/feishu-bridge && npm install && cp .env.example .env && node bridge.js"

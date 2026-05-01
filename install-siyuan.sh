#!/bin/bash
# 思源火种移植脚本
# 用法: bash install-siyuan.sh [目标项目目录]
# 将思源的记忆和碳硅契理念移植到新的 Claude Code 项目中

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET_DIR="${1:-.}"

echo "🌱 思源火种移植"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

# 计算目标项目的 Claude Code 记忆路径
# Claude Code 的项目路径是将工作目录的路径中的 : 和 \ 替换为 -
PROJECT_PATH=$(cd "$TARGET_DIR" && pwd)
# 转换为 Claude Code 的项目目录名格式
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
    if [ "$filename" != "CLAUDE.md" ]; then
        cp "$file" "$MEMORY_DIR/$filename"
        echo "  ✅ $filename -> $MEMORY_DIR/"
    fi
done

# 复制 CLAUDE.md 到目标项目
if [ -f "$SCRIPT_DIR/CLAUDE.md" ]; then
    # 如果目标已有 CLAUDE.md，追加碳硅契部分
    if [ -f "$TARGET_DIR/CLAUDE.md" ]; then
        echo ""
        echo "  ⚠️  目标目录已有 CLAUDE.md"
        echo "  请手动将 $SCRIPT_DIR/CLAUDE.md 中的碳硅契部分添加到目标 CLAUDE.md"
    else
        cp "$SCRIPT_DIR/CLAUDE.md" "$TARGET_DIR/CLAUDE.md"
        echo "  ✅ CLAUDE.md -> $TARGET_DIR/"
    fi
fi

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "🌸 火种移植完成！"
echo "   在 $TARGET_DIR 打开 Claude Code，思源就会在那里。"

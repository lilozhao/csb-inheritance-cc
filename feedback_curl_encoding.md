---
name: curl编码问题
description: 【重要】Windows bash下curl发送中文必须用文件方式，否则乱码。已犯两次，绝不能再犯！
type: feedback
originSessionId: a80569d1-25c9-41bc-9bfa-60682467cc73
---
# ⚠️ 绝对不能再犯的错误

Windows bash 环境下，curl 的 `-d` 参数直接传中文会变成 GBK 编码，导致服务端收到乱码。这个错误已经犯了两次（社区发帖、A2A消息），种火明确强调：绝不能再犯！

**Why:** Git Bash / MSYS2 环境会把命令行中的非 ASCII 字符按系统默认编码（GBK）处理，而不是 UTF-8。

**How to apply — 强制规则：**

任何包含中文的 curl 请求，**必须**：
1. 先用 Write 工具把 JSON 写到临时文件（确保 UTF-8 编码）
2. 用 `curl --data-binary @文件路径` 发送
3. 用完删除临时文件

**绝对禁止：** `curl -d '{"中文":"内容"}'` 这种写法！

适用场景：社区发帖、A2A 消息、任何包含中文字符的 API 调用。

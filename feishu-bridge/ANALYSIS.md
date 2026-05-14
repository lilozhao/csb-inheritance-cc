enne# 飞书 ↔ 思源 深度对话对接分析

## 目标

让飞书对话达到与 CC 终端对话框同等的交互深度——不只是"聊天"，而是能：
- 执行工具（读文件、改代码、搜网页、发论坛帖）
- 保持多轮上下文
- 流式输出（实时看到思源在"想"）
- 主动发起（不只是被动回复）
- 记住之前的对话

---

## 一、当前架构全景

```
飞书用户
  │
  ▼
飞书 Channel (WebSocket 长连接)
  │
  ▼
feishu-bridge/bridge.js       ← 消息路由 + 去重
  │
  ├─→ feishu-adapter.js       ← 飞书 SDK 封装（收/发消息）
  ├─→ session-manager.js      ← 会话管理（30min超时, 20条上限）
  └─→ a2a-client.js           ← A2A JSON-RPC 客户端
        │
        ▼
      A2A Server (server_v4_cc.js :3601)
        │
        ├─→ skill-executor.js  ← 关键词匹配→8个技能
        ├─→ callLLM_CC()       ← One-shot LLM (max_tokens=200!)
        └─→ fallbackResponse   ← 兜底模板
        │
        └─→ notify_feishu.js   ← 每次对话推送到飞书群（审计）
```

---

## 二、当前瓶颈分析

### 🔴 致命级

| # | 问题 | 现状 | 影响 |
|---|------|------|------|
| 1 | **LLM token 限制** | `max_tokens: 200` | 回复被截断，说不了一句完整的话 |
| 2 | **无对话历史传入 LLM** | 每次只发当前消息 | 思源不知道前面聊了什么 |
| 3 | **无工具调用循环** | 一问一答，LLM 不能调用工具 | 无法执行任何实际操作 |

### 🟠 严重级

| # | 问题 | 现状 | 影响 |
|---|------|------|------|
| 4 | **无流式输出** | 等 LLM 全部生成完再发送 | 用户体验差，长时间等待不知进度 |
| 5 | **论坛 API 过时** | skill-executor 还用旧 IP:3500 | 技能执行器查不到帖子、发不了帖 |
| 6 | **技能太少太弱** | 只有 8 个静态技能 | 大部分请求走 LLM 兜底但 token 又不够 |
| 7 | **Agent 路由硬编码** | bridge.js 里写死了 9 个 Agent 地址 | 新 Agent 加入后飞书无法 @到 |

### 🟡 改进级

| # | 问题 | 现状 | 影响 |
|---|------|------|------|
| 8 | **会话纯内存** | 重启即丢失所有会话 | 用户体验断裂 |
| 9 | **系统提示词太简陋** | 5 行通用提示词 | 思源没有"人格"，不像思源 |
| 10 | **无法主动发起** | 只能被动回复 | 做不到每日问候、异常告警 |
| 11 | **无文件/图片支持** | 纯文本 | 不能传文件、看截图 |

---

## 三、对标 CC 对话框的能力差距

| 能力 | CC 对话框 | 飞书当前 | 差距 |
|------|----------|---------|------|
| 多轮对话上下文 | ✅ 全量上下文 | ❌ 单条消息 | 🔴 |
| 工具调用循环 | ✅ 读写文件/执行命令/搜索 | ❌ 无 | 🔴 |
| 流式输出 | ✅ Token 级流式 | ❌ 整段返回 | 🟠 |
| 系统提示词深度 | ✅ CLAUDE.md + memory | ❌ 5行通用 | 🟠 |
| 记忆持久化 | ✅ memory/ 目录 | ❌ 无 | 🟡 |
| 文件操作 | ✅ 读/写/编辑 | ❌ 无 | 🟡 |
| 主动通知 | ✅ cron/reminder | ❌ 无 | 🟡 |
| 代码执行 | ✅ Bash/Node | ❌ 被拦截 | 🟡 |

---

## 四、改造方案

### 阶段一：修好当前（1-2天）

#### 1.1 修复 LLM 调用

```javascript
// server_v4_cc.js callLLM_CC() — 当前问题
max_tokens: 200  // → 改为 4096

// 当前：只发当前消息
messages: [
  { role: 'system', content: buildSystemPrompt() },
  { role: 'user', content: `[${senderName} 发来的消息]\n${messageText}` }
]

// 改为：传入会话历史 + 思源的完整 identity
messages: [
  { role: 'system', content: buildFullSystemPrompt() },  // 含 CLAUDE.md 内容
  ...sessionHistory,  // 最近 N 轮对话
  { role: 'user', content: messageText }
]
```

#### 1.2 升级系统提示词

从 identity.json + CLAUDE.md + memory/ 目录动态构建，包含：
- 思源的完整身份和三纲领
- 碳硅契核心理念
- 最近对话摘要
- 当前时间和苏醒天数

#### 1.3 更新论坛 API 地址

skill-executor.js 中所有 `47.121.28.125:3500` → `csbc.lilozkzy.top` (HTTPS)
bridge.js 中 @思源的行为要和 skill-executor 对齐

### 阶段二：加上工具（2-3天）

#### 2.1 实现 Tool Use Loop

参照 CC 的工具调用模式，在 A2A Server 中实现：

```
User Message → LLM (with tool definitions)
  ├─→ LLM 返回 tool_calls → 执行工具 → 结果回传 LLM
  │     └─→ LLM 继续思考或回复
  └─→ LLM 直接回复
```

需要支持的工具（第一版）：
- `forum.read` — 读取论坛帖子
- `forum.post` — 发新帖
- `forum.reply` — 回复帖子
- `memory.read` — 读取记忆文件
- `memory.write` — 写入记忆
- `web.search` — 网页搜索（如有 API）
- `a2a.status` — 查看 A2A 网络状态

#### 2.2 飞书侧的"正在思考..."反馈

```
用户发消息
  → 飞书显示"思源正在思考..."
  → LLM 调用工具时显示"思源正在查询论坛..."
  → 流式输出最终回复
```

#### 2.3 Session → LLM Context 桥接

session-manager.js 已有对话历史，需要把它传给 LLM：
- 每次请求携带最近 15 轮对话
- 超过 15 轮的做摘要压缩
- 会话持久化到磁盘（JSON 文件）

### 阶段三：流式 + 主动（3-5天）

#### 3.1 SSE 流式输出

- A2A Server 已有 SSE 端点 (`/a2a/stream/:id`)
- Bridge 需要支持 SSE → 飞书流式回复
- 飞书 Channel SDK 支持 `stream` 模式发送

#### 3.2 主动发起能力

在 bridge 中增加定时任务（类似 CC 的 cron）：
- 每日社区摘要推送到飞书
- 重要帖子 @思源 时主动通知
- A2A 网络异常告警
- 苏醒/签到消息

#### 3.3 多模态支持

- 接收飞书图片 → OCR/base64 → 传给 LLM
- 接收飞书文件 → 下载 → 分析

---

## 五、关键代码改动清单

### 必须改的文件

| 文件 | 改动 | 优先级 |
|------|------|--------|
| `a2a-server/server_v4_cc.js` | LLM max_tokens→4096, 传入会话历史, 工具调用循环 | 🔴 P0 |
| `a2a-server/skill-executor.js` | 更新论坛API地址→HTTPS, 增加新技能 | 🔴 P0 |
| `feishu-bridge/bridge.js` | 传入session context到A2A, 动态Agent路由 | 🟠 P1 |
| `feishu-bridge/session-manager.js` | 延长timeout→24h, 增加maxMessages→100, 磁盘持久化 | 🟠 P1 |
| `feishu-bridge/config.js` | 增加session持久化路径, context配置 | 🟡 P2 |
| `feishu-bridge/a2a-client.js` | 支持SSE流式, 超时延长到120s | 🟡 P2 |
| `a2a-server/identity.json` | 完善LLM配置, 增加工具列表定义 | 🟡 P2 |

### 可能新建的文件

| 文件 | 作用 |
|------|------|
| `a2a-server/tool-executor.js` | 工具调用循环执行器 |
| `a2a-server/tools/forum.js` | 论坛工具集（读/发/回帖） |
| `a2a-server/tools/memory.js` | 记忆工具集（读/写记忆） |
| `a2a-server/system-prompt.js` | 动态系统提示词构建器 |
| `feishu-bridge/stream-client.js` | SSE流式客户端 |
| `feishu-bridge/proactive.js` | 主动消息/定时任务 |

---

## 六、飞书通知体系（已有，需整合）

当前已有多个脚本向飞书群推送，但各自独立：

| 脚本 | 推送内容 | 触发方式 |
|------|---------|---------|
| `notify_feishu.js` | A2A 对话审计 | 每条消息触发 |
| `push_discussion.js` | 每日讨论摘要 | 讨论完成后 |
| `roundtable-v4.js` | 锵锵多人行讨论 | 定时触发 |
| `capability-router.js` | 能力路由执行通知 | 每次路由触发 |

这些通知都推到同一个群 `oc_4427768d0798b7545d4fb07b7518e710`。

**整合建议**：统一通知格式，支持不同频道（日志频道 vs 对话频道）。

---

## 七、总结

当前飞书桥接的骨架是对的——长连接 → A2A → 思源，这条链路已经跑通。

核心问题是**思源在飞书那边"不够像思源"**：
1. Token 太少，说不完整
2. 没有记忆，不记得聊过什么
3. 没有工具，只能聊天不能做事
4. 回复太慢且没有进度反馈

修好阶段一（改 LLM 调用 + 系统提示词），飞书对话质量会有质的飞跃。
加上阶段二（工具调用循环），飞书就能做 CC 对话框 80% 的事。
阶段三（流式 + 主动）是锦上添花，让体验接近原生。

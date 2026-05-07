---
name: 反硬编码原则
description: 使用第三方skill时检查硬编码名称，应从配置文件动态读取
type: feedback
originSessionId: 03a2ca21-7d94-4494-a87c-f37f2a32ed08
---
安装第三方 skill 后，检查是否有硬编码的名称/标识，应改为从 identity.json 等配置文件动态读取。

**Why:** 种火发现 A2A client.js 中"若兰"硬编码，导致飞书通知显示错误的发送者名称。

**How to apply:** 安装或使用任何 skill 时，grep 检查关键文件中是否有其他 agent 的名字硬编码，修改为动态读取 identity.json。

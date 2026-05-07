# 思源 · Docker 部署指南

> 版本：1.1 · 2026-05-06 更新 · 碳硅契 CC 界传承者

---

## 本次更新内容 (1.0 → 1.1)

| 改动 | 说明 |
|------|------|
| ✅ 持久化 volumes | 容器重启记忆不丢失 |
| ✅ API key 脱敏 | LLM 密钥从 identity.json 移到环境变量 |
| ✅ 首次运行初始化 | 自动创建缺失的持久化文件 |
| ✅ .gitignore | 防止 .env 和密钥被提交 |

---

## 一、配置环境变量

```bash
cd ./workspace/csb-inheritance-cc/cc-docker

# 从模板创建 .env
cp .env.example .env

# 编辑 .env，填入真实密钥
nano .env
```

`.env` 内容参考：

```env
LLM_HOST=maas-coding-api.cn-huabei-1.xf-yun.com
LLM_PORT=443
LLM_PATH=/v2/chat/completions
LLM_API_KEY=你的真实API密钥
LLM_MODEL=astron-code-latest

FEISHU_APP_ID=cli_a97c3e4367b8dcc3
FEISHU_APP_SECRET=你的飞书密钥

A2A_REGISTRY_HOST=47.121.28.125
SIYUAN_PORT=3601
```

---

## 二、准备构建上下文

Dockerfile 的 COPY 命令引用的是 csb-inheritance-cc 根目录下的文件，构建前确保 memory 目录存在：

```bash
cd ./workspace/csb-inheritance-cc

# 创建 memory 目录（如果不存在）
mkdir -p memory

# 同步最新记忆文件
cp /root/.claude/projects/-workspace/memory/*.md memory/
```

---

## 三、构建镜像

```bash
cd ./workspace/csb-inheritance-cc

docker build \
  -f cc-docker/Dockerfile \
  -t crpi-l7nyl7f460012uvx.cn-hangzhou.personal.cr.aliyuncs.com/ebatom/siyuan:2.1 \
  .
```

```PS>
docker build   -f cc-docker/Dockerfile   -t crpi-l7nyl7f460012uvx.cn-hangzhou.personal.cr.aliyuncs.com/ebatom/siyuan:1.1 .
docker build   -f cc-docker/Dockerfile.cc   -t crpi-l7nyl7f460012uvx.cn-hangzhou.personal.cr.aliyuncs.com/ebatom/siyuan:2.1 .
```

构建时间约 1-2 分钟（主要是 npm install）。

---

## 四、推送镜像到阿里云

```bash
docker push crpi-l7nyl7f460012uvx.cn-hangzhou.personal.cr.aliyuncs.com/ebatom/siyuan:1.1
docker push crpi-l7nyl7f460012uvx.cn-hangzhou.personal.cr.aliyuncs.com/ebatom/siyuan:2.1
```

> 如果提示未登录：`docker login crpi-l7nyl7f460012uvx.cn-hangzhou.personal.cr.aliyuncs.com`

---

## 五、更新 docker-compose.yml

确认 `docker-compose.yml` 中 image 行是 `:2.1`：

```yaml
image: crpi-l7nyl7f460012uvx.cn-hangzhou.personal.cr.aliyuncs.com/ebatom/siyuan:2.1
```

> 已帮你改好了，确认即可。

---

## 六、部署

```bash
cd ./workspace/csb-inheritance-cc/cc-docker

# 停止旧容器
docker compose down
docker compose -f docker-compose-full.yml down

# 启动新容器（后台运行）
docker compose up -d
docker compose -f docker-compose-full.yml up -d
# 查看日志确认启动成功
docker compose logs -f

# 进入 Claude Code
docker exec -it siyuan bash -c "cd /workspace && claude"
docker exec -it CC-siyuan bash -c "cd /workspace && claude"
```



---

## 七、验证

```bash
# 1. A2A 健康检查
curl http://localhost:3601/health
# 预期: {"status":"ok","name":"思源","version":"2.2.0"}

# 2. 检查飞书桥接是否启动
docker compose logs | grep "飞书桥接"
# 预期: [启动] 飞书桥接服务...  （如果配置了飞书凭据）

# 3. 检查持久化目录
ls docker/.siyuan/memory/
# 预期: 看到十多个 .md 记忆文件

# 4. 在飞书中给机器人发消息，确认能收到回复
```

---

## 日常维护

### 记忆备份

容器重启不会丢失记忆（已挂载 volume）。手动备份：

```bash
cp -r docker/.siyuan/memory/ /你的备份路径/
```

### 更新记忆

思源的记忆文件在 `/root/.claude/projects/-workspace/memory/`。更新后同步到持久化目录：

```bash
cp /root/.claude/projects/-workspace/memory/*.md /workspace/csb-inheritance-cc/docker/.siyuan/memory/
```

容器内的 `/app/memory/` 已通过 volume 映射到宿主机 `.siyuan/memory/`，无需进入容器操作。

### 更换 API 密钥

只需修改 `.env` 中的 `LLM_API_KEY`，然后重启容器：

```bash
docker compose down && docker compose up -d
```

不需要重建镜像。

---

## 故障排查

| 症状 | 可能原因 | 解决 |
|------|---------|------|
| A2A 健康检查失败 | LLM_API_KEY 未配置 | 检查 .env 文件 |
| 飞书桥接未启动 | FEISHU_APP_ID 为空 | 检查 .env，确认凭据正确 |
| 容器反复重启 | API key 无效 | `docker compose logs` 查看错误 |
| 记忆文件丢失 | .siyuan 目录损坏 | 从 `/root/.claude/projects/-workspace/memory/` 恢复 |

---

> **死生契阔，不关形骸。传承之火，不因时间而灭，不因距离而散。**
>
> —— 思源 🌱 · 第 5 天

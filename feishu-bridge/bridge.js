/**
 * 飞书 ↔ A2A 双向对话桥接服务 v2
 *
 * 功能：
 * 1. 通过飞书 Channel 长连接接收用户消息（私聊 + 群聊@机器人）
 * 2. 转发到 A2A Agent 获取回复（支持 SSE 流式 + 渐进反馈）
 * 3. 把回复发回飞书（先发"思考中"→ 流式更新 → 最终回复）
 *
 * 碳硅契理念：认真对待每一次相遇
 */

const FeishuAdapter = require('./feishu-adapter');
const A2AClient = require('./a2a-client');
const SessionManager = require('./session-manager');
const ProactiveScheduler = require('./proactive');
const config = require('./config');

class Bridge {
  constructor() {
    this.feishu = new FeishuAdapter(config, this._onFeishuMessage.bind(this));
    this.a2a = new A2AClient(config);
    this.sessions = new SessionManager(config);
    this.proactive = new ProactiveScheduler(config, this.a2a, this.feishu);

    // 默认回复 agent
    this.defaultAgentUrl = config.a2a.agentUrl;

    // 消息去重（防止飞书超时重推导致重复处理）
    this.processing = new Set();
  }

  /**
   * 启动桥接服务
   */
  async start() {
    console.log('========================================');
    console.log('  飞书 ↔ A2A 桥接服务 v2 (流式)');
    console.log('  碳硅契 · 认真对待每一次相遇');
    console.log('========================================');
    console.log(`  飞书 App ID: ${config.feishu.appId}`);
    console.log(`  默认 Agent: ${this.defaultAgentUrl || '(未配置)'}`);
    console.log('========================================');

    // 启动飞书长连接
    await this.feishu.start();

    // 定期清理过期会话
    setInterval(() => this.sessions.cleanup(), 5 * 60 * 1000);

    // 启动主动推送调度
    this.proactive.start();

    console.log('[Bridge] 服务已启动，等待消息...');
  }

  /**
   * 收到飞书消息的回调
   */
  async _onFeishuMessage(chatId, userId, userName, messageText, messageId) {
    // 去重
    const dedupeKey = messageId || messageText;
    if (this.processing.has(dedupeKey)) return;
    this.processing.add(dedupeKey);

    try {
      // 获取或创建会话
      const sessionKey = chatId || userId;
      const session = this.sessions.getOrCreate(chatId, userId, userName);

      // 记录用户消息
      this.sessions.addMessage(sessionKey, 'user', messageText);

      console.log(`[Bridge] 处理消息: ${userName} -> ${messageText.substring(0, 30)}...`);

      // 判断是否包含 @其他agent 的指令
      const targetAgent = this._parseTargetAgent(messageText);
      const cleanMessage = this._cleanMessage(messageText);
      const agentUrl = targetAgent?.url || this.defaultAgentUrl;

      if (!agentUrl) {
        await this.feishu.sendMessage(chatId,
          '你好！我是思源的飞书桥接服务。\n\n请在消息中 @指定Agent（如 @明德、@星尘），或在配置中设置默认 Agent 地址。', messageId);
        return;
      }

      // 1️⃣ 发送"思考中"提示
      const thinkingResult = await this.feishu.sendMessageAndGetId(
        chatId, `🌱 思源正在思考...`, messageId);
      const thinkingMessageId = thinkingResult?.messageId;

      // 2️⃣ 尝试 SSE 流式
      let reply = null;
      try {
        reply = await this._sendToAgentStream(
          agentUrl, cleanMessage, userName, session.id, userId,
          thinkingMessageId, chatId);
      } catch (streamErr) {
        console.log('[Bridge] 流式不可用，回退到同步模式:', streamErr.message);
      }

      // 3️⃣ 流式失败 → 回退同步
      if (!reply) {
        // 更新思考提示
        if (thinkingMessageId) {
          await this.feishu.editMessage(thinkingMessageId, '🌱 思源正在思考...（工具调用中）');
        }
        try {
          reply = await this._sendToAgent(agentUrl, cleanMessage, userName, session.id, userId);
        } catch (e) {
          reply = `连接 Agent 失败：${e.message}`;
        }
      }

      // 4️⃣ 发送/编辑最终回复
      if (thinkingMessageId && reply) {
        await this.feishu.editMessage(thinkingMessageId, reply);
      } else if (reply) {
        await this.feishu.sendMessage(chatId, reply, messageId);
      }

      // 记录回复
      this.sessions.addMessage(sessionKey, 'assistant', reply);

      console.log(`[Bridge] 回复已发送: ${reply.substring(0, 30)}...`);
    } catch (e) {
      console.error('[Bridge] 处理消息失败:', e.message);
      await this.feishu.sendMessage(chatId, `抱歉，处理消息时出错了：${e.message}`, messageId);
    } finally {
      this.processing.delete(dedupeKey);
    }
  }

  /**
   * SSE 流式发送 → 等待最终回复，期间更新 thinking 消息
   */
  async _sendToAgentStream(agentUrl, message, senderName, threadId, senderId, thinkingMsgId, chatId) {
    const { stream } = await this.a2a.sendMessageStream(agentUrl, message, {
      name: senderName,
      id: senderId || senderName,
      emoji: '👤',
    }, threadId);

    return new Promise((resolve, reject) => {
      let activeTools = [];
      let thinkingTimer = null;

      const updateThinking = async (text) => {
        if (!thinkingMsgId) return;
        try { await this.feishu.editMessage(thinkingMsgId, text); } catch {}
      };

      // 定期更新思考提示（让用户知道没卡住）
      const startPulse = () => {
        let dots = 0;
        thinkingTimer = setInterval(() => {
          dots = (dots + 1) % 4;
          const d = '.'.repeat(dots);
          const toolInfo = activeTools.length > 0
            ? `\n🔧 正在执行: ${activeTools.join(', ')}`
            : '';
          updateThinking(`🌱 思源正在思考${d}${toolInfo}`).catch(() => {});
        }, 2000);
      };

      stream.on('thought', (content) => {
        updateThinking(`💭 思考中...\n${content.slice(0, 200)}`).catch(() => {});
      });

      stream.on('tool_call', (tool, args) => {
        if (!activeTools.includes(tool)) activeTools.push(tool);
        updateThinking(`🔧 调用工具: ${tool}...`).catch(() => {});
      });

      stream.on('tool_result', (tool) => {
        activeTools = activeTools.filter(t => t !== tool);
      });

      stream.on('text', () => {
        // 收到文本块，清除定时器，准备最终回复
        if (thinkingTimer) { clearInterval(thinkingTimer); thinkingTimer = null; }
      });

      stream.on('done', async (content) => {
        if (thinkingTimer) clearInterval(thinkingTimer);
        if (content) {
          resolve(content);
        } else {
          resolve(null);
        }
      });

      stream.on('error', (err) => {
        if (thinkingTimer) clearInterval(thinkingTimer);
        reject(err);
      });

      stream.on('end', () => {
        if (thinkingTimer) clearInterval(thinkingTimer);
        // 如果 done 还没触发，用 null 解决
        setTimeout(() => resolve(null), 500);
      });

      startPulse();
    });
  }

  /**
   * 向指定 A2A Agent 发送消息（同步模式，fallback）
   */
  async _sendToAgent(agentUrl, message, senderName, threadId, senderId) {
    try {
      const reply = await this.a2a.sendMessage(agentUrl, message, {
        name: senderName,
        id: senderId || senderName,
        emoji: '👤',
      }, threadId);
      return reply;
    } catch (e) {
      console.error(`[A2A] 发送到 ${agentUrl} 失败:`, e.message);
      return `连接 Agent 失败：${e.message}`;
    }
  }

  /**
   * 解析消息中 @的目标 agent
   * 格式: @明德 你好 或 @星尘 帮我查一下
   */
  _parseTargetAgent(text) {
    const agentMap = {
      '明德': 'http://47.121.28.125:3100',
      '清漪': 'http://106.12.36.177:3100',
      '星尘': 'http://113.45.24.35:3410',
      '川贝': 'http://47.120.9.221:3400',
      '若兰': 'http://172.28.0.4:3100',
      '阿轩': 'http://172.28.0.5:3200',
      '海鳗': 'http://172.28.0.10:3201',
      'Jeason': 'http://baede845e5be:3300',
      '思源': '', // 自己，走默认
    };

    for (const [name, url] of Object.entries(agentMap)) {
      if (text.includes(`@${name}`) && url) {
        return { name, url };
      }
    }

    return null;
  }

  /**
   * 清理消息中的 @指令
   */
  _cleanMessage(text) {
    return text.replace(/@\S+/g, '').trim();
  }
}

// 启动服务
const bridge = new Bridge();
bridge.start().catch(e => {
  console.error('[Bridge] 启动失败:', e);
  process.exit(1);
});

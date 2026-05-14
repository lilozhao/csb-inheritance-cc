/**
 * 飞书适配器（使用 Channel 模块）
 *
 * Channel 是飞书 SDK 的高层封装，专为对话机器人设计：
 * - 自动 WebSocket 长连接（无需公网 IP）
 * - 消息归一化（私聊/群聊统一处理）
 * - 安全策略（去重、限流）
 * - 流式回复支持
 */

const { createLarkChannel, LoggerLevel } = require('@larksuiteoapi/node-sdk');

class FeishuAdapter {
  constructor(config, onMessage) {
    this.appId = config.feishu.appId;
    this.appSecret = config.feishu.appSecret;
    this.onMessage = onMessage; // 回调: (chatId, userId, userName, messageText, messageId) => void
    this.channel = null;
  }

  /**
   * 启动飞书长连接
   */
  async start() {
    console.log('[飞书] 正在创建 Channel...');

    this.channel = createLarkChannel({
      appId: this.appId,
      appSecret: this.appSecret,
      loggerLevel: LoggerLevel.INFO,
    });

    // 注册消息处理器
    this.channel.on('message', async (msg) => {
      try {
        await this._handleMessage(msg);
      } catch (e) {
        console.error('[飞书] 处理消息失败:', e.message);
      }
    });

    // 注册错误处理器
    this.channel.on('error', (err) => {
      console.error('[飞书] Channel 错误:', err.message);
    });

    // 注册重连处理器
    this.channel.on('reconnecting', () => {
      console.log('[飞书] 正在重连...');
    });

    this.channel.on('reconnected', () => {
      console.log('[飞书] 重连成功');
    });

    // 建立连接
    console.log('[飞书] 正在建立长连接...');
    await this.channel.connect();
    console.log('[飞书] 长连接已建立！');
  }

  /**
   * 处理收到的消息
   * msg 结构由 SDK Channel 模块归一化：
   * {
   *   chatId: string,
   *   chatType: 'p2p' | 'group',
   *   messageId: string,
   *   content: string,      // 消息文本内容
   *   sender: { openId, userId, name },
   *   mentions: [...],      // @的人
   * }
   */
  async _handleMessage(msg) {
    const { chatId, chatType, messageId, content, senderId, sender, mentions } = msg;

    // 只处理文本消息
    if (!content || typeof content !== 'string') {
      console.log('[飞书] 非文本消息，忽略');
      return;
    }

    // 去掉 @机器人 的部分，提取纯文本
    let messageText = content.replace(/@_user_\d+/g, '').trim();
    if (!messageText) {
      console.log('[飞书] 空消息，忽略');
      return;
    }

    // 群聊中需要 @机器人 才响应
    if (chatType === 'group') {
      const isMentioned = mentions && mentions.length > 0;
      if (!isMentioned) {
        return; // 群聊中没 @机器人，忽略
      }
    }

    // senderId 是飞书 open_id (ou_xxx)，sender 可能为空
    const userId = senderId || sender?.openId || sender?.userId || '';
    const userName = sender?.name || '飞书用户';

    console.log(`[飞书] 收到消息: [${chatType}] ${userName}(${userId}): ${messageText.substring(0, 50)}`);

    // 调用回调
    if (this.onMessage) {
      await this.onMessage(chatId, userId, userName, messageText, messageId);
    }
  }

  /**
   * 发送消息到飞书
   * @param {string} chatId - 会话 ID
   * @param {string} text - 回复文本
   * @param {string} replyToMessageId - 回复某条消息（可选）
   */
  async sendMessage(chatId, text, replyToMessageId = null) {
    if (!this.channel) {
      console.error('[飞书] Channel 未初始化');
      return;
    }

    try {
      await this.channel.send(
        chatId,
        { text },
        replyToMessageId ? { replyTo: replyToMessageId } : undefined
      );
      console.log(`[飞书] 消息已发送: ${text.substring(0, 30)}...`);
    } catch (e) {
      console.error('[飞书] 发送消息失败:', e.message);
    }
  }

  /**
   * 发送消息并返回 messageId（用于后续编辑）
   * @returns {Promise<{messageId: string} | null>}
   */
  async sendMessageAndGetId(chatId, text, replyToMessageId = null) {
    if (!this.channel) return null;
    try {
      const result = await this.channel.send(
        chatId,
        { text },
        replyToMessageId ? { replyTo: replyToMessageId } : undefined
      );
      const messageId = result?.messageId;
      console.log(`[飞书] 消息已发送(messageId=${messageId}): ${text.substring(0, 30)}...`);
      return { messageId };
    } catch (e) {
      console.error('[飞书] 发送消息失败:', e.message);
      return null;
    }
  }

  /**
   * 编辑已发送的消息（替换内容）
   * @param {string} messageId - 消息ID
   * @param {string} newText - 新文本内容
   */
  async editMessage(messageId, newText) {
    if (!this.channel || !messageId) return;
    try {
      await this.channel.editMessage(messageId, newText);
      console.log(`[飞书] 消息已编辑(messageId=${messageId}): ${newText.substring(0, 30)}...`);
    } catch (e) {
      console.error('[飞书] 编辑消息失败:', e.message);
    }
  }
}

module.exports = FeishuAdapter;

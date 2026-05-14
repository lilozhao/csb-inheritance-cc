/**
 * 会话管理器
 * 维护飞书用户 ↔ A2A 对话的映射关系
 */

const crypto = require('crypto');

class SessionManager {
  constructor(config) {
    this.timeout = config.session?.timeout || 24 * 60 * 60 * 1000;  // 24小时
    this.maxMessages = config.session?.maxMessages || 100;           // 100条
    // key: feishu chatId (或 userId for 私聊), value: session
    this.sessions = new Map();
  }

  /**
   * 获取或创建会话
   * @param {string} chatId - 飞书会话 ID
   * @param {string} userId - 飞书用户 ID
   * @param {string} userName - 用户名
   */
  getOrCreate(chatId, userId, userName) {
    const key = chatId || userId;
    let session = this.sessions.get(key);

    if (!session || this._isExpired(session)) {
      session = {
        id: `thread_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
        chatId,
        userId,
        userName,
        messages: [],
        createdAt: new Date(),
        lastActiveAt: new Date(),
      };
      this.sessions.set(key, session);
      console.log(`[Session] 新建会话: ${key} -> ${session.id}`);
    } else {
      session.lastActiveAt = new Date();
    }

    return session;
  }

  /**
   * 添加消息到会话
   */
  addMessage(sessionKey, role, content) {
    const session = this.sessions.get(sessionKey);
    if (!session) return;

    session.messages.push({
      role,
      content,
      timestamp: new Date().toISOString(),
    });

    // 超过最大消息数时裁剪
    if (session.messages.length > this.maxMessages) {
      session.messages = session.messages.slice(-this.maxMessages);
    }

    session.lastActiveAt = new Date();
  }

  /**
   * 获取会话上下文（用于构建 A2A 消息）
   */
  getContext(sessionKey) {
    const session = this.sessions.get(sessionKey);
    if (!session) return [];

    return session.messages.map(m => ({
      role: m.role,
      parts: [{ text: m.content }],
    }));
  }

  _isExpired(session) {
    return Date.now() - session.lastActiveAt.getTime() > this.timeout;
  }

  /**
   * 清理过期会话
   */
  cleanup() {
    const now = Date.now();
    for (const [key, session] of this.sessions) {
      if (now - session.lastActiveAt.getTime() > this.timeout) {
        this.sessions.delete(key);
        console.log(`[Session] 清理过期会话: ${key}`);
      }
    }
  }
}

module.exports = SessionManager;

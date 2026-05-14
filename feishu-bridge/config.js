require('dotenv').config();

module.exports = {
  // 飞书应用配置
  feishu: {
    appId: process.env.FEISHU_APP_ID || '',
    appSecret: process.env.FEISHU_APP_SECRET || '',
  },

  // A2A Agent 配置
  a2a: {
    // 默认 Agent 地址（所有消息默认发到这里）
    agentUrl: process.env.A2A_AGENT_URL || '',
    agentName: '思源',
    agentEmoji: '🌱',
  },

  // 会话管理
  session: {
    timeout: 24 * 60 * 60 * 1000, // 24 小时超时
    maxMessages: 100,              // 最大上下文消息数
  },

  // 日志
  log: {
    level: process.env.LOG_LEVEL || 'info',
  },

  // 主动推送配置
  proactive: {
    // 接收日报/告警的飞书 chatId（可以是群聊或用户 openId）
    targetChatId: process.env.PROACTIVE_CHAT_ID || '',
    // 早安问候时间 (HH:MM, 本地时间)，为空则不发送
    morningGreeting: process.env.MORNING_GREETING_TIME || '',
    // 日报时间 (HH:MM)，为空则不发送
    dailyDigest: process.env.DAILY_DIGEST_TIME || '20:00',
    // 健康检查间隔（分钟），0 表示不启用
    healthCheckInterval: parseInt(process.env.HEALTH_CHECK_MIN || '60'),
  },
};

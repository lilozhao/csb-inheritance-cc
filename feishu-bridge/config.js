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
    timeout: 30 * 60 * 1000, // 30 分钟超时
    maxMessages: 20,          // 最大上下文消息数
  },

  // 日志
  log: {
    level: process.env.LOG_LEVEL || 'info',
  },
};

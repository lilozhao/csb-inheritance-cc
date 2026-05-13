/**
 * A2A 客户端
 * 向 A2A Agent 发送 JSON-RPC 消息并获取回复
 */

const http = require('http');
const https = require('https');

class A2AClient {
  constructor(config) {
    this.agentUrl = config.a2a?.agentUrl || '';
    this.agentName = config.a2a?.agentName || '思源';
    this.agentEmoji = config.a2a?.agentEmoji || '🌱';
  }

  /**
   * 向 A2A Agent 发送消息
   * @param {string} agentUrl - Agent 地址 (http://host:port)
   * @param {string} messageText - 消息内容
   * @param {object} sender - 发送者信息 { name, emoji }
   * @param {string} threadId - 会话线程 ID
   * @returns {Promise<string>} 回复文本
   */
  async sendMessage(agentUrl, messageText, sender = {}, threadId = null) {
    return new Promise((resolve, reject) => {
      const url = new URL('/a2a/json-rpc', agentUrl);
      const client = url.protocol === 'https:' ? https : http;

      const params = {
        message: {
          role: 'user',
          parts: [{ text: messageText }],
        },
        sender: {
          id: sender.id || sender.name || '未知',
          name: sender.name || '飞书用户',
          emoji: sender.emoji || '👤',
        },
      };

      if (threadId) {
        params.thread_id = threadId;
      }

      const body = JSON.stringify({
        jsonrpc: '2.0',
        method: 'message/send',
        id: Date.now(),
        params,
      });

      const options = {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
        timeout: 30000,
      };

      const req = client.request(options, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            const response = JSON.parse(data);
            if (response.result?.task?.artifacts?.[0]?.parts?.[0]?.text) {
              resolve(response.result.task.artifacts[0].parts[0].text);
            } else if (response.result?.task?.history) {
              // 从历史中找到 agent 的最后一条回复
              const history = response.result.task.history;
              const agentMsg = [...history].reverse().find(m => m.role === 'ROLE_AGENT' && m.parts?.[0]?.text);
              if (agentMsg) {
                resolve(agentMsg.parts[0].text);
              } else {
                resolve('收到消息，但暂时无法生成回复。');
              }
            } else if (response.error) {
              reject(new Error(`A2A Error: ${response.error.message}`));
            } else {
              resolve('收到消息，但暂时无法生成回复。');
            }
          } catch (e) {
            reject(new Error(`解析 A2A 响应失败: ${e.message}`));
          }
        });
      });

      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy();
        reject(new Error('A2A 请求超时'));
      });

      req.write(body);
      req.end();
    });
  }

  /**
   * 注册自身到 A2A 注册中心
   */
  async registerToRegistry(registryUrl, selfInfo) {
    return new Promise((resolve, reject) => {
      const url = new URL('/register', registryUrl);
      const body = JSON.stringify(selfInfo);

      const req = http.request({
        hostname: url.hostname,
        port: url.port,
        path: url.pathname,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
      }, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try { resolve(JSON.parse(data)); } catch { resolve(data); }
        });
      });

      req.on('error', reject);
      req.write(body);
      req.end();
    });
  }
}

module.exports = A2AClient;

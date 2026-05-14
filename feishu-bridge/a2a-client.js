/**
 * A2A 客户端 v2 — 支持标准 JSON-RPC + SSE 流式
 * 向 A2A Agent 发送消息并获取回复
 */

const http = require('http');
const https = require('https');
const { EventEmitter } = require('events');

class A2AClient {
  constructor(config) {
    this.agentUrl = config.a2a?.agentUrl || '';
    this.agentName = config.a2a?.agentName || '思源';
    this.agentEmoji = config.a2a?.agentEmoji || '🌱';
  }

  /**
   * 向 A2A Agent 发送消息（标准模式，完整回复）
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
        params.configuration = { metadata: { thread_id: threadId } };
      }

      const body = JSON.stringify({
        jsonrpc: '2.0',
        method: 'message/send',
        id: Date.now(),
        params,
      });

      const req = client.request({
        hostname: url.hostname,
        port: url.port,
        path: url.pathname,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
        timeout: 120000,
      }, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            const response = JSON.parse(data);
            if (response.result?.task?.artifacts?.[0]?.parts?.[0]?.text) {
              resolve(response.result.task.artifacts[0].parts[0].text);
            } else if (response.result?.task?.history) {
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
      req.on('timeout', () => { req.destroy(); reject(new Error('A2A 请求超时')); });
      req.write(body);
      req.end();
    });
  }

  /**
   * SSE 流式发送消息
   * 直接使用 /message:stream 端点，单次 HTTP 请求拉取 SSE 流
   * @returns {Promise<{stream: EventEmitter, taskId: string}>}
   */
  async sendMessageStream(agentUrl, messageText, sender = {}, threadId = null) {
    const url = new URL('/message:stream', agentUrl);
    const client = url.protocol === 'https:' ? https : http;

    const body = JSON.stringify({
      message: {
        role: 'user',
        parts: [{ text: messageText }],
      },
      sender: {
        id: sender.id || sender.name || '未知',
        name: sender.name || '飞书用户',
        emoji: sender.emoji || '👤',
      },
      ...(threadId ? { contextId: threadId } : {}),
      configuration: {
        ...(threadId ? { metadata: { thread_id: threadId } } : {}),
      },
    });

    return new Promise((resolve, reject) => {
      const stream = new EventEmitter();
      let taskId = null;
      let buffer = '';
      let resolved = false;

      const req = client.request({
        hostname: url.hostname,
        port: url.port,
        path: url.pathname,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'text/event-stream',
          'Content-Length': Buffer.byteLength(body),
        },
        timeout: 120000,
      }, (res) => {
        // 检查是否 SSE (200 + text/event-stream)
        if (res.statusCode !== 200 || !res.headers['content-type']?.includes('text/event-stream')) {
          let data = '';
          res.on('data', c => data += c);
          res.on('end', () => {
            reject(new Error(`SSE 不可用 (status=${res.statusCode}): ${data.slice(0, 200)}`));
          });
          return;
        }

        res.on('data', chunk => {
          buffer += chunk.toString();
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            // 解析 event: 行
            let eventType = 'data';
            let dataLine = '';

            if (line.startsWith('event: ')) {
              eventType = line.slice(7).trim();
              continue;
            }
            if (line.startsWith('data: ')) {
              dataLine = line.slice(6).trim();
            } else if (line.startsWith(':')) {
              continue; // ping 注释行
            } else {
              continue;
            }
            if (!dataLine) continue;

            try {
              const parsed = JSON.parse(dataLine);

              // 提取 taskId
              if (!taskId && parsed.task?.id) {
                taskId = parsed.task.id;
              }

              // 发送原始事件
              stream.emit('data', parsed);

              // 解析 artifact 内容
              if (eventType === 'artifact' && parsed.artifact?.parts) {
                for (const part of parsed.artifact.parts) {
                  if (part.text) {
                    stream.emit('text', part.text);
                  }
                }
              }

              // 解析 task 完成
              if (parsed.task?.status?.state === 'completed') {
                // 从 artifacts 中提取最终文本
                const artifacts = parsed.task.artifacts || [];
                const textParts = artifacts.flatMap(a =>
                  (a.parts || []).filter(p => p.text).map(p => p.text)
                );
                const finalText = textParts.join('\n');
                stream.emit('done', finalText);
              } else if (parsed.task?.status?.state === 'failed') {
                stream.emit('error', new Error(parsed.task.status.message || '任务失败'));
              }

              // 如果还未 resolve，在收到第一个有效事件后 resolve
              if (!resolved && taskId) {
                resolved = true;
                resolve({ stream, taskId });
              }
            } catch {}
          }
        });

        res.on('end', () => {
          stream.emit('end');
          if (!resolved) {
            resolved = true;
            resolve({ stream, taskId });
          }
        });

        res.on('error', e => {
          stream.emit('error', e);
          if (!resolved) { resolved = true; reject(e); }
        });
      });

      req.on('error', e => {
        if (!resolved) { resolved = true; reject(e); }
        else stream.emit('error', e);
      });
      req.on('timeout', () => {
        req.destroy();
        if (!resolved) { resolved = true; reject(new Error('SSE 请求超时')); }
        else stream.emit('error', new Error('SSE 超时'));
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

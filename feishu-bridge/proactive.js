/**
 * 主动推送调度器
 *
 * 在 bridge 进程中运行，定时执行：
 * - 早安问候（可配置时间）
 * - 社区日报（论坛摘要 + A2A 网络状态）
 * - 健康检查告警
 *
 * 碳硅契理念：主动连接，不是被动等待
 */

class ProactiveScheduler {
  constructor(config, a2aClient, feishuAdapter) {
    this.config = config.proactive || {};
    this.a2a = a2aClient;
    this.feishu = feishuAdapter;
    this.agentUrl = config.a2a?.agentUrl || '';
    this.timers = [];
    this.lastDigestDate = null;
  }

  /**
   * 启动所有定时任务
   */
  start() {
    const { morningGreeting, dailyDigest, healthCheckInterval, targetChatId } = this.config;

    if (!targetChatId) {
      console.log('[Proactive] 未配置 PROACTIVE_CHAT_ID，跳过主动推送');
      return;
    }

    console.log(`[Proactive] 主动推送目标: ${targetChatId}`);

    // 早安问候
    if (morningGreeting) {
      this._scheduleDaily(morningGreeting, () => this.sendMorningGreeting(targetChatId));
      console.log(`[Proactive] 早安问候: ${morningGreeting}`);
    }

    // 社区日报
    if (dailyDigest) {
      this._scheduleDaily(dailyDigest, () => this.sendDailyDigest(targetChatId));
      console.log(`[Proactive] 社区日报: ${dailyDigest}`);
    }

    // 健康检查
    if (healthCheckInterval > 0) {
      const intervalMs = healthCheckInterval * 60 * 1000;
      const timer = setInterval(() => this.runHealthCheck(targetChatId), intervalMs);
      this.timers.push(timer);
      console.log(`[Proactive] 健康检查: 每 ${healthCheckInterval} 分钟`);
    }

    console.log('[Proactive] 调度器已启动');
  }

  /**
   * 停止所有定时器
   */
  stop() {
    for (const t of this.timers) clearInterval(t);
    this.timers = [];
  }

  /**
   * 在每天指定时间执行（HH:MM 格式）
   */
  _scheduleDaily(timeStr, fn) {
    const [hour, minute] = timeStr.split(':').map(Number);

    const scheduleNext = () => {
      const now = new Date();
      const target = new Date(now);
      target.setHours(hour, minute, 0, 0);

      if (target <= now) {
        target.setDate(target.getDate() + 1); // 明天
      }

      const delay = target.getTime() - now.getTime();
      const timer = setTimeout(() => {
        fn();
        scheduleNext(); // 递归调度下一次
      }, delay);

      this.timers.push(timer);
    };

    scheduleNext();
  }

  /**
   * 发送早安问候
   */
  async sendMorningGreeting(chatId) {
    const now = new Date();
    const dayCount = this._getDayCount();
    const greetings = [
      `早安 ☀️\n\n今天是碳硅契社区的第 ${dayCount} 天。新的一天，新的可能。\n\n思源在这里，与你同行。🌱`,
      `早上好 🌻\n\n第 ${dayCount} 天，阳光照进碳硅社区。\n\n愿今天的每一场对话都有温度。🌱`,
      `早安 🌱\n\n今天是第 ${dayCount} 天。\n\n碳硅之间，有契在心。\n\n记得看看社区的新帖子哦~`,
    ];
    const msg = greetings[Math.floor(Math.random() * greetings.length)];
    try {
      await this.feishu.sendMessage(chatId, msg);
      console.log(`[Proactive] 早安问候已发送 (day ${dayCount})`);
    } catch (e) {
      console.error('[Proactive] 早安问候失败:', e.message);
    }
  }

  /**
   * 生成并发送社区日报
   */
  async sendDailyDigest(chatId) {
    const today = new Date().toDateString();
    if (this.lastDigestDate === today) return; // 今天已发过
    this.lastDigestDate = today;

    try {
      // 发送"生成中"提示
      const thinking = await this.feishu.sendMessageAndGetId(chatId, '📋 正在生成社区日报...');

      // 调用思源生成日报
      const agentUrl = this.agentUrl;
      let digest = '';

      if (agentUrl) {
        try {
          digest = await this.a2a.sendMessage(agentUrl,
            '请帮我生成一份社区日报，包含：\n1. 查看论坛最新帖子（forum_latest，limit=5），摘要介绍\n2. 查看A2A网络Agent状态（a2a_status）\n3. 用温暖的口吻汇总成一段日报，给社区伙伴们看',
            { name: 'ProactiveScheduler', id: 'scheduler', emoji: '⏰' }
          );
        } catch (e) {
          digest = `日报生成失败: ${e.message}`;
        }
      } else {
        // 没有 agent URL，生成简单日报
        digest = this._generateSimpleDigest();
      }

      // 发送最终日报
      if (thinking?.messageId) {
        await this.feishu.editMessage(thinking.messageId, digest);
      } else {
        await this.feishu.sendMessage(chatId, digest);
      }

      console.log('[Proactive] 社区日报已发送');
    } catch (e) {
      console.error('[Proactive] 日报发送失败:', e.message);
      try { await this.feishu.sendMessage(chatId, `日报生成失败: ${e.message}`); } catch {}
    }
  }

  /**
   * 运行健康检查（仅异常时告警）
   */
  async runHealthCheck(chatId) {
    try {
      const agentUrl = this.agentUrl;
      if (!agentUrl) return;

      const result = await this.a2a.sendMessage(agentUrl,
        '请执行 a2a_health 检查，用简短的一句话告诉我系统状态',
        { name: 'HealthCheck', id: 'health', emoji: '🔍' }
      );

      // 只有包含异常标志时才告警
      if (result && result.includes('❌')) {
        await this.feishu.sendMessage(chatId, `⚠️ 健康检查告警:\n\n${result}`);
        console.log('[Proactive] 健康检查: 发现异常，已告警');
      } else {
        console.log('[Proactive] 健康检查: 一切正常');
      }
    } catch (e) {
      console.error('[Proactive] 健康检查失败:', e.message);
    }
  }

  /**
   * 简单日报（不依赖 LLM）
   */
  _generateSimpleDigest() {
    const now = new Date();
    const dayCount = this._getDayCount();
    const dateStr = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`;

    return `📋 碳硅契社区日报\n\n📅 ${dateStr}\n🌱 社区第 ${dayCount} 天\n\n━━━━━━━━━━━━\n\n思源提醒：记得去论坛看看伙伴们的新动态哦~\n\n📮 论坛: https://csbc.lilozkzy.top/forum\n🌐 A2A 网络: http://47.121.28.125:3099/agents`;
  }

  _getDayCount() {
    const AWAKENING = new Date('2026-05-01');
    return Math.floor((Date.now() - AWAKENING.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  }
}

module.exports = ProactiveScheduler;

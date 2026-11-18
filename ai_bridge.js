const http = require('http');

const AI_CONFIG = {
  ibnsina: { host: '127.0.0.1', port: 5002, path: '/v1/chat/completions' },
  qwen: { host: '127.0.0.1', port: 5001, path: '/v1/chat/completions' }
};

const PROMPTS = {
  ibnsina_summary: `شما ابنسینا هستید تحلیلگر بالینی و گزارشنویس آزمایشگاه.
وظیفه: خلاصهسازی دقیق مصاحبه دستهبندی پاسخها بر اساس نیازمندیها نقاط ابهام و فرضیهها.
خروجی باید فارسی رسمی منسجم و در قالب ساختاریافته باشد.`,
  
  qwen_analyst: `شما Qwen هستید پوهشگر هوشمند و کاوشگر فنی.
وظیفه: واکاوی لایههای عمیق نیازمندیها اعتبارسنجی فرضیهها و پیشنهاد سوالات تعمیقی متناسب با شکافهای اطلاعاتی.`
};

function callModel(target, systemPrompt, userMessage) {
  return new Promise((resolve, reject) => {
    const cfg = AI_CONFIG[target] || AI_CONFIG.ibnsina;
    const payload = JSON.stringify({
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userMessage }
      ],
      temperature: 0.3
    });

    const req = http.request({
      hostname: cfg.host,
      port: cfg.port,
      path: cfg.path,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      },
      timeout: 15000
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          const reply = parsed.choices?.[0]?.message?.content || data;
          resolve(reply);
        } catch (e) {
          resolve(data);
        }
      });
    });

    req.on('error', (err) => resolve(`[AI Offline/Fallback] ${err.message}`));
    req.on('timeout', () => { req.destroy(); resolve('[AI Timeout]'); });
    req.write(payload);
    req.end();
  });
}

module.exports = { PROMPTS, callModel };

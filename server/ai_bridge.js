const http = require("http");

function callLLM(port, systemPrompt, userPrompt) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({
      model: "local-model",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt }
      ],
      temperature: 0.3
    });

    const req = http.request({
      hostname: "127.0.0.1",
      port: port,
      path: "/v1/chat/completions",
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Length": Buffer.byteLength(payload)
      }
    }, (res) => {
      let body = "";
      res.on("data", (chunk) => body += chunk);
      res.on("end", () => {
        try {
          const parsed = JSON.parse(body);
          if (parsed.choices && parsed.choices[0] && parsed.choices[0].message) {
            resolve(parsed.choices[0].message.content);
          } else if (parsed.response) {
            resolve(parsed.response);
          } else {
            resolve(body);
          }
        } catch (e) {
          resolve(body);
        }
      });
    });

    req.on("error", (err) => {
      reject(err);
    });

    req.write(payload);
    req.end();
  });
}

async function summarize(answers) {
  const systemPrompt = "تو یک دستیار هوشمند خلاصه‌ساز هستی. پاسخ‌های مصاحبه را بررسی کن و یک خلاصه حرفه‌ای، جامع و ساختاریافته به زبان فارسی بنویس.";
  const userPrompt = typeof answers === 'string' ? answers : JSON.stringify(answers, null, 2);
  return await callLLM(5002, systemPrompt, userPrompt);
}

async function analyze(answers) {
  const systemPrompt = "تو یک تحلیل‌گر داده‌های آزمایشگاهی هستی. داده‌های مصاحبه را تحلیل کن و یک خروجی تحلیل ساختاریافته به زبان فارسی ارائه بده.";
  const userPrompt = typeof answers === 'string' ? answers : JSON.stringify(answers, null, 2);
  return await callLLM(5001, systemPrompt, userPrompt);
}

module.exports = {
  callLLM,
  summarize,
  analyze
};

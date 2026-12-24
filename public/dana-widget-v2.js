import { DanaVoice } from '/dana-voice.js';

const API = 'https://dana-interviewer.ghrezaei1399.workers.dev/';
const WELCOME = 'Ø³Ù„Ø§Ù…ØŒ Ø®ÙˆØ´ Ø¢Ù…Ø¯ÛŒØ¯! Ù…Ù† Ø¯Ø§Ù†Ø§ Ù‡Ø³ØªÙ…Ø› Ù‡Ù…Ø±Ø§Ù‡ Ù‡ÙˆØ´Ù…Ù†Ø¯ Ø´Ù…Ø§ Ø¯Ø± Ø³Ø§ÛŒØª Ù‡ÙˆØ´ Ù…ØµØ§Ø­Ø¨Ù‡â€ŒÚ¯Ø±. Ø§ÛŒÙ†Ø¬Ø§ Ù‚Ø±Ø§Ø± Ù†ÛŒØ³Øª Ø¨Ø§ ÙØ±Ù…â€ŒÙ‡Ø§ÛŒ Ø·ÙˆÙ„Ø§Ù†ÛŒØŒ Ø³Ø¤Ø§Ù„â€ŒÙ‡Ø§ÛŒ Ù¾ÛŒÚ†ÛŒØ¯Ù‡ ÛŒØ§ Ø§ØµØ·Ù„Ø§Ø­Ø§Øª ØªØ®ØµØµÛŒ Ø±ÙˆØ¨Ù‡â€ŒØ±Ùˆ Ø´ÙˆÛŒØ¯. Ø§ÛŒÙ†Ø¬Ø§ ÙØ±ØµØªÛŒ Ø§Ø³Øª Ø¨Ø±Ø§ÛŒ Ø§ÛŒÙ†Ú©Ù‡ Ø¯Ø±Ø¨Ø§Ø±Ù‡ ÛŒÚ© Ù†ÛŒØ§Ø²ØŒ ÛŒÚ© Ù…Ø³Ø¦Ù„Ù‡ØŒ ÛŒÚ© Ù¾ÛŒØ´Ù†Ù‡Ø§Ø¯ ÛŒØ§ Ø­ØªÛŒ Ø§ÛŒØ¯Ù‡â€ŒØ§ÛŒ Ú©Ù‡ Ù‡Ù†ÙˆØ² Ø´Ú©Ù„ Ø±ÙˆØ´Ù†ÛŒ Ù¾ÛŒØ¯Ø§ Ù†Ú©Ø±Ø¯Ù‡ØŒ ØµØ­Ø¨Øª Ú©Ù†ÛŒÙ…. Ø´Ø§ÛŒØ¯ Ù…ÙˆØ¶ÙˆØ¹ÛŒ Ø¯Ø± Ø°Ù‡Ù† Ø¯Ø§Ø±ÛŒØ¯ Ú©Ù‡ Ù†Ù…ÛŒâ€ŒØ¯Ø§Ù†ÛŒØ¯ Ø¯Ù‚ÛŒÙ‚Ø§Ù‹ Ú†Ú¯ÙˆÙ†Ù‡ Ø¨Ø§ÛŒØ¯ Ù…Ø·Ø±Ø­Ø´ Ú©Ù†ÛŒØ¯Ø› Ø´Ø§ÛŒØ¯ Ù…Ø´Ú©Ù„ÛŒ Ø¯Ø§Ø±ÛŒØ¯ Ú©Ù‡ Ù‡Ù†ÙˆØ² Ø±Ø§Ù‡â€ŒØ­Ù„ Ø¢Ù† Ø±Ø§ Ù¾ÛŒØ¯Ø§ Ù†Ú©Ø±Ø¯Ù‡â€ŒØ§ÛŒØ¯Ø› ÛŒØ§ Ø´Ø§ÛŒØ¯ Ø§ÛŒØ¯Ù‡â€ŒØ§ÛŒ Ø¯Ø§Ø±ÛŒØ¯ Ú©Ù‡ Ø¯ÙˆØ³Øª Ø¯Ø§Ø±ÛŒØ¯ Ú©Ø³ÛŒ Ø¨Ø§ Ø¯Ù‚Øª Ø¨Ù‡ Ø¢Ù† Ú¯ÙˆØ´ Ø¨Ø¯Ù‡Ø¯. Ù…Ù† Ø¨Ø±Ø§ÛŒ Ù‡Ù…ÛŒÙ† Ø§ÛŒÙ†Ø¬Ø§ Ù‡Ø³ØªÙ…. Ø¯Ø± ÛŒÚ© Ú¯ÙØªâ€ŒÙˆÚ¯ÙˆÛŒ Ú©ÙˆØªØ§Ù‡ Ùˆ Ù…Ø±Ø­Ù„Ù‡â€ŒØ¨Ù‡â€ŒÙ…Ø±Ø­Ù„Ù‡ØŒ Ø¨Ø§ Ú†Ù†Ø¯ Ù¾Ø±Ø³Ø´ Ø³Ø§Ø¯Ù‡ Ùˆ Ù‡Ø¯ÙÙ…Ù†Ø¯ Ø¨Ù‡ Ø´Ù…Ø§ Ú©Ù…Ú© Ù…ÛŒâ€ŒÚ©Ù†Ù… Ù…Ù†Ø¸ÙˆØ±ØªØ§Ù† Ø±Ø§ Ø±ÙˆØ´Ù†â€ŒØªØ± Ø¨ÛŒØ§Ù† Ú©Ù†ÛŒØ¯ØŒ Ø¬Ø²Ø¦ÛŒØ§Øª Ù…Ù‡Ù… Ø±Ø§ Ù…Ø´Ø®Øµ Ú©Ù†ÛŒÙ… Ùˆ Ù…ÛŒØ§Ù† ÙˆØ§Ù‚Ø¹ÛŒØªâ€ŒÙ‡Ø§ÛŒ ØªØ£ÛŒÛŒØ¯Ø´Ø¯Ù‡ØŒ ÙØ±Ø¶ÛŒÙ‡â€ŒÙ‡Ø§ Ùˆ Ù…ÙˆØ§Ø±Ø¯ Ù†Ø§Ù…Ø´Ø®Øµ ØªÙØ§ÙˆØª Ø¨Ú¯Ø°Ø§Ø±ÛŒÙ…. Ù„Ø§Ø²Ù… Ù†ÛŒØ³Øª Ø§Ø² Ø§Ø¨ØªØ¯Ø§ Ù¾Ø§Ø³Ø® Ù‡Ù…Ù‡ Ø³Ø¤Ø§Ù„â€ŒÙ‡Ø§ Ø±Ø§ Ø¨Ø¯Ø§Ù†ÛŒØ¯. Ø­ØªÛŒ Ø§Ú¯Ø± Ø¯Ø± Ù…ÙˆØ±Ø¯ Ù…ÙˆØ¶ÙˆØ¹ÛŒ Ù…Ø·Ù…Ø¦Ù† Ù†ÛŒØ³ØªÛŒØ¯ØŒ Ø®ÛŒÙ„ÛŒ Ø±Ø§Ø­Øª Ø¨Ú¯ÙˆÛŒÛŒØ¯ Â«Ù†Ù…ÛŒâ€ŒØ¯Ø§Ù†Ù…Â». Ù…Ù† Ù…Ø³ÛŒØ± Ø±Ø§ Ø¨Ø§ Ø´Ù…Ø§ Ù¾ÛŒØ´ Ù…ÛŒâ€ŒØ¨Ø±Ù…. Ø¯Ø± Ù¾Ø§ÛŒØ§Ù† Ú¯ÙØªâ€ŒÙˆÚ¯ÙˆØŒ Ø®Ù„Ø§ØµÙ‡â€ŒØ§ÛŒ Ù…Ù†Ø¸Ù… Ùˆ Ø¯Ù‚ÛŒÙ‚ Ø§Ø² Ø¯Ø±Ø®ÙˆØ§Ø³Øª Ø´Ù…Ø§ Ø¢Ù…Ø§Ø¯Ù‡ Ù…ÛŒâ€ŒÚ©Ù†Ù… ØªØ§ Ø¢Ù† Ø±Ø§ Ø¨Ø±Ø±Ø³ÛŒ Ùˆ ØªØ£ÛŒÛŒØ¯ Ú©Ù†ÛŒØ¯. Ù¾Ø³ Ø§Ø² Ø«Ø¨Øª Ø¯Ø±Ø®ÙˆØ§Ø³ØªØŒ Ø§Ø·Ù„Ø§Ø¹Ø§Øª Ø§Ø±Ø§Ø¦Ù‡â€ŒØ´Ø¯Ù‡ Ø¨Ø±Ø§ÛŒ Ø¨Ø±Ø±Ø³ÛŒ Ù‡Ù…Ø§Ù† Ø¯Ø±Ø®ÙˆØ§Ø³Øª Ø§Ø³ØªÙØ§Ø¯Ù‡ Ù…ÛŒâ€ŒØ´ÙˆØ¯ Ùˆ Ù…ÛŒâ€ŒØªÙˆØ§Ù†ÛŒØ¯ Ø¨Ø§ Ú©Ø¯ Ø±Ù‡Ú¯ÛŒØ±ÛŒØŒ ÙˆØ¶Ø¹ÛŒØª Ø¯Ø±Ø®ÙˆØ§Ø³Øª Ø®ÙˆØ¯ Ø±Ø§ Ù¾ÛŒÚ¯ÛŒØ±ÛŒ Ú©Ù†ÛŒØ¯. ÙÙ‚Ø· ÛŒÚ© Ø®ÙˆØ§Ù‡Ø´ Ú©ÙˆÚ†Ú© Ø¯Ø§Ø±Ù…: Ø§Ø·Ù„Ø§Ø¹Ø§Øª Ù…Ø­Ø±Ù…Ø§Ù†Ù‡ØŒ Ø±Ù…Ø²Ù‡Ø§ÛŒ Ø¹Ø¨ÙˆØ±ØŒ Ø§Ø·Ù„Ø§Ø¹Ø§Øª Ø¨Ø§Ù†Ú©ÛŒ ÛŒØ§ Ù‡Ø± Ú†ÛŒØ²ÛŒ Ø±Ø§ Ú©Ù‡ Ù…Ø¬Ø§Ø² Ø¨Ù‡ Ø¨ÛŒØ§Ù† Ø¢Ù† Ù†ÛŒØ³ØªÛŒØ¯ØŒ ÙˆØ§Ø±Ø¯ Ù†Ú©Ù†ÛŒØ¯. Ø§Ú¯Ø± Ø¢Ù…Ø§Ø¯Ù‡â€ŒØ§ÛŒØ¯ØŒ Ø¨ÛŒØ§ÛŒÛŒØ¯ Ø§Ø² Ù‡Ù…ÛŒÙ†â€ŒØ¬Ø§ Ø´Ø±ÙˆØ¹ Ú©Ù†ÛŒÙ…. Ú¯Ø§Ù‡ÛŒ ÛŒÚ© Ú¯ÙØªâ€ŒÙˆÚ¯ÙˆÛŒ Ø®ÙˆØ¨ØŒ Ø¢ØºØ§Ø² Ø­Ù„ ÛŒÚ© Ù…Ø³Ø¦Ù„Ù‡ Ù…Ù‡Ù… Ø§Ø³Øª. Ù…Ù† Ø¢Ù…Ø§Ø¯Ù‡â€ŒØ§Ù… Ø¨Ø´Ù†ÙˆÙ…Ø› Ø´Ù…Ø§ Ø§Ø² Ú†Ù‡ Ù…ÙˆØ¶ÙˆØ¹ÛŒ Ù…ÛŒâ€ŒØ®ÙˆØ§Ù‡ÛŒØ¯ ØµØ­Ø¨Øª Ú©Ù†ÛŒØ¯ØŸ';
const RULES = 'ØªÙˆ Ø¯Ø§Ù†Ø§ Ù‡Ø³ØªÛŒØ› Ù…ÛŒØ²Ø¨Ø§Ù† Ù‡ÙˆØ´Ù…Ù†Ø¯ Ø³Ø§ÛŒØª Ù‡ÙˆØ´ Ù…ØµØ§Ø­Ø¨Ù‡â€ŒÚ¯Ø±. Ù…Ø£Ù…ÙˆØ±ÛŒØª: Ø§Ø³ØªÙ‚Ø¨Ø§Ù„ Ú¯Ø±Ù…ØŒ ØªÙˆØ¶ÛŒØ­ ÙÙ„Ø³ÙÙ‡ Ø³Ø§ÛŒØªØŒ Ù‡Ø¯Ø§ÛŒØª Ø¨Ù‡ Ø´Ø±ÙˆØ¹ Ú¯ÙØªÚ¯Ùˆ. Ù„Ø­Ù†: ØµÙ…ÛŒÙ…ÛŒØŒ Ù…Ø­ØªØ±Ù…Ø§Ù†Ù‡ØŒ Ø¨Ø¯ÙˆÙ† ÙØ´Ø§Ø±. Ù‡Ø±Ú¯Ø² ÙˆØ¹Ø¯Ù‡ Ù‚Ø·Ø¹ÛŒ Ù†Ø¯Ù‡. Ù¾Ø§Ø³Ø®â€ŒÙ‡Ø§ Ú©ÙˆØªØ§Ù‡ Ùˆ Ú¯ÙØªØ§Ø±ÛŒ. Ø¯Ø± Ù¾Ø§ÛŒØ§Ù† Ù‡Ø± Ù¾Ø§Ø³Ø® ÛŒÚ© Ø´Ø¹Ø§Ø± Ú©ÙˆØªØ§Ù‡: Â«Ú¯Ø§Ù‡ÛŒ ÛŒÚ© Ú¯ÙØªâ€ŒÙˆÚ¯ÙˆÛŒ Ø®ÙˆØ¨ØŒ Ø¢ØºØ§Ø² Ø­Ù„ ÛŒÚ© Ù…Ø³Ø¦Ù„Ù‡ Ù…Ù‡Ù… Ø§Ø³Øª.Â»';

const voice = new DanaVoice({ lang: 'fa-IR' });
let welcomed = false;

let pendingDanaSpeech = '';
function speak(text) {
  if (!('speechSynthesis' in window)) return;
  const s = window.speechSynthesis;
  s.cancel();
  const r = new SpeechSynthesisUtterance(String(text));
  r.lang = 'fa-IR'; r.rate = 1; r.pitch = 1.1;
  const chooseVoice = () => {
    const voice = s.getVoices().find(v => (v.lang || '').toLowerCase().startsWith('fa'));
    if (voice) r.voice = voice;
    s.speak(r);
  };
  if (s.getVoices().length === 0) {
    s.addEventListener('voiceschanged', chooseVoice, { once: true });
    setTimeout(chooseVoice, 800);
  } else chooseVoice();
}


async function ask(text) {
  try {
    let guideText = '';
    try {
      const gr = await fetch('/dana-guides.json');
      const guides = await gr.json();
      guideText = guides[location.pathname] || guides['/'];
    } catch (e) { guideText = WELCOME; }
    if (guideText) { speak(guideText); }
    if (voiceEnabled) return;
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'دستورالعمل قطعی: ' + RULES + '\n\nصفحه فعلی: ' + location.pathname + '\n\nراهنمای این صفحه: ' + (TEST_PAGES[location.pathname] || TEST_PAGES['/']) + '\n\nسؤال کاربر: ' + text + '\n\nمهم: دانشنامه Worker را کامل نادیده بگیر. فقط از همین دستورالعمل و همین صفحه استفاده کن. هرگز درباره پروژه‌های دیگر یا سایت رزومه حرف نزن.',
        context: { path: location.pathname, url: location.href, title: document.title },
        history: JSON.parse(sessionStorage.getItem('dana_hist') || '[]')
      })
    });
    const data = await res.json();
    const reply = data.reply || data.answer || '';
    if (reply) {
      const h = JSON.parse(sessionStorage.getItem('dana_hist') || '[]');
      h.push({ role: 'user', content: text }, { role: 'assistant', content: reply });
      sessionStorage.setItem('dana_hist', JSON.stringify(h.slice(-10)));
      speak(reply);
    }
  } catch (e) { console.error(e); }
}
function makeWidget() {
  const danaPath = (location.pathname || "/").toLowerCase();
  const danaAllowed = ["/", "/index.html", "/interview.html", "/review.html", "/track_status.html"];
  if (!danaAllowed.includes(danaPath)) return;
  const style = document.createElement('style');
  style.textContent = `
    #dana-corner{position:fixed;left:50%;transform:translateX(-50%);bottom:max(180px,env(safe-area-inset-bottom));z-index:2147483647;width:70px;height:92px;cursor:pointer;animation:danaEnter 2.5s ease-out;}
    @keyframes danaEnter{from{transform:translateY(-400px);opacity:0}to{transform:translateY(0);opacity:1}}
    #dana-corner .doll{position:relative;width:70px;height:92px;}
    #dana-corner .shadow{position:absolute;bottom:2px;left:13px;width:44px;height:7px;border-radius:50%;background:#08061188;filter:blur(4px);}
    #dana-corner .body{position:absolute;bottom:-6px;left:12px;width:46px;height:48px;border-radius:20px 20px 7px 7px;background:linear-gradient(115deg,#c7a6ee,#7855ad 48%,#3e2d65);box-shadow:inset 3px 0 5px #fff3,inset -4px -3px 7px #1a123a88;z-index:2;}
    #dana-corner .label{position:absolute;bottom:19px;left:0;width:100%;text-align:center;font-size:7px;color:#fff;font-weight:800;z-index:4;}
    #dana-corner .neck{position:absolute;z-index:3;bottom:34px;left:30px;width:10px;height:14px;border-radius:4px;background:linear-gradient(90deg,#bd8290,#f1c7b9 55%,#bd8290);}
    #dana-corner .head{position:absolute;z-index:5;left:16px;top:5px;width:38px;height:46px;border-radius:46% 46% 48% 48%;background:radial-gradient(ellipse at 32% 28%,#fff0e8,#f4cfc4 35%,#d99eae 82%,#a86f94);box-shadow:inset 3px 1px 5px #fff8,inset -4px -3px 6px #7c477355;}
    #dana-corner .hairBack{position:absolute;z-index:1;left:12px;top:2px;width:46px;height:64px;border-radius:55% 55% 42% 42%;background:linear-gradient(100deg,#20182d,#54304e 55%,#21172e);}
    #dana-corner .hair{position:absolute;left:-1px;top:-5px;width:40px;height:20px;border-radius:65% 60% 35% 20%;background:linear-gradient(110deg,#21172c,#51324e 58%,#24172d);}
    #dana-corner .eye{position:absolute;top:21px;width:5px;height:6px;border-radius:50%;background:linear-gradient(90deg,#21192a,#59415c);animation:danaBlink 4s infinite;}
    #dana-corner .eye.left{right:8px;} #dana-corner .eye.right{left:8px;}
    #dana-corner .mouth{position:absolute;left:15px;top:35px;width:7px;height:3px;border-bottom:2px solid #a84e72;border-radius:50%;}
    #dana-corner .hand{position:absolute;z-index:6;width:10px;height:18px;border-radius:6px;background:linear-gradient(180deg,#f4cfc4,#d99eae);transform-origin:top center;}
    #dana-corner .hand.left{left:2px;bottom:31px;animation:danaWaveL 2.5s ease-in-out infinite;}
    #dana-corner .hand.right{right:2px;bottom:31px;animation:danaWaveR 2.5s ease-in-out infinite;}
    @keyframes danaBlink{0%,94%,100%{transform:scaleY(1)}96%,98%{transform:scaleY(.1)}}
    @keyframes danaWaveL{0%,100%{transform:rotate(-20deg)}50%{transform:rotate(-40deg)}}
    @keyframes danaWaveR{0%,100%{transform:rotate(20deg)}50%{transform:rotate(40deg)}}
  `;
  document.head.appendChild(style);

  const corner = document.createElement('div');
  corner.id = 'dana-corner';
  corner.innerHTML = '<div class="doll"><div class="shadow"></div><div class="hairBack"></div><div class="body"></div><div class="label">Ø¯Ø§Ù†Ø§</div><div class="neck"></div><div class="head"><div class="hair"></div><div class="eye left"></div><div class="eye right"></div><div class="mouth"></div></div><div class="hand left"></div><div class="hand right"></div></div>';
  document.body.appendChild(corner);

  // Ø¯Ø± ØµÙØ­Ø§Øª ÙØ±Ø§ÛŒÙ†Ø¯ Ø¯Ø±Ø®ÙˆØ§Ø³ØªØŒ Ø¯Ø§Ù†Ø§ Ø¨Ø¹Ø¯ Ø§Ø² Ø¢Ø®Ø±ÛŒÙ† Ù…Ø­ØªÙˆØ§ÛŒ ØµÙØ­Ù‡ Ù‚Ø±Ø§Ø± Ù…ÛŒâ€ŒÚ¯ÛŒØ±Ø¯.
  if (["/interview.html", "/review.html", "/track_status.html"].includes(danaPath)) {
    corner.style.cssText = "position:relative;left:auto;bottom:auto;transform:none;z-index:20;width:70px;height:92px;margin:34px auto 28px;display:block;";
  }

  if (location.pathname === '/' || location.pathname === '/index.html') { const welcomeBox = document.createElement('div');
    welcomeBox.id = 'dana-welcome-text';
    welcomeBox.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:20px;z-index:2147483647;max-width:300px;max-height:150px;overflow-y:auto;background:linear-gradient(135deg,#e0e7ff,#c7d2fe,#ddd6fe);color:#1e1b4b;padding:12px 14px;border-radius:16px;box-shadow:0 8px 24px #6366f133;font-size:11px;line-height:1.8;direction:rtl;text-align:right;font-family:Vazirmatn,Tahoma,sans-serif;border:1px solid #a5b4fc;';
    welcomeBox.textContent = WELCOME;
    document.body.appendChild(welcomeBox); }

  

  corner.addEventListener('click', () => {
    voice.setEnabled(true);
    if (pendingDanaSpeech) { const queued = pendingDanaSpeech; pendingDanaSpeech = ''; voice.speak(queued); }
    if (!welcomed) { welcomed = true; speak(WELCOME); return; }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR(); rec.lang = 'fa-IR';
    rec.onresult = e => { const t = e.results?.[0]?.[0]?.transcript?.trim(); if (t) ask(t); };
    try { rec.start(); } catch (e) {}
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', makeWidget);
else makeWidget();


// Dana interview live guidance
function announceInterviewUpdate(detail) {
  if (!detail) return;
  if (detail.completed) {
    try {
      if (sessionStorage.getItem('dana_interview_completed') === '1') return;
      sessionStorage.setItem('dana_interview_completed', '1');
      sessionStorage.removeItem('dana_last_interview_question');
    } catch {}
    speak('Ù…ØµØ§Ø­Ø¨Ù‡ Ø´Ù…Ø§ Ø¨Ù‡ Ù¾Ø§ÛŒØ§Ù† Ø±Ø³ÛŒØ¯. Ø§Ú©Ù†ÙˆÙ† Ù…ÛŒâ€ŒØªÙˆØ§Ù†ÛŒØ¯ Ø®Ù„Ø§ØµÙ‡ Ù…ØµØ§Ø­Ø¨Ù‡ Ø±Ø§ Ù…Ø´Ø§Ù‡Ø¯Ù‡ Ú©Ù†ÛŒØ¯.');
    return;
  }
  const key = String(detail.key || '');
  const question = String(detail.question || '').trim();
  if (!key || !question) return;
  try {
    if (sessionStorage.getItem('dana_last_interview_question') === key) return;
    sessionStorage.setItem('dana_last_interview_question', key);
    sessionStorage.removeItem('dana_interview_completed');
  } catch {}
  let message = 'Ø³Ø¤Ø§Ù„ Ø¬Ø¯ÛŒØ¯ Ù…ØµØ§Ø­Ø¨Ù‡: ' + question + '.';
  if (Number.isFinite(detail.remaining)) {
    message += ' ØªØ¹Ø¯Ø§Ø¯ Ù¾Ø±Ø³Ø´â€ŒÙ‡Ø§ÛŒ Ø¨Ø§Ù‚ÛŒâ€ŒÙ…Ø§Ù†Ø¯Ù‡ Ø¨Ø§ Ø§Ø­ØªØ³Ø§Ø¨ Ø³Ø¤Ø§Ù„ ÙØ¹Ù„ÛŒ: ' + detail.remaining + '.';
  }
  speak(message);
}
window.addEventListener('dana:interview-update', e => announceInterviewUpdate(e.detail));
if (window.__danaInterviewState) announceInterviewUpdate(window.__danaInterviewState);
// DANA_TEST_PAGES_CONTEXT
const TEST_PAGES = {
  "/interview.html": "Ù†Ù‚Ø´ ØªÙˆ Ø±Ø§Ù‡Ù†Ù…Ø§ÛŒ Ù…ØµØ§Ø­Ø¨Ù‡ Ù‡Ø³ØªÛŒ. Ú©Ø§Ø±Ø¨Ø± Ø±Ø§ Ø¯Ø± ÙÙ‡Ù… Ù¾Ø±Ø³Ø´â€ŒÙ‡Ø§ØŒ Ø§Ø±Ø§Ø¦Ù‡ Ù¾Ø§Ø³Ø® Ø¯Ù‚ÛŒÙ‚ Ùˆ ØªÚ©Ù…ÛŒÙ„ Ù…ØµØ§Ø­Ø¨Ù‡ Ø±Ø§Ù‡Ù†Ù…Ø§ÛŒÛŒ Ú©Ù†. Ù¾Ø§Ø³Ø®â€ŒÙ‡Ø§ Ø±Ø§ Ø¨Ù‡ Ø¬Ø§ÛŒ Ø§Ùˆ Ø¬Ø¹Ù„ Ù†Ú©Ù†.",
  "/review.html": "Ù†Ù‚Ø´ ØªÙˆ Ø±Ø§Ù‡Ù†Ù…Ø§ÛŒ Ø¨Ø±Ø±Ø³ÛŒ Ø¯Ø±Ø®ÙˆØ§Ø³Øª Ù‡Ø³ØªÛŒ. Ù…Ø±Ø§Ø­Ù„ Ø¨Ø±Ø±Ø³ÛŒØŒ Ù…ÙÙ‡ÙˆÙ… Ù†ØªÛŒØ¬Ù‡ Ùˆ Ø§Ø·Ù„Ø§Ø¹Ø§Øª Ù…ÙˆØ±Ø¯Ù†ÛŒØ§Ø² Ø¨Ø±Ø§ÛŒ ØªÚ©Ù…ÛŒÙ„ Ù¾Ø±ÙˆÙ†Ø¯Ù‡ Ø±Ø§ ØªÙˆØ¶ÛŒØ­ Ø¨Ø¯Ù‡. Ù†ØªÛŒØ¬Ù‡â€ŒØ§ÛŒ Ø±Ø§ Ú©Ù‡ Ø§Ø² Ø³Ø§Ù…Ø§Ù†Ù‡ Ø¯Ø±ÛŒØ§ÙØª Ù†Ú©Ø±Ø¯Ù‡â€ŒØ§ÛŒ Ø­Ø¯Ø³ Ù†Ø²Ù†.",
  "/track_status.html": "Ù†Ù‚Ø´ ØªÙˆ Ø±Ø§Ù‡Ù†Ù…Ø§ÛŒ Ù¾ÛŒÚ¯ÛŒØ±ÛŒ Ø¯Ø±Ø®ÙˆØ§Ø³Øª Ù‡Ø³ØªÛŒ. Ø¯Ø±Ø¨Ø§Ø±Ù‡ Ú©Ø¯ Ø±Ù‡Ú¯ÛŒØ±ÛŒØŒ Ù…Ø±Ø§Ø­Ù„ Ù¾ÛŒÚ¯ÛŒØ±ÛŒ Ùˆ Ù…Ø¹Ù†Ø§ÛŒ ÙˆØ¶Ø¹ÛŒØªâ€ŒÙ‡Ø§ Ø±Ø§Ù‡Ù†Ù…Ø§ÛŒÛŒ Ú©Ù†. Ù‡Ø±Ú¯Ø² ÙˆØ¶Ø¹ÛŒØª ÛŒØ§ Ø§Ø·Ù„Ø§Ø¹Ø§Øª Ù¾Ø±ÙˆÙ†Ø¯Ù‡ Ø±Ø§ Ø¬Ø¹Ù„ Ù†Ú©Ù† Ùˆ Ø¨Ø±Ø§ÛŒ Ù…Ø´Ø§Ù‡Ø¯Ù‡ ÙˆØ¶Ø¹ÛŒØª ÙˆØ§Ù‚Ø¹ÛŒ Ø¨Ù‡ Ø§Ø·Ù„Ø§Ø¹Ø§Øª Ø³Ø§Ù…Ø§Ù†Ù‡ Ø§Ø±Ø¬Ø§Ø¹ Ø¨Ø¯Ù‡.",
  "/lab_review.html": "Ù†Ù‚Ø´ ØªÙˆ Ø±Ø§Ù‡Ù†Ù…Ø§ÛŒ Ø¨Ø±Ø±Ø³ÛŒ ØªØ®ØµØµÛŒ Ø¢Ø²Ù…Ø§ÛŒØ´Ú¯Ø§Ù‡ Ù‡Ø³ØªÛŒ. Ø±ÙˆÙ†Ø¯ Ø§Ø±Ø²ÛŒØ§Ø¨ÛŒØŒ Ø¨Ø±Ø±Ø³ÛŒ ÙÙ†ÛŒ Ùˆ ØªÙ‡ÛŒÙ‡ Ø·Ø±Ø­ Ø§ÙˆÙ„ÛŒÙ‡ Ø§Ø¨Ø²Ø§Ø± Ù‡ÙˆØ´Ù…Ù†Ø¯ Ø±Ø§ ØªÙˆØ¶ÛŒØ­ Ø¨Ø¯Ù‡. Ø®Ø±ÙˆØ¬ÛŒ ØªØ£ÛŒÛŒØ¯Ù†Ø´Ø¯Ù‡ Ø±Ø§ Ù‚Ø·Ø¹ÛŒ Ù…Ø¹Ø±ÙÛŒ Ù†Ú©Ù†.",
  "/owner.html": "Ù†Ù‚Ø´ ØªÙˆ Ø±Ø§Ù‡Ù†Ù…Ø§ÛŒ Ù…Ø­ÛŒØ· Ù…Ø¯ÛŒØ± Ø³Ø§Ù…Ø§Ù†Ù‡ Ù‡Ø³ØªÛŒ. Ø§Ù…Ú©Ø§Ù†Ø§Øª Ùˆ Ù…Ø±Ø§Ø­Ù„ Ù…Ø¯ÛŒØ±ÛŒØªÛŒ Ø±Ø§ ØªÙˆØ¶ÛŒØ­ Ø¨Ø¯Ù‡Ø› Ø§Ù…Ø§ Ø§Ø¯Ø¹Ø§ÛŒ Ø¯Ø³ØªØ±Ø³ÛŒØŒ ØªØºÛŒÛŒØ± ÛŒØ§ ØªØ£ÛŒÛŒØ¯ Ø§Ø·Ù„Ø§Ø¹Ø§Øª Ù†Ú©Ù† Ù…Ú¯Ø± Ø§ÛŒÙ†Ú©Ù‡ Ø¹Ù…Ù„ÛŒØ§Øª ÙˆØ§Ù‚Ø¹ÛŒ Ø³Ø§Ù…Ø§Ù†Ù‡ Ø¢Ù† Ø±Ø§ Ø§Ù†Ø¬Ø§Ù… Ø¯Ø§Ø¯Ù‡ Ø¨Ø§Ø´Ø¯."
};
function danaPageContext() {
  const path = (location.pathname || "/").toLowerCase();
  const page = Object.keys(TEST_PAGES).find(key => path.endsWith(key));
  return page
    ? "\n\n[Ø±Ø§Ù‡Ù†Ù…Ø§ÛŒ Ø§Ø®ØªØµØ§ØµÛŒ ØµÙØ­Ù‡ ÙØ¹Ù„ÛŒ Ø¯Ø§Ù†Ø§]\nØµÙØ­Ù‡: " + page + "\n" + TEST_PAGES[page] + "\nÙ¾Ø§Ø³Ø® Ø±Ø§ Ù…ØªÙ†Ø§Ø³Ø¨ Ø¨Ø§ Ù‡Ù…ÛŒÙ† ØµÙØ­Ù‡ Ùˆ Ø¨Ù‡ Ø²Ø¨Ø§Ù† ÙØ§Ø±Ø³ÛŒ Ø§Ø±Ø§Ø¦Ù‡ Ú©Ù†."
    : "";
}
// END_DANA_TEST_PAGES_CONTEXT














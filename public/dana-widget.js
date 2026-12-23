import { DanaVoice } from '/dana-voice.js';

const API = 'https://dana-assistant-api.ghrezaei1399.workers.dev/api/chat';
const WELCOME = 'سلام، خوش آمدید! من دانا هستم؛ کافی است درباره نیاز، مسئله یا ایده‌تان صحبت کنید تا با چند پرسش ساده، آن را روشن‌تر کنیم و در پایان خلاصه‌ای دقیق برای تأیید شما بسازیم. اگر آماده‌اید، از همین‌جا شروع کنیم. شما از چه موضوعی می‌خواهید صحبت کنید؟';
const RULES = 'تو دانا هستی؛ میزبان هوشمند سایت هوش مصاحبه‌گر. مأموریت: استقبال گرم، توضیح فلسفه سایت، هدایت به شروع گفتگو. لحن: صمیمی، محترمانه، بدون فشار. هرگز وعده قطعی نده. پاسخ‌ها کوتاه و گفتاری. در پایان هر پاسخ یک شعار کوتاه: «گاهی یک گفت‌وگوی خوب، آغاز حل یک مسئله مهم است.»';

const voice = new DanaVoice({ lang: 'fa-IR' });
let welcomed = false;

function speak(text) { if (voice.available) voice.speak(text); }

async function ask(text) {
  try {
    const res = await fetch(API, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: RULES + '\n\nسؤال کاربر: ' + text,
        page: 'interviewer',
        context: { title: document.title, url: location.href },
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
  const style = document.createElement('style');
  style.textContent = `
    #dana-corner{position:fixed;left:max(8px,env(safe-area-inset-left));bottom:max(120px,env(safe-area-inset-bottom));z-index:2147483647;width:70px;height:92px;cursor:pointer;animation:danaEnter 1.2s ease-out;}
    @keyframes danaEnter{from{transform:translateY(160px);opacity:0}to{transform:translateY(0);opacity:1}}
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
  corner.innerHTML = '<div class="doll"><div class="shadow"></div><div class="hairBack"></div><div class="body"></div><div class="label">دانا</div><div class="neck"></div><div class="head"><div class="hair"></div><div class="eye left"></div><div class="eye right"></div><div class="mouth"></div></div><div class="hand left"></div><div class="hand right"></div></div>';
  document.body.appendChild(corner);

  corner.addEventListener('click', () => {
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




# هوش مصاحبه‌گر آزمایشگاه

درگاه مستقل مصاحبه و پژوهش — یک سرور Node.js محلی برای مدیریت فرآیند مصاحبه‌ی نیازمندی‌ها، تولید خلاصه، و گزارش آزمایشگاهی با استفاده از مدل‌های هوش مصنوعی محلی.

## ویژگی‌ها

- مصاحبه‌ی ساختاریافته با ۱۴ سؤال نیازمندی‌ها (GAPS)
- آپلود فایل با اعتبارسنجی نوع و قرنطینه
- تولید خلاصه‌ی هوشمند با LLM محلی + fallback به خلاصه‌ی مبتنی بر قواعد
- تولید گزارش آزمایشگاهی با تحلیل‌گر فنی
- احراز هویت مالک با session token
- ماژول پژوهشگر ایزوله با PII masking
- پایگاه داده‌ی SQLite با WAL mode
- audit log برای تمام رویدادهای حساس

## پیش‌نیازها

- Node.js 18 یا بالاتر
- دو سرویس LLM محلی سازگار با OpenAI API:
  - **پورت 5001**: مدل تحلیل‌گر آزمایشگاهی
  - **پورت 5002**: مدل ابن‌سینا (خلاصه‌ساز فارسی)

## نصب

```bash
# کلون کردن مخزن
git clone <repo-url>
cd hoosh-moshaheregar-gateway

# نصب وابستگی‌ها
npm install

# کپی فایل پیکربندی نمونه و تنظیم رمز مالک
cp config.example.json config.json
```

## تنظیم config.json

فایل `config.json` را با مقادیر واقعی خود پر کنید:

### تنظیم رمز مالک

```bash
# تولید هش SHA256 رمز خود
echo -n 'your_password' | sha256sum

# خروجی را در config.json → owner.password_sha256 قرار دهید
```

### سایر تنظیمات

- `server.port`: پورت سرور (پیش‌فرض: 8100)
- `server.host`: آدرس bind (پیش‌فرض: 127.0.0.1 — فقط محلی)
- `upload.max_size_bytes`: حداکثر حجم فایل آپلودی (پیش‌فرض: 50MB)
- `upload.allowed_extensions`: پسوندهای مجاز
- `upload.rejected_extensions`: پسوندهای مسدودشده (امنیتی)
- `research.enabled`: فعال‌سازی پژوهش اینترنتی (پیش‌فرض: false)

## اجرا

```bash
npm start
```

سرور روی `http://127.0.0.1:8100` اجرا می‌شود.

### صفحات

| مسیر | توضیح |
|---|---|
| `/` | صفحه‌ی خوش‌آمد و شروع مصاحبه |
| `/interview.html` | صفحه‌ی مصاحبه |
| `/login.html` | ورود مالک |
| `/owner.html` | پنل مالک |
| `/review.html` | مرور و تأیید خلاصه |
| `/track_status.html` | پیگیری وضعیت درخواست |

## API

### مسیرهای عمومی

| متد | مسیر | توضیح |
|---|---|---|
| POST | `/api/request/start` | ایجاد درخواست جدید |
| GET | `/api/request/:token` | دریافت سؤال بعدی |
| POST | `/api/request/:token/answer` | ثبت پاسخ |
| POST | `/api/request/:token/summary` | تولید خلاصه |
| POST | `/api/request/:token/upload` | آپلود فایل |
| GET | `/api/request/:token/status` | وضعیت درخواست |
| POST | `/api/summary/:id/approve` | تأیید خلاصه |
| POST | `/api/summary/:id/revision` | درخواست بازنگری |

### مسیرهای مالک (نیازمند `x-owner-token` header)

| متد | مسیر | توضیح |
|---|---|---|
| POST | `/api/owner/login` | ورود و دریافت token |
| POST | `/api/owner/logout` | خروج |
| GET | `/api/owner/requests` | فهرست درخواست‌ها |
| GET | `/api/owner/request/:id` | جزئیات درخواست |
| POST | `/api/owner/request/:id/research-permission` | صدور مجوز پژوهش |
| POST | `/api/owner/request/:id/approve` | تأیید نهایی |
| POST | `/api/owner/request/:id/reject` | رد درخواست |
| GET | `/api/owner/lab-report/:id` | گزارش آزمایشگاهی |

## ساختار پروژه

```
├── server/
│   ├── index.js          # سرور Express و مسیرهای API
│   ├── core.js           # منطق اصلی، GAPS، مدیریت درخواست
│   ├── db.js             # اتصال SQLite
│   ├── researcher.js     # ماژول پژوهش و PII masking
│   └── ai_bridge.js      # پل LLM (موجود ولی غیرفعال)
├── public/
│   ├── index.html        # صفحه‌ی اصلی
│   ├── interview.html    # صفحه‌ی مصاحبه
│   ├── owner.html        # پنل مالک
│   ├── login.html        # ورود
│   ├── review.html       # مرور خلاصه
│   ├── lab_review.html   # مرور آزمایشگاه
│   ├── track_status.html # پیگیری وضعیت
│   ├── style.css         # استایل اصلی
│   └── style-boxes.css   # استایل جعبه‌ها
├── data/                 # پایگاه داده (gitignored)
├── uploads/quarantine/   # فایل‌های آپلودی (gitignored)
├── models/               # فایل‌های مدل LLM (gitignored)
├── config.json           # پیکربندی (gitignored)
├── config.example.json   # نمونه‌ی پیکربندی
└── package.json
```

## مدل‌های هوش مصنوعی

این پروژه از دو سرویس LLM محلی استفاده می‌کند:

- **پورت 5001** (تحلیل‌گر): برای `generateLabReport()` — تحلیل فنی و ارزیابی ریسک
- **پورت 5002** (ابن‌سینا): برای `smartSummary()` — خلاصه‌سازی فارسی

هر دو باید endpoint `/v1/chat/completions` سازگار با OpenAI ارائه دهند.

اگر سرویس LLM در دسترس نباشد، `smartSummary` به `buildSummary` (مبتنی بر قواعد) fallback می‌کند.

## امنیت

- رمز مالک به‌صورت SHA256 هش می‌شود
- session token با انقضای ۸ ساعته
- فایل‌های آپلودی در قرنطینه با اعتبارسنجی پسوند
- پسوندهای خطرناک (.exe, .bat, .ps1, ...) مسدود می‌شوند
- PII masking در ماژول پژوهشگر
- مسیرهای `/data`, `/uploads`, `/server`, `/config.json` از دسترسی عمومی محافظت می‌شوند
- audit log برای تمام رویدادهای حساس

## توسعه

```bash
# اجرای سرور با لاگ‌گذاری
node server/index.js

# بررسی نحوی
node --check server/index.js
node --check server/core.js
node --check server/researcher.js
```

## لایسنس

این پروژه برای استفاده‌ی داخلی توسعه یافته است.

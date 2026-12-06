# حذف تبلیغات آزاردهنده سایت‌ها

## Shield1369 — افزونه هوشمند مسدودسازی تبلیغات و ضدتبلیغ برای فایرفاکس

**Shield1369** یک افزونه سبک، سریع و ۱۰۰٪ محلی برای **Mozilla Firefox** است که علاوه بر مسدودسازی شبکه‌های تبلیغاتی و ردیاب‌ها، اسکریپت‌های ضدتبلیغ (Anti-Adblock) را خنثی کرده و عناصر تبلیغاتی را واقعاً از صفحه حذف می‌کند.

### پیش‌نمایش محیط برنامه

| تم روشن (انگلیسی — پیش‌فرض) | تم تیره (فارسی — RTL) |
| :---: | :---: |
| <img src="screenshots/shield1369-en-light.png" alt="Shield1369 Light English UI" width="320" /> | <img src="screenshots/shield1369-fa-dark.png" alt="Shield1369 Dark Persian UI" width="320" /> |

### ویژگی‌های کلیدی
- **خنثی‌سازی سیستم‌های ضدتبلیغ:** عبور کامل از تله‌های اسکرول، `MutationObserver` و بررسی ابعاد/تصویر (از جمله `Soft98.ir`، `Admiral`، `BlockAdBlock`، `Google Funding Choices`) بدون خراب شدن لینک‌های دانلود یا قفل شدن صفحه.
- **پاکسازی تبلیغات ویدیویی (VAST / API):** پاسخ فوری `<VAST version="3.0"></VAST>` و پاکسازی تبلیغات پلیر در پلتفرم‌هایی مانند `Aparat`، `YouTube`، `Tamasha` و `Namasha`.
- **حذف واقعی از DOM:** حذف کامل کانتینرهای تبلیغاتی و رپرهای خالی با `.remove()` بدون جایگزینی یا تغییر رنگ.
- **آداپتورهای اختصاصی + هسته هوشمند عمومی:** پشتیبانی اختصاصی از سایت‌های مطرح ایرانی و جهانی (`Soft98`، `Varzesh3`، `Zoomit`، `Zoomg`، `Digiato`، `Vigiato`، `Yektanet`، `MediaAd`، `Adexo` و...) به‌همراه موتور اکتشافی ایمن برای سایر سایت‌ها.
- **رابط کاربری دوزبانه و مدرن:** پیش‌فرض انگلیسی (`EN`) با قابلیت سوییچ آنی به فارسی (`FA`)، تم روشن پیش‌فرض (و تم تیره اختیاری)، کلید مکث برای هر سایت و **صفر جمع‌آوری داده**.

### نصب در فایرفاکس
- **Firefox Release:** نصب نسخه امضاشده AMO (یا آپلود [Shield1369-Firefox-AMO.zip](releases/firefox/Shield1369-Firefox-AMO.zip) در پنل موزیلا).
- **Firefox Developer Edition:** در `about:config` مقدار `xpinstall.signatures.required` را روی `false` بگذارید و فایل [Shield1369-Firefox.xpi](releases/firefox/Shield1369-Firefox.xpi) (یا [Shield1369.xpi](Shield1369.xpi)) را نصب کنید.

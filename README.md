# Fika POS — Releases

باینری‌های آماده‌ی اجرای صندوق فروش فیکا.

## دانلود

| پلتفرم | فایل | توضیح |
|---------|------|-------|
| Windows | [Fika-Installer.exe](releases/v1.0.0/windows/Fika-Installer.exe) | نصب‌کننده با auto-start admin |
| Windows | [app.exe](releases/v1.0.0/windows/app.exe) | باینری (Portable) |
| macOS | [fikapos](releases/v1.0.0/macos/fikapos) | Apple Silicon (arm64) |
| Linux | [fikapos](releases/v1.0.0/linux/fikapos) | x86_64 |

## نصب ویندوز
1. `Fika-Installer.exe` را اجرا کنید
2. برنامه خودکار نصب و استارت می‌شود
3. هر بار logon ویندوز، برنامه با دسترسی admin بالا می‌آید

## نصب لینوکس/مک
```bash
chmod +x fikapos
./fikapos
```

## مسیر دیتابیس
- Windows: `%LOCALAPPDATA%\FikaPOS\fikapos.db`
- macOS: `~/Library/Application Support/FikaPOS/fikapos.db`
- Linux: `~/.local/share/fikapos/fikapos.db`

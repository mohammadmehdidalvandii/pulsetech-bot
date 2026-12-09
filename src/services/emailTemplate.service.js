const html = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: Tahoma, 'Vazirmatn', Arial, sans-serif; direction: rtl; text-align: right;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #f1f5f9; padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 640px; width: 100%;">
          
          <!-- هدر مجله‌ای -->
          <tr>
            <td style="background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%); background-color: #0f172a; border-radius: 14px; padding: 28px 24px; text-align: right; color: #ffffff;">
              <div style="font-size: 13px; color: #93c5fd; margin-bottom: 8px; letter-spacing: 0.3px;">
                ⚡ PULSETECH DAILY DIGEST • ${todayPersian}
              </div>
              <h1 style="margin: 0; font-size: 22px; line-height: 1.5; font-weight: 700; color: #ffffff;">
                📰 ${title}
              </h1>
            </td>
          </tr>

          <tr><td style="height: 14px;"></td></tr>

          <!-- بخش‌های دسته‌بندی و کارت‌های خبری -->
          <tr>
            <td>
              ${blocksHtml}
            </td>
          </tr>

          <tr><td style="height: 8px;"></td></tr>

          <!-- فوتر -->
          <tr>
            <td style="background-color: #e2e8f0; border-radius: 12px; padding: 18px 20px; text-align: center; font-size: 12.5px; line-height: 1.8; color: #475569;">
              <div>این ایمیل به درخواست شما ${recipientEmail} از طرف <strong>پالس‌تک (PulseTech)</strong> ارسال شده است.</div>
              <div style="margin-top: 6px;">
                برای انتخاب موضوعات مورد علاقه، تغییر کانال دریافت یا لغو اشتراک، وارد ربات تلگرام شوید و از منو گزینه‌های <strong>«🗂 دسته‌بندی‌ها»</strong> یا <strong>«📬 کانال دریافت»</strong> را انتخاب کنید.
              </div>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
import type { Newsletter, User } from '../types/index.js';

export type EmailNewsletterInput = Partial<Pick<Newsletter, 'title' | 'content_blocks'>> | null;

export type EmailRecipientInput = Partial<Pick<User, 'email'>> | null;

export interface BuiltNewsletterEmail {
  subject: string;
  html: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isCategoryHeader(blockText: string): boolean {
  const trimmed = blockText.trim();
  return !trimmed.includes('\n') && !trimmed.includes('<a ') && /^<b>.*<\/b>$/i.test(trimmed);
}

function formatNewsBlockForEmail(blockText: string): string {
  let html = blockText.trim();

  html = html.replace(
    /^(🔹\s*)?<b>(.*?)<\/b>/i,
    '<div style="font-size: 16px; font-weight: 700; color: #0f172a; margin-bottom: 8px; line-height: 1.6;">$1$2</div>',
  );

  html = html.replace(
    /🔗\s*<a\s+href=(["'])(.*?)\1[^>]*>(.*?)<\/a>/gi,
    '<div style="margin-top: 12px;"><a href="$2" target="_blank" rel="noopener noreferrer" style="display: inline-block; background-color: #eff6ff; color: #1d4ed8; border: 1px solid #bfdbfe; border-radius: 6px; padding: 5px 12px; font-size: 13px; text-decoration: none; font-weight: 600;">🔗 $3 ↗</a></div>',
  );

  html = html.replace(/<a\s+href=(["'])(.*?)\1[^>]*>(.*?)<\/a>/gi, (match) => {
    if (match.includes('display: inline-block')) {
      return match;
    }
    return match.replace(
      /<a\s+href=(["'])(.*?)\1[^>]*>(.*?)<\/a>/i,
      '<a href="$2" target="_blank" rel="noopener noreferrer" style="color: #2563eb; text-decoration: none; font-weight: 600;">$3 ↗</a>',
    );
  });

  html = html.replace(/<\/div>\n+/g, '</div>');
  html = html.replace(/\n+<div style="margin-top: 12px;">/g, '<div style="margin-top: 12px;">');
  html = html.replace(/\n/g, '<br>');

  return html;
}

export function buildNewsletterEmail(
  newsletter: EmailNewsletterInput,
  user: EmailRecipientInput = {},
): BuiltNewsletterEmail {
  const rawTitle = newsletter?.title?.trim() || 'خبرنامه روزانه تکنولوژی PulseTech';
  const safeTitle = escapeHtml(rawTitle);
  const blocks = Array.isArray(newsletter?.content_blocks) ? newsletter.content_blocks : [];

  const todayPersian = new Date().toLocaleDateString('fa-IR', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const cleanBlocks = blocks.map((block) => String(block).trim()).filter(Boolean);

  const blocksHtml =
    cleanBlocks.length > 0
      ? cleanBlocks
          .map((block, index) => {
            if (isCategoryHeader(block)) {
              const categoryTitle = block.replace(/^<b>|<\/b>$/gi, '').trim();
              const topMargin = index === 0 ? '4px' : '26px';

              return `
                <div style="margin-top: ${topMargin}; margin-bottom: 12px; background-color: #1e293b; color: #ffffff; border-right: 5px solid #38bdf8; border-radius: 8px; padding: 11px 16px; font-size: 15.5px; font-weight: 700; line-height: 1.5;">
                  ${categoryTitle}
                </div>
              `;
            }

            return `
              <div style="background-color: #ffffff; border: 1px solid #e2e8f0; border-right: 4px solid #2563eb; border-radius: 10px; padding: 18px 20px; margin-bottom: 14px; line-height: 1.85; font-size: 14.5px; color: #334155;">
                ${formatNewsBlockForEmail(block)}
              </div>
            `;
          })
          .join('')
      : `<div style="background-color: #ffffff; border-radius: 10px; padding: 20px; color: #475569; text-align: center;">محتوایی برای این شماره ثبت نشده است.</div>`;

  const recipientEmail = user?.email ? `(${escapeHtml(user.email)})` : '';

  const html = `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f1f5f9; font-family: Tahoma, 'Vazirmatn', Arial, sans-serif; direction: rtl; text-align: right;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #f1f5f9; padding: 24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 640px; width: 100%;">
          
          <tr>
            <td style="background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%); background-color: #0f172a; border-radius: 14px; padding: 28px 24px; text-align: right; color: #ffffff;">
              <div style="font-size: 12.5px; color: #93c5fd; margin-bottom: 8px; letter-spacing: 0.4px; font-weight: 600;">
                ⚡ PULSETECH DAILY DIGEST
              </div>
              <h1 style="margin: 0 0 10px 0; font-size: 22px; line-height: 1.5; font-weight: 700; color: #ffffff;">
                📰 ${safeTitle}
              </h1>
              <div style="font-size: 13.5px; color: #cbd5e1; line-height: 1.6;">
                📅 ${todayPersian}
              </div>
            </td>
          </tr>

          <tr><td style="height: 14px;"></td></tr>

          <tr>
            <td>
              ${blocksHtml}
            </td>
          </tr>

          <tr><td style="height: 8px;"></td></tr>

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

  return {
    subject: `📰 ${rawTitle} (${todayPersian})`,
    html,
  };
}

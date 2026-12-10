const MAX_TELEGRAM_LENGTH = 3900;
const CATEGORY_HEADER_MAP = [
    { key: 'ai', keywords: ['هوش مصنوعی', 'ai'] },
    { key: 'frontend', keywords: ['فرانت‌اند', 'اکوسیستم وب', 'frontend'] },
    { key: 'backend', keywords: ['بک‌اند', 'دیتابیس', 'backend'] },
    { key: 'devops', keywords: ['دواپس', 'زیرساخت کلود', 'کلود', 'devops'] },
    { key: 'security', keywords: ['امنیت سایبری', 'آسیب‌پذیری', 'security'] },
    { key: 'tools', keywords: ['ابزارها', 'کتابخانه‌ها', 'ترفندهای توسعه', 'tools'] },
];
function detectCategoryKeyFromHeader(blockText) {
    const trimmed = String(blockText).trim();
    const isHeader = !trimmed.includes('\n') &&
        !trimmed.includes('<a ') &&
        /^<b>.*<\/b>$/i.test(trimmed);
    if (!isHeader)
        return null;
    const plain = trimmed.replace(/^<b>|<\/b>$/gi, '').toLowerCase();
    for (const entry of CATEGORY_HEADER_MAP) {
        if (entry.keywords.some((kw) => plain.includes(kw))) {
            return entry.key;
        }
    }
    return 'unknown';
}
export function filterNewsletterForUser(newsletter, subscribedCategories) {
    const blocks = Array.isArray(newsletter?.content_blocks)
        ? newsletter.content_blocks
        : [];
    if (!Array.isArray(subscribedCategories) || subscribedCategories.length === 0) {
        return newsletter;
    }
    const allowedSet = new Set(subscribedCategories);
    const filteredBlocks = [];
    let currentCategoryKey = null;
    let includeCurrentSection = true;
    for (const block of blocks) {
        const detectedKey = detectCategoryKeyFromHeader(block);
        if (detectedKey !== null) {
            currentCategoryKey = detectedKey;
            includeCurrentSection =
                detectedKey === 'unknown' || allowedSet.has(detectedKey);
        }
        if (includeCurrentSection) {
            filteredBlocks.push(block);
        }
    }
    return {
        ...newsletter,
        content_blocks: filteredBlocks,
    };
}
export function buildTelegramMessages(newsletter) {
    const header = `📰 <b>${newsletter.title}</b>\n\n`;
    const blocks = Array.isArray(newsletter.content_blocks)
        ? newsletter.content_blocks
        : [];
    if (blocks.length === 0) {
        return [header.trim()];
    }
    const messages = [];
    let currentMessage = header;
    for (const block of blocks) {
        const cleanBlock = String(block).trim();
        if (!cleanBlock)
            continue;
        if (currentMessage.length + cleanBlock.length + 2 > MAX_TELEGRAM_LENGTH) {
            if (currentMessage.trim().length > 0) {
                messages.push(currentMessage.trim());
            }
            currentMessage = cleanBlock + '\n\n';
        }
        else {
            currentMessage += cleanBlock + '\n\n';
        }
    }
    if (currentMessage.trim().length > 0) {
        messages.push(currentMessage.trim());
    }
    return messages;
}

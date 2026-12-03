import {Keyboard} from 'grammy';

export const USER_BUTTONS = {
    STATUS: '📊 وضعیت اشتراک',
    LATEST_NEWS: '📰 آخرین خبرنامه',
    DELIVERY_CHANNEL: '📬 کانال دریافت',
    STOP: '🔕 لغو اشتراک',
    START_AGAIN: '🔔 فعال‌سازی مجدد',
    HELP: '📌 راهنما',
    CONTACT_ADMIN: '🎧 پشتیبانی',   
}

export function buildUserKeyboard (isActive = true){
    const kb = new Keyboard()
    .text(USER_BUTTONS.STATUS)
    .text(USER_BUTTONS.LATEST_NEWS)
    .row()
    .text(USER_BUTTONS.DELIVERY_CHANNEL);
    if(isActive){
        kb.text(USER_BUTTONS.STOP)
    } else{
        kb.text(USER_BUTTONS.START_AGAIN)
    }

    return kb
    .row()
    .text(USER_BUTTONS.HELP)
    .text(USER_BUTTONS.CONTACT_ADMIN)
    .resized()
    .persistent();
}
import {TLocale} from './types';


/**
 * 取得 localStorage；無法使用時回傳 null
 * 存取 `window.localStorage` 本身就可能丟例外（隱私模式、停用 cookie / 網站資料、sandbox iframe 會丟 SecurityError），
 * SSR 環境則沒有 window
 */
const getStorage = (): Storage | null => {
    try {
        if (typeof window === 'undefined') return null;
        return window.localStorage ?? null;
    } catch {
        return null;
    }
};


/**
 * 讀取已保存的語系；無法讀取時回傳 null（由呼叫端退回預設語系）
 * @param persistKey
 */
export const getPersistLocale = (persistKey: string): TLocale | null => {
    try {
        return getStorage()?.getItem(persistKey) || null;
    } catch {
        return null;
    }
};


/**
 * 保存語系；無法寫入時（停用、配額已滿 QuotaExceededError）略過，不影響語系切換
 * @param persistKey
 * @param locale
 */
export const setPersistLocale = (persistKey: string, locale: TLocale): void => {
    try {
        getStorage()?.setItem(persistKey, locale);
    } catch {
        // 保存失敗只代表下次進站不會記得語系，不應中斷畫面
    }
};

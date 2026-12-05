import {TLocale} from './types';


/**
 * 取得 localStorage；SSR 環境沒有 window 時回傳 null
 * 注意：存取 `window.localStorage` 本身就可能丟例外（隱私模式、停用 cookie / 網站資料、sandbox iframe 會丟 SecurityError），
 * 一律交由呼叫端的 try/catch 處理，只能在 try 區塊內呼叫
 */
const getStorage = (): Storage | null =>
    typeof window === 'undefined' ? null : window.localStorage;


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

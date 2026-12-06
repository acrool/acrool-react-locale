import logger from '@acrool/js-logger';
import React, {ReactNode, useCallback, useEffect, useMemo, useRef, useState} from 'react';

import {LocaleContextProvider} from '../context';
import {formatTranslationMessagesAsync} from '../LocaleAsyncProvider/utils';
import {formatTranslationMessages} from '../server';
import {
    TI18nTexts,
    TLocale,
    TLocaleDictionaries,
    TLocaleDictionariesOrAsync,
    TOnChangeLocale,
    TRenderLoading,
} from '../types';
import useFormatMessage from '../useFormatMessage';


/** 翻譯還沒載入時用的空物件（固定同一個，避免每次 render 產生新的翻譯函式） */
const NO_MESSAGES: TI18nTexts = {};

interface ILoaded {
    locale: TLocale
    messages: TI18nTexts
}

interface IProps {
    /** 目前語系，由外部決定（例如 redux、路由）；改變時載入對應的翻譯 */
    locale: TLocale
    /** 各語系的翻譯：同步的物件，或回傳 Promise 的載入函式（動態 import） */
    localeDictionaries: TLocaleDictionariesOrAsync
    /** localeDictionaries 沒有 locale 時改用的語系 */
    defaultLocale: TLocale
    children: ReactNode
    /** 子元件呼叫 useLocale().setLocale() 時通知外部；語系要由外部更新 locale 才會切換 */
    onChangeLocale?: TOnChangeLocale
    /** 有給時，第一份翻譯載入前改渲染它；沒給時直接渲染 children（t() 回傳 def 或 key） */
    renderLoading?: TRenderLoading
    ignoreMissingLocaleMessage?: boolean
}


/**
 * 同步的翻譯直接取用（第一次渲染就有翻譯）；非同步的回傳 null，交給 effect 載入
 * @param locale
 * @param defaultLocale
 * @param localeDictionaries
 */
const getSyncMessages = (locale: TLocale, defaultLocale: TLocale, localeDictionaries: TLocaleDictionariesOrAsync): ILoaded | null => {
    const dictionary = localeDictionaries[locale] ?? localeDictionaries[defaultLocale];
    if (typeof dictionary !== 'object') {
        return null;
    }
    return {locale, messages: formatTranslationMessages(locale, defaultLocale, localeDictionaries as TLocaleDictionaries)};
};


/**
 * Controlled Locale Provider
 *
 * 語系由外部的 `locale` 決定，套件不保存語系、不碰 localStorage / window（可在 iframe、隱私模式、SSR 使用）。
 * - 翻譯可以是同步物件或非同步載入函式；非同步時預設**不擋渲染**，載入前 t() 回傳 def 或 key
 * - 切換語系時沿用前一份翻譯直到新的載入完成；過期的載入結果會被忽略
 * - 載入失敗時保留目前的翻譯並輸出警告，不丟例外
 * - `localeDictionaries` 只在 `locale` 改變時讀取最新的值
 *
 * @param locale
 * @param localeDictionaries
 * @param defaultLocale
 * @param children
 * @param onChangeLocale
 * @param renderLoading
 * @param ignoreMissingLocaleMessage
 */
const ControlledLocaleProvider = ({
    locale,
    localeDictionaries,
    defaultLocale,
    children,
    onChangeLocale,
    renderLoading,
    ignoreMissingLocaleMessage = false,
}: IProps) => {
    const [loaded, setLoaded] = useState<ILoaded | null>(() => getSyncMessages(locale, defaultLocale, localeDictionaries));

    const latestRef = useRef({localeDictionaries, defaultLocale, onChangeLocale, loadedLocale: loaded?.locale});
    latestRef.current = {localeDictionaries, defaultLocale, onChangeLocale, loadedLocale: loaded?.locale};

    useEffect(() => {
        const latest = latestRef.current;
        if (latest.loadedLocale === locale) {
            return;
        }

        let active = true;
        formatTranslationMessagesAsync(locale, latest.defaultLocale, latest.localeDictionaries)
            .then(messages => {
                if (active) {
                    setLoaded({locale, messages});
                }
            })
            .catch((error: unknown) => {
                if (active) {
                    logger.warning('@acrool/react-locale', `failed to load locale \`${locale}\``, error);
                }
            });

        return () => {
            active = false;
        };
    }, [locale]);

    const setLocale = useCallback((newLocale: TLocale) => {
        latestRef.current.onChangeLocale?.(newLocale);
    }, []);

    const translate = useFormatMessage({
        locale,
        defaultLocale,
        messages: loaded?.messages ?? NO_MESSAGES,
        // 第一份翻譯載入前一定找不到翻譯，不輸出 MISSING_TRANSLATION
        ignoreMissingLocaleMessage: ignoreMissingLocaleMessage || loaded === null,
    });

    const value = useMemo(() => ({locale, setLocale, formatMessage: translate}), [locale, setLocale, translate]);

    return <LocaleContextProvider value={value}>
        {loaded === null && renderLoading ? renderLoading() : children}
    </LocaleContextProvider>;
};

export default ControlledLocaleProvider;

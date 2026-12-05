import React, {ReactNode, useEffect, useState} from 'react';

import {getPersistLocale, setPersistLocale} from '../storage';
import {TLocale, TLocaleDictionariesAsync, TOnChangeLocale, TRenderLoading} from '../types';
import OriginLocaleAsyncProvider from './OriginLocaleAsyncProvider';


interface IProps{
    localeDictionaries: TLocaleDictionariesAsync
    children: ReactNode
    defaultLocale: TLocale
    persistKey?: string
    onChangeLocale?: TOnChangeLocale
    ignoreMissingLocaleMessage?: boolean
    renderLoading?: TRenderLoading
}


/**
 * State Control Locale Provider
 * @param localeDictionaries
 * @param defaultLocale
 * @param persistKey
 * @param children
 * @param onChangeLocale 當語系異動時
 * @param ignoreMissingLocaleMessage
 * @param renderLoading
 */
const LocaleAsyncProvider = ({
    localeDictionaries,
    defaultLocale,
    persistKey = 'persist:acrool-locale',
    children,
    onChangeLocale,
    ignoreMissingLocaleMessage,
    renderLoading,
}: IProps) => {
    // 只在初次渲染讀取一次；localStorage 無法使用時退回預設語系
    const [locale, setLocale] = useState<TLocale>(() => getPersistLocale(persistKey) || defaultLocale);

    useEffect(() => {
        // 同步語系到瀏覽器中
        setPersistLocale(persistKey, locale);

        if(onChangeLocale){
            onChangeLocale(locale);
        }
    }, [locale]);

    return <OriginLocaleAsyncProvider
        locale={locale}
        onChangeLocale={setLocale}
        defaultLocale={defaultLocale}
        renderLoading={renderLoading}
        ignoreMissingLocaleMessage={ignoreMissingLocaleMessage}
        localeDictionaries={localeDictionaries}
    >
        {children}
    </OriginLocaleAsyncProvider>;
};

export default LocaleAsyncProvider;

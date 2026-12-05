import {act, renderHook, waitFor} from '@testing-library/react';
import React, {ReactNode} from 'react';

import {useLocale} from './hook';
import {LocaleAsyncProvider} from './LocaleAsyncProvider';
import {LocaleProvider} from './LocaleProvider';
import {getPersistLocale, setPersistLocale} from './storage';


const KEY = 'persist:acrool-locale';

const localeDictionaries = {
    'zh-TW': {common: {'common.hello': '你好'}},
    'en-US': {common: {'common.hello': 'Hi'}},
};

const localeDictionariesAsync = {
    'zh-TW': async () => localeDictionaries['zh-TW'],
    'en-US': async () => localeDictionaries['en-US'],
};

/** 讓 localStorage 的讀寫丟例外（隱私模式、停用網站資料、配額已滿） */
const breakStorageMethods = () => {
    const error = new DOMException('The operation is insecure.', 'SecurityError');
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw error; });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw error; });
};

/** 讓存取 window.localStorage 本身就丟例外（sandbox iframe、Chrome 封鎖第三方網站資料） */
const breakStorageAccess = () => {
    jest.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
        throw new DOMException('Access is denied for this document.', 'SecurityError');
    });
};

describe('storage', () => {
    beforeEach(() => {
        window.localStorage.clear();
    });
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('可正常讀寫語系', () => {
        expect(getPersistLocale(KEY)).toBeNull();
        setPersistLocale(KEY, 'en-US');
        expect(getPersistLocale(KEY)).toBe('en-US');
    });

    it('getItem / setItem 丟例外時不往外拋', () => {
        breakStorageMethods();
        expect(getPersistLocale(KEY)).toBeNull();
        expect(() => setPersistLocale(KEY, 'en-US')).not.toThrow();
    });

    it('存取 window.localStorage 丟例外時不往外拋', () => {
        breakStorageAccess();
        expect(getPersistLocale(KEY)).toBeNull();
        expect(() => setPersistLocale(KEY, 'en-US')).not.toThrow();
    });
});

describe.each([
    ['LocaleProvider', ({children}: {children: ReactNode}) => (
        <LocaleProvider localeDictionaries={localeDictionaries} defaultLocale="zh-TW" ignoreMissingLocaleMessage>
            {children}
        </LocaleProvider>
    )],
    ['LocaleAsyncProvider', ({children}: {children: ReactNode}) => (
        <LocaleAsyncProvider localeDictionaries={localeDictionariesAsync} defaultLocale="zh-TW" ignoreMissingLocaleMessage>
            {children}
        </LocaleAsyncProvider>
    )],
])('%s 在 localStorage 無法使用時', (_name, wrapper) => {

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it.each([
        ['getItem / setItem 丟例外', breakStorageMethods],
        ['存取 window.localStorage 丟例外', breakStorageAccess],
    ])('%s：退回預設語系且仍可切換', async (_case, breakStorage) => {
        breakStorage();
        const {result} = renderHook(() => useLocale(), {wrapper});
        await waitFor(() => expect(result.current?.t('common.hello')).toBe('你好'));
        expect(result.current.locale).toBe('zh-TW');

        act(() => {
            result.current.setLocale('en-US');
        });
        await waitFor(() => expect(result.current?.t('common.hello')).toBe('Hi'));
        expect(result.current.locale).toBe('en-US');
    });
});

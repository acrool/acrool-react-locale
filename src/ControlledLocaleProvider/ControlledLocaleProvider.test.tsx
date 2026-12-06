import {act, render, renderHook, screen, waitFor} from '@testing-library/react';
import React, {ReactNode} from 'react';

import {useLocale} from '../hook';
import {TI18nGroupTexts, TLocaleDictionaries, TLocaleDictionariesOrAsync} from '../types';
import ControlledLocaleProvider from './ControlledLocaleProvider';


const zhTW: TI18nGroupTexts = {common: {'common.hello': '你好', 'common.greet': '哈囉, {name}!'}};
const enUS: TI18nGroupTexts = {common: {'common.hello': 'Hi', 'common.greet': 'Hello, {name}!'}};

const syncDictionaries: TLocaleDictionaries = {'zh-TW': zhTW, 'en-US': enUS};

/** 可以手動決定何時載入完成的非同步翻譯 */
const createDeferredDictionaries = () => {
    const resolvers: Record<string, (texts: TI18nGroupTexts) => void> = {};
    const rejecters: Record<string, (error: unknown) => void> = {};
    const loader = jest.fn((code: string) => () => new Promise<TI18nGroupTexts>((resolve, reject) => {
        resolvers[code] = resolve;
        rejecters[code] = reject;
    }));
    const dictionaries: TLocaleDictionariesOrAsync = {'zh-TW': loader('zh-TW'), 'en-US': loader('en-US')};
    return {
        dictionaries,
        resolve: (code: string, texts: TI18nGroupTexts) => act(async () => resolvers[code](texts)),
        reject: (code: string, error: unknown) => act(async () => rejecters[code](error)),
    };
};

interface IWrapperProps {
    locale: string
    dictionaries: TLocaleDictionariesOrAsync
    onChangeLocale?: (locale: string) => void
    renderLoading?: () => ReactNode
}

/** 讓 renderHook 可以用 rerender 改 locale */
const renderLocale = (initialProps: IWrapperProps) => {
    let props = initialProps;
    const wrapper = ({children}: {children: ReactNode}) => (
        <ControlledLocaleProvider
            locale={props.locale}
            localeDictionaries={props.dictionaries}
            defaultLocale="en-US"
            onChangeLocale={props.onChangeLocale}
            renderLoading={props.renderLoading}
        >
            {children}
        </ControlledLocaleProvider>
    );
    const result = renderHook(() => useLocale(), {wrapper});
    return {
        ...result,
        setProps: (next: Partial<IWrapperProps>) => {
            props = {...props, ...next};
            result.rerender();
        },
    };
};

describe('ControlledLocaleProvider', () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('同步翻譯在第一次渲染就可以使用', () => {
        const {result} = renderLocale({locale: 'zh-TW', dictionaries: syncDictionaries});
        expect(result.current.locale).toBe('zh-TW');
        expect(result.current.t('common.hello')).toBe('你好');
        expect(result.current.t('common.greet', {args: {name: '小明'}})).toBe('哈囉, 小明!');
    });

    it('locale 由外部改變時切換翻譯', async () => {
        const {result, setProps} = renderLocale({locale: 'zh-TW', dictionaries: syncDictionaries});
        setProps({locale: 'en-US'});
        expect(result.current.locale).toBe('en-US');
        await waitFor(() => expect(result.current.t('common.hello')).toBe('Hi'));
    });

    it('localeDictionaries 沒有該語系時改用 defaultLocale', () => {
        jest.spyOn(console, 'log').mockImplementation(() => undefined);
        const {result} = renderLocale({locale: 'ja-JP', dictionaries: syncDictionaries});
        expect(result.current.t('common.hello')).toBe('Hi');
    });

    it('setLocale() 只通知 onChangeLocale，語系由外部決定', () => {
        const onChangeLocale = jest.fn();
        const {result} = renderLocale({locale: 'zh-TW', dictionaries: syncDictionaries, onChangeLocale});
        act(() => {
            result.current.setLocale('en-US');
        });
        expect(onChangeLocale).toHaveBeenCalledWith('en-US');
        expect(result.current.locale).toBe('zh-TW');
        expect(result.current.t('common.hello')).toBe('你好');
    });

    it('不讀寫 localStorage', () => {
        const getItem = jest.spyOn(Storage.prototype, 'getItem');
        const setItem = jest.spyOn(Storage.prototype, 'setItem');
        const {setProps} = renderLocale({locale: 'zh-TW', dictionaries: syncDictionaries});
        setProps({locale: 'en-US'});
        expect(getItem).not.toHaveBeenCalled();
        expect(setItem).not.toHaveBeenCalled();
    });

    describe('非同步翻譯', () => {
        it('沒有 renderLoading 時不擋渲染：載入前 t() 回傳 def 或 key，且不輸出 MISSING_TRANSLATION', async () => {
            const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
            const {dictionaries, resolve} = createDeferredDictionaries();
            render(
                <ControlledLocaleProvider locale="zh-TW" localeDictionaries={dictionaries} defaultLocale="en-US">
                    <span>child</span>
                </ControlledLocaleProvider>
            );
            expect(screen.getByText('child')).toBeTruthy();

            const {result} = renderLocale({locale: 'zh-TW', dictionaries});
            expect(result.current.t('common.hello')).toBe('common.hello');
            expect(result.current.t('common.hello', {def: '...'})).toBe('...');
            expect(log).not.toHaveBeenCalled();

            await resolve('zh-TW', zhTW);
            expect(result.current.t('common.hello')).toBe('你好');
        });

        it('有 renderLoading 時，第一份翻譯載入前改渲染它', async () => {
            const {dictionaries, resolve} = createDeferredDictionaries();
            render(
                <ControlledLocaleProvider
                    locale="zh-TW"
                    localeDictionaries={dictionaries}
                    defaultLocale="en-US"
                    renderLoading={() => <span>loading</span>}
                >
                    <span>child</span>
                </ControlledLocaleProvider>
            );
            expect(screen.getByText('loading')).toBeTruthy();
            expect(screen.queryByText('child')).toBeNull();

            await resolve('zh-TW', zhTW);
            expect(screen.getByText('child')).toBeTruthy();
        });

        it('切換語系時沿用前一份翻譯，直到新的載入完成', async () => {
            const {dictionaries, resolve} = createDeferredDictionaries();
            const {result, setProps} = renderLocale({locale: 'zh-TW', dictionaries});
            await resolve('zh-TW', zhTW);

            setProps({locale: 'en-US'});
            expect(result.current.t('common.hello')).toBe('你好');

            await resolve('en-US', enUS);
            expect(result.current.t('common.hello')).toBe('Hi');
        });

        it('快速切換時忽略過期的載入結果', async () => {
            const {dictionaries, resolve} = createDeferredDictionaries();
            const {result, setProps} = renderLocale({locale: 'zh-TW', dictionaries});
            setProps({locale: 'en-US'});

            await resolve('en-US', enUS);
            await resolve('zh-TW', zhTW);
            expect(result.current.t('common.hello')).toBe('Hi');
        });

        it('載入失敗時保留目前的翻譯、輸出警告，不丟例外', async () => {
            const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
            const {dictionaries, resolve, reject} = createDeferredDictionaries();
            const {result, setProps} = renderLocale({locale: 'zh-TW', dictionaries});
            await resolve('zh-TW', zhTW);

            setProps({locale: 'en-US'});
            await reject('en-US', new Error('network'));

            expect(result.current.t('common.hello')).toBe('你好');
            expect(log.mock.calls.flat().join(' ')).toContain('failed to load locale `en-US`');
        });
    });
});

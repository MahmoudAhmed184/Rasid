import { browser } from 'wxt/browser';

import { debugFetchMonitoringSources } from '../../features/monitoring/fetch-platform-html';
import type { JobBatchResult } from '../../features/monitoring/job-batch-publisher';
import type { ProposalGenerator } from '../../features/proposals/generate-proposal';
import {
    getChatBridgeHostPermission,
    hasChatBridgePermission,
    requestChatBridgePermission,
} from '../../shared/browser/permissions';
import { isAllowedAiChatHost, normalizeAiChatUrl } from '../../entities/ai/chat-url';
import type {
    BackgroundMessageHandlerMap,
    BackgroundMessageRequestMap,
    BackgroundMessageResponseMap,
} from './background-messages';
import type { AudioService } from '../../features/notifications/audio-service';
import type { DownloadCleanupService } from '../../features/downloads/download-cleanup-service';
import type { NotificationService } from '../../features/notifications/service';
import type { SignalRManager } from '../../features/realtime/signalr-manager';
import type { OffscreenManager } from '../../features/offscreen/manager';
import type { ExtensionStorage } from '../../shared/storage/extension-storage';
import type { PlatformMonitoringAdapter } from '../../platforms/contracts';
import type { ProposalRepository } from '../../features/proposals/proposal-repository';

const CHATGPT_BRIDGE_SCRIPT_FILE = '/chatgpt-bridge.js';
const TAB_COMPLETE_WAIT_TIMEOUT_MS = 10_000;
const TAB_NAVIGATION_MONITOR_TIMEOUT_MS = 30_000;

interface BackgroundRuntimeHandlerDependencies {
    readonly storage: ExtensionStorage;
    readonly notifications: NotificationService;
    readonly downloads: DownloadCleanupService;
    readonly audio: AudioService;
    readonly offscreen: OffscreenManager;
    readonly signalr: SignalRManager;
    readonly monitoring: readonly PlatformMonitoringAdapter[];
    readonly proposals: ProposalGenerator;
    readonly proposalRepository: Pick<
        ProposalRepository,
        'setPendingBridgePrompt' | 'getPendingBridgePrompt'
    > &
        Partial<Pick<ProposalRepository, 'clearPendingBridgePrompt'>>;
    readonly runPolling: (reason: string) => Promise<JobBatchResult>;
}

function getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

async function ensureChatBridgePermission(chatUrl: string): Promise<boolean | 'unsupported'> {
    if (!browser.permissions?.request && !browser.permissions?.contains) {
        return 'unsupported';
    }

    if (await hasChatBridgePermission(chatUrl)) {
        return true;
    }

    if (!browser.permissions?.request) {
        return 'unsupported';
    }

    return requestChatBridgePermission(chatUrl);
}

function isTabReady(tab?: { status?: string; url?: string }): boolean {
    if (!tab || tab.status !== 'complete') {
        return false;
    }

    if (tab.url) {
        if (
            tab.url === 'about:blank' ||
            tab.url.startsWith('chrome://') ||
            tab.url.startsWith('edge://')
        ) {
            return false;
        }

        try {
            const url = new URL(tab.url);
            return isAllowedAiChatHost(url.hostname);
        } catch {
            return false;
        }
    }

    return true;
}

type WaitForTabCompleteResult =
    { readonly closed: true } | { readonly closed: false; readonly url?: string };

async function waitForTabComplete(
    tabId: number,
    timeoutMs = TAB_COMPLETE_WAIT_TIMEOUT_MS
): Promise<WaitForTabCompleteResult> {
    if (!browser.tabs?.onUpdated && !browser.tabs?.get) {
        return { closed: false };
    }

    if (browser.tabs.get) {
        try {
            const currentTab = await browser.tabs.get(tabId);
            if (isTabReady(currentTab)) {
                return { closed: false, url: currentTab.url };
            }
        } catch {
            // Ignore tab retrieval errors
        }
    }

    return new Promise((resolve) => {
        let settled = false;
        let pollTimer: ReturnType<typeof setInterval> | undefined;

        const cleanup = (result: WaitForTabCompleteResult) => {
            if (settled) {
                return;
            }
            settled = true;
            clearTimeout(timer);
            if (pollTimer) {
                clearInterval(pollTimer);
            }
            if (browser.tabs?.onUpdated?.removeListener) {
                try {
                    browser.tabs.onUpdated.removeListener(onUpdatedListener);
                } catch {
                    // Ignore listener removal errors
                }
            }
            if (browser.tabs?.onRemoved?.removeListener) {
                try {
                    browser.tabs.onRemoved.removeListener(onRemovedListener);
                } catch {
                    // Ignore listener removal errors
                }
            }
            resolve(result);
        };

        const timer = setTimeout(() => {
            cleanup({ closed: false });
        }, timeoutMs);

        const onUpdatedListener = (
            updatedTabId: number,
            changeInfo: { status?: string; url?: string },
            tab?: { status?: string; url?: string }
        ) => {
            if (updatedTabId !== tabId) {
                return;
            }

            if (isTabReady(tab)) {
                cleanup({ closed: false, url: tab?.url ?? changeInfo.url });
                return;
            }

            if (changeInfo.status === 'complete') {
                if (tab && isTabReady(tab)) {
                    cleanup({ closed: false, url: tab.url ?? changeInfo.url });
                    return;
                }

                if (browser.tabs?.get) {
                    void browser.tabs
                        .get(tabId)
                        .then((fetchedTab) => {
                            if (isTabReady(fetchedTab)) {
                                cleanup({ closed: false, url: fetchedTab.url });
                            }
                        })
                        .catch(() => undefined);
                }
            }
        };

        const onRemovedListener = (removedTabId: number) => {
            if (removedTabId === tabId) {
                cleanup({ closed: true });
            }
        };

        if (browser.tabs?.onUpdated?.addListener) {
            browser.tabs.onUpdated.addListener(onUpdatedListener);
        }

        if (browser.tabs?.onRemoved?.addListener) {
            browser.tabs.onRemoved.addListener(onRemovedListener);
        }

        if (browser.tabs?.get) {
            pollTimer = setInterval(() => {
                if (settled) {
                    return;
                }
                void browser.tabs
                    ?.get?.(tabId)
                    .then((tab) => {
                        if (isTabReady(tab)) {
                            cleanup({ closed: false, url: tab.url });
                        }
                    })
                    .catch(() => {
                        // Ignore polling errors
                    });
            }, 100);
        }
    });
}

function monitorBridgeTabNavigation(
    deps: BackgroundRuntimeHandlerDependencies,
    activeMonitors: Map<number, () => void>,
    tabId: number,
    timeoutMs = TAB_NAVIGATION_MONITOR_TIMEOUT_MS
): () => void {
    activeMonitors.get(tabId)?.();

    if (!browser.tabs?.onUpdated?.addListener) {
        return () => undefined;
    }

    let settled = false;
    let injecting = false;

    const cleanup = () => {
        if (settled) {
            return;
        }
        settled = true;
        if (activeMonitors.get(tabId) === cleanup) {
            activeMonitors.delete(tabId);
        }
        clearTimeout(timer);
        if (browser.tabs?.onUpdated?.removeListener) {
            try {
                browser.tabs.onUpdated.removeListener(onUpdatedListener);
            } catch {
                // Ignore listener removal errors
            }
        }
        if (browser.tabs?.onRemoved?.removeListener) {
            try {
                browser.tabs.onRemoved.removeListener(onRemovedListener);
            } catch {
                // Ignore listener removal errors
            }
        }
    };

    const timer = setTimeout(cleanup, timeoutMs);

    const onRemovedListener = (removedTabId: number) => {
        if (removedTabId === tabId) {
            cleanup();
        }
    };

    const onUpdatedListener = (
        updatedTabId: number,
        changeInfo: { status?: string; url?: string },
        tab?: { status?: string; url?: string }
    ) => {
        if (updatedTabId !== tabId || settled || injecting) {
            return;
        }

        const hasStatusComplete = changeInfo.status === 'complete';
        const hasUrlChange = Boolean(changeInfo.url);

        if (!hasStatusComplete && !hasUrlChange) {
            return;
        }

        if (changeInfo.status === 'loading') {
            return;
        }

        const checkAndInject = async () => {
            if (settled || injecting) {
                return;
            }
            injecting = true;

            try {
                let currentTab = tab;
                if ((!currentTab?.url || !currentTab?.status) && browser.tabs?.get) {
                    try {
                        currentTab = await browser.tabs.get(tabId);
                    } catch {
                        // Ignore tab fetch error
                    }
                }

                if (!currentTab || !isTabReady(currentTab) || settled) {
                    return;
                }

                const pending = await deps.proposalRepository.getPendingBridgePrompt();
                if (!pending) {
                    cleanup();
                    return;
                }

                await injectChatBridge(tabId);
            } catch {
                // Script injection may fail if tab was closed or host permissions revoked
            } finally {
                injecting = false;
            }
        };

        void checkAndInject();
    };

    activeMonitors.set(tabId, cleanup);
    browser.tabs.onUpdated.addListener(onUpdatedListener);
    if (browser.tabs?.onRemoved?.addListener) {
        browser.tabs.onRemoved.addListener(onRemovedListener);
    }

    return cleanup;
}

async function resolveCurrentTabUrl(
    tabId: number,
    fallbackUrl?: string
): Promise<string | undefined> {
    if (browser.tabs?.get) {
        try {
            const refreshed = await browser.tabs.get(tabId);
            if (refreshed?.url && isTabReady({ status: 'complete', url: refreshed.url })) {
                return refreshed.url;
            }
        } catch {
            // Ignore tab retrieval errors
        }
    }

    return fallbackUrl;
}

async function resolveChatBridgeTab(chatUrl: string): Promise<{
    readonly tabId: number;
    readonly tabStatus: 'created' | 'focused';
    readonly chatUrl?: string;
}> {
    if (!browser.tabs?.create || !browser.tabs.query || !browser.tabs.update) {
        throw new Error('Tabs API is unavailable.');
    }

    const hostPermission = getChatBridgeHostPermission(chatUrl);
    const existingTabs = await browser.tabs.query({ url: hostPermission });
    let existingTab = existingTabs.find((tab) => typeof tab.id === 'number');

    if (!existingTab) {
        const alternateHost = chatUrl.includes('chatgpt.com') ? 'chat.openai.com' : 'chatgpt.com';
        try {
            const alternateUrl = `https://${alternateHost}/`;
            if (await hasChatBridgePermission(alternateUrl)) {
                const alternateTabs = await browser.tabs.query({
                    url: `https://${alternateHost}/*`,
                });
                existingTab = alternateTabs.find((tab) => typeof tab.id === 'number');
            }
        } catch {
            // Ignore alternate host query error
        }
    }

    if (typeof existingTab?.id === 'number') {
        await browser.tabs.update(existingTab.id, {
            active: true,
        });

        if (typeof existingTab.windowId === 'number' && browser.windows?.update) {
            try {
                await browser.windows.update(existingTab.windowId, { focused: true });
            } catch {
                // Ignore window focus errors
            }
        }

        let resolvedUrl = existingTab.url;
        if (existingTab.status === 'loading') {
            const completed = await waitForTabComplete(existingTab.id);
            if (completed.closed) {
                throw new Error('ChatGPT tab was closed before it finished loading.');
            }
            resolvedUrl =
                completed.url || (await resolveCurrentTabUrl(existingTab.id, resolvedUrl));
        }

        return {
            tabId: existingTab.id,
            tabStatus: 'focused',
            chatUrl: resolvedUrl,
        };
    }

    const createdTab = await browser.tabs.create({
        url: chatUrl,
        active: true,
    });

    if (typeof createdTab.id !== 'number') {
        throw new Error('Created ChatGPT tab did not include an id.');
    }

    if (typeof createdTab.windowId === 'number' && browser.windows?.update) {
        try {
            await browser.windows.update(createdTab.windowId, { focused: true });
        } catch {
            // Ignore window focus errors
        }
    }

    let resolvedUrl = createdTab.url;
    if (!isTabReady(createdTab)) {
        const completed = await waitForTabComplete(createdTab.id);
        if (completed.closed) {
            throw new Error('ChatGPT tab was closed before it finished loading.');
        }
        resolvedUrl = completed.url || (await resolveCurrentTabUrl(createdTab.id, resolvedUrl));
    }

    return {
        tabId: createdTab.id,
        tabStatus: 'created',
        chatUrl: resolvedUrl,
    };
}

async function injectChatBridge(tabId: number): Promise<void> {
    if (!browser.scripting?.executeScript) {
        throw new Error('Scripting API is unavailable.');
    }

    await browser.scripting.executeScript({
        target: {
            tabId,
        },
        files: [CHATGPT_BRIDGE_SCRIPT_FILE],
    });
}

async function openChatBridgePrompt(
    deps: BackgroundRuntimeHandlerDependencies,
    activeMonitors: Map<number, () => void>,
    message: BackgroundMessageRequestMap['openChatBridgePrompt']
): Promise<BackgroundMessageResponseMap['openChatBridgePrompt']> {
    if (!browser.tabs || !browser.permissions || !browser.scripting) {
        return {
            success: false,
            reason: 'unsupported',
        };
    }

    const chatUrl = normalizeAiChatUrl(message.chatUrl);
    let permission: Awaited<ReturnType<typeof ensureChatBridgePermission>>;

    try {
        permission = await ensureChatBridgePermission(chatUrl);
    } catch (error) {
        return {
            success: false,
            reason: 'permission-denied',
            error: getErrorMessage(error),
        };
    }

    if (permission === 'unsupported') {
        return {
            success: false,
            reason: 'unsupported',
        };
    }

    if (!permission) {
        return {
            success: false,
            reason: 'permission-denied',
        };
    }

    let tab: Awaited<ReturnType<typeof resolveChatBridgeTab>>;

    try {
        tab = await resolveChatBridgeTab(chatUrl);
    } catch (error) {
        return {
            success: false,
            reason: 'tab-open-failed',
            error: getErrorMessage(error),
        };
    }

    let stopMonitoring: (() => void) | undefined;

    try {
        const targetChatUrl = tab.chatUrl || chatUrl;
        await deps.proposalRepository.setPendingBridgePrompt(message.prompt, targetChatUrl);
        stopMonitoring = monitorBridgeTabNavigation(deps, activeMonitors, tab.tabId);
        await injectChatBridge(tab.tabId);
    } catch (error) {
        stopMonitoring?.();
        await deps.proposalRepository.clearPendingBridgePrompt?.().catch(() => undefined);
        return {
            success: false,
            reason: 'injection-failed',
            error: getErrorMessage(error),
        };
    }

    return {
        success: true,
        tabId: tab.tabId,
        tabStatus: tab.tabStatus,
        injected: true,
    };
}

async function downloadZip(
    deps: BackgroundRuntimeHandlerDependencies,
    message: BackgroundMessageRequestMap['downloadZip']
): Promise<BackgroundMessageResponseMap['downloadZip']> {
    const zipUrl = await deps.offscreen.request('downloads.create-zip-url', {
        filename: message.filename,
        files: message.files,
    });

    if (!zipUrl.success || !zipUrl.objectUrl || !zipUrl.filename) {
        return {
            success: false,
            error: zipUrl.error ?? 'Failed to create ZIP download URL.',
        };
    }

    let downloadId: number;

    try {
        downloadId = await browser.downloads.download({
            url: zipUrl.objectUrl,
            filename: zipUrl.filename,
            saveAs: true,
        });
    } catch (error) {
        try {
            await deps.offscreen.request('downloads.revoke-object-url', {
                objectUrl: zipUrl.objectUrl,
            });
        } catch (cleanupError) {
            console.warn('[background] failed to revoke offscreen object URL', cleanupError);
        }

        return {
            success: false,
            error: error instanceof Error ? error.message : String(error),
        };
    }

    try {
        await deps.downloads.trackObjectUrlDownload({
            downloadId,
            objectUrl: zipUrl.objectUrl,
            filename: zipUrl.filename,
        });
    } catch (error) {
        console.warn('[background] failed to persist download cleanup record', error);
        try {
            await deps.offscreen.request('downloads.revoke-object-url', {
                objectUrl: zipUrl.objectUrl,
            });
        } catch {
            // Ignore cleanup failure
        }
        return {
            success: true,
            downloadId,
        };
    }

    // Reconcile immediately in case the fast blob download already completed before tracking wrote to storage.
    try {
        if (typeof browser.downloads.search === 'function') {
            const [item] = await browser.downloads.search({ id: downloadId });
            if (item && (item.state === 'complete' || item.state === 'interrupted')) {
                await deps.downloads.reconcilePendingCleanups?.();
            }
        }
    } catch {
        // Ignore unsupported or failed downloads.search; onChanged/alarm cleanup still covers this download.
    }

    return {
        success: true,
        downloadId,
    };
}

export function createBackgroundRuntimeHandlers(
    deps: BackgroundRuntimeHandlerDependencies
): BackgroundMessageHandlerMap {
    const activeBridgeTabMonitors = new Map<number, () => void>();

    return {
        checkNow: () => deps.runPolling('manual-check'),
        async testNotification() {
            await deps.notifications.showTestNotification();
            return { success: true } as const;
        },
        async testSound() {
            void deps.audio.playNotification().catch((error) => {
                console.warn('[background] test sound error:', error);
            });
            return { success: true } as const;
        },
        async updateAlarm(message) {
            if (message.interval !== undefined) {
                await deps.storage.updateSettings({ interval: message.interval });
            }
            await deps.signalr.bootstrap('settings-updated');
            return { success: true } as const;
        },
        async reconnectSignalR() {
            await deps.signalr.reconnect();
            return { success: true } as const;
        },
        async disconnectSignalR() {
            await deps.signalr.disconnect();
            return { success: true } as const;
        },
        debugFetch: async () => {
            const settings = await deps.storage.getSettings();
            const enabledMonitoring = deps.monitoring.filter(
                (adapter) => adapter.resolveFeeds(settings).length > 0
            );

            return debugFetchMonitoringSources(enabledMonitoring);
        },
        generateProposal: (message) => deps.proposals.generate(message.templateId, message.context),
        openChatBridgePrompt: (message) =>
            openChatBridgePrompt(deps, activeBridgeTabMonitors, message),
        downloadZip: (message) => downloadZip(deps, message),
    };
}

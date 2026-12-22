import {
    type PendingDownloadCleanup,
    type StoredNotificationPayload,
    type StoredState,
} from './schema';
import {
    createBrowserSessionStorageClient,
    createBrowserStorageClient,
    type StorageClient,
} from '../browser/storage-client';
import { SNAPSHOT_KEYS, STORAGE_FIELDS } from './storage-keys';
import { createAdminMessageStorage, type AdminMessage } from './modules/admin-message-storage';
import { createDownloadCleanupStorage } from './modules/download-cleanup-storage';
import { createAiSecretStorage } from './modules/ai-secret-storage';
import {
    createMonitoringStorage,
    normalizeMonitoringFields,
    normalizeSeenJobs,
    type IngestedJobsResult,
} from './modules/monitoring-storage';
import { createNotificationPayloadStorage } from './modules/notification-payload-storage';
import { createPromptStorage } from './modules/prompt-storage';
import { createRuntimeStorage, type RuntimeStatePatch } from './modules/runtime-storage';
import {
    createSettingsStorage,
    getLegacySettingsApiKey,
    normalizeSettings,
    sanitizeSettingsForPersistentStorage,
} from './modules/settings-storage';
import { normalizeStoredStateSnapshot } from './snapshot-state';
import { createTrackingStorage } from './modules/tracking-storage';
import type { JobRecord, TrackedProject } from '../../entities/job/model';
import type { ExtensionStats } from '../../entities/monitoring/model';
import type { PromptTemplate } from '../../entities/prompt/model';
import type { RuntimeState, SignalRState } from '../../entities/runtime/model';
import type { ExtensionSettings } from '../../entities/settings/model';
import type { AppLanguage } from '../i18n/types';

export type { IngestedJobsResult } from './modules/monitoring-storage';
export type { RuntimeStatePatch } from './modules/runtime-storage';
export type { AdminMessage } from './modules/admin-message-storage';

export interface ExtensionStorage {
    ensureDefaults(): Promise<StoredState>;
    getSnapshot(): Promise<StoredState>;
    getSettings(): Promise<ExtensionSettings>;
    updateSettings(patch: Partial<ExtensionSettings>): Promise<ExtensionSettings>;
    getNotificationsEnabled(): Promise<boolean>;
    setNotificationsEnabled(enabled: boolean): Promise<boolean>;
    getPrompts(): Promise<PromptTemplate[]>;
    setPrompts(prompts: PromptTemplate[]): Promise<PromptTemplate[]>;
    getProposalTemplate(): Promise<string>;
    setProposalTemplate(template: string): Promise<string>;
    getLanguage(): Promise<AppLanguage>;
    setLanguage(language: AppLanguage): Promise<AppLanguage>;
    getTrackedProjects(): Promise<Record<string, TrackedProject>>;
    setTrackedProjects(
        projects: Record<string, TrackedProject>
    ): Promise<Record<string, TrackedProject>>;
    getRuntimeState(): Promise<RuntimeState>;
    patchRuntimeState(patch: RuntimeStatePatch): Promise<RuntimeState>;
    setSignalRState(state: SignalRState): Promise<SignalRState>;
    getUnseenJobs(jobs: JobRecord[]): Promise<JobRecord[]>;
    rememberJobsWithoutStats(jobs: JobRecord[]): Promise<string[]>;
    ingestJobs(jobs: JobRecord[]): Promise<IngestedJobsResult>;
    mergeRecentJobs(jobs: JobRecord[]): Promise<JobRecord[]>;
    touchLastCheck(reason: string): Promise<ExtensionStats>;
    storeNotificationPayload(
        notificationId: string,
        payload: StoredNotificationPayload
    ): Promise<void>;
    removeNotificationPayload(notificationId: string): Promise<void>;
    consumeNotificationPayload(notificationId: string): Promise<StoredNotificationPayload | null>;
    pruneNotificationPayloads(): Promise<number>;
    storePendingDownloadCleanup(payload: PendingDownloadCleanup): Promise<void>;
    consumePendingDownloadCleanup(downloadId: number): Promise<PendingDownloadCleanup | null>;
    listPendingDownloadCleanups(): Promise<PendingDownloadCleanup[]>;
    pruneExpiredDownloadCleanups(): Promise<PendingDownloadCleanup[]>;
    getAdminMessages(): Promise<AdminMessage[]>;
    storeAdminMessage(msg: AdminMessage): Promise<AdminMessage[]>;
    markAdminMessagesRead(): Promise<void>;
    clearAdminMessages(): Promise<void>;
}

function jsonEqual(left: unknown, right: unknown): boolean {
    return JSON.stringify(left) === JSON.stringify(right);
}

export function createExtensionStorage(
    client: StorageClient = createBrowserStorageClient(),
    secretClient: StorageClient = createBrowserSessionStorageClient()
): ExtensionStorage {
    const aiSecretStorage = createAiSecretStorage(secretClient);
    const settingsStorage = createSettingsStorage(client, aiSecretStorage);
    const promptStorage = createPromptStorage(client);
    const trackingStorage = createTrackingStorage(client);
    const runtimeStorage = createRuntimeStorage(client);
    const monitoringStorage = createMonitoringStorage(client);
    const notificationPayloadStorage = createNotificationPayloadStorage(client);
    const downloadCleanupStorage = createDownloadCleanupStorage(client);
    const adminMessageStorage = createAdminMessageStorage(client);

    async function readSnapshotFields(): Promise<Record<string, unknown>> {
        return client.get(SNAPSHOT_KEYS);
    }

    async function writePatch(patch: Partial<StoredState>): Promise<void> {
        if (Object.keys(patch).length === 0) {
            return;
        }

        await client.set(patch);
    }

    async function getSnapshot(): Promise<StoredState> {
        return normalizeStoredStateSnapshot(await readSnapshotFields());
    }

    async function ensureDefaults(): Promise<StoredState> {
        const raw = await readSnapshotFields();
        const legacyApiKey = getLegacySettingsApiKey(raw.settings);

        if (legacyApiKey) {
            await aiSecretStorage.setAiApiKey(legacyApiKey);
        }

        const normalized = normalizeStoredStateSnapshot(raw);
        const patchEntries: Array<[keyof StoredState, StoredState[keyof StoredState]]> = [];

        for (const key of SNAPSHOT_KEYS) {
            const rawValue = raw[key];
            const normalizedValue = normalized[key];

            if (!jsonEqual(rawValue, normalizedValue)) {
                patchEntries.push([key, normalizedValue]);
            }
        }

        const patch = Object.fromEntries(patchEntries) as Partial<StoredState>;
        await writePatch(patch);
        return normalized;
    }

    let ingestQueue: Promise<void> = Promise.resolve();

    function enqueueIngest<T>(operation: () => Promise<T>): Promise<T> {
        const run = ingestQueue.then(operation);
        ingestQueue = run.then(
            () => undefined,
            () => undefined
        );
        return run;
    }

    async function ingestJobs(jobs: JobRecord[]): Promise<IngestedJobsResult> {
        return enqueueIngest(async () => {
            const raw = await client.get([
                STORAGE_FIELDS.seenJobs,
                STORAGE_FIELDS.recentJobs,
                STORAGE_FIELDS.stats,
                STORAGE_FIELDS.settings,
                STORAGE_FIELDS.notificationsEnabled,
            ]);
            const snapshot = {
                settings: sanitizeSettingsForPersistentStorage(
                    normalizeSettings(raw[STORAGE_FIELDS.settings])
                ),
                notificationsEnabled: raw[STORAGE_FIELDS.notificationsEnabled] !== false,
                ...normalizeMonitoringFields(raw),
            };
            return monitoringStorage.ingestJobs(snapshot, jobs);
        });
    }

    async function getUnseenJobs(jobs: JobRecord[]): Promise<JobRecord[]> {
        const raw = await client.get(STORAGE_FIELDS.seenJobs);
        return monitoringStorage.getUnseenJobs(
            { seenJobs: normalizeSeenJobs(raw[STORAGE_FIELDS.seenJobs]) },
            jobs
        );
    }

    async function rememberJobsWithoutStats(jobs: JobRecord[]): Promise<string[]> {
        return enqueueIngest(async () => {
            const raw = await client.get(STORAGE_FIELDS.seenJobs);
            return monitoringStorage.rememberJobsWithoutStats(
                { seenJobs: normalizeSeenJobs(raw[STORAGE_FIELDS.seenJobs]) },
                jobs
            );
        });
    }

    async function mergeRecentJobs(jobs: JobRecord[]): Promise<JobRecord[]> {
        return enqueueIngest(() => monitoringStorage.mergeRecentJobs(jobs));
    }

    async function touchLastCheck(reason: string): Promise<ExtensionStats> {
        return enqueueIngest(async () => {
            const runtime = await runtimeStorage.patchRuntimeState({
                lastPollingReason: reason,
            });
            return monitoringStorage.touchLastCheck(runtime, reason, { skipRuntimeWrite: true });
        });
    }

    return {
        ensureDefaults,
        getSnapshot,
        getSettings: () => settingsStorage.getSettings(),
        updateSettings: (patch) => settingsStorage.updateSettings(patch),
        getNotificationsEnabled: () => settingsStorage.getNotificationsEnabled(),
        setNotificationsEnabled: (enabled) => settingsStorage.setNotificationsEnabled(enabled),
        getPrompts: () => promptStorage.getPrompts(),
        setPrompts: (prompts) => promptStorage.setPrompts(prompts),
        getProposalTemplate: () => settingsStorage.getProposalTemplate(),
        setProposalTemplate: (template) => settingsStorage.setProposalTemplate(template),
        getLanguage: () => settingsStorage.getLanguage(),
        setLanguage: (lang) => settingsStorage.setLanguage(lang),
        getTrackedProjects: () => trackingStorage.getTrackedProjects(),
        setTrackedProjects: (projects) => trackingStorage.setTrackedProjects(projects),
        getRuntimeState: () => runtimeStorage.getRuntimeState(),
        patchRuntimeState: (patch) => runtimeStorage.patchRuntimeState(patch),
        setSignalRState: (state) => runtimeStorage.setSignalRState(state),
        getUnseenJobs,
        rememberJobsWithoutStats,
        ingestJobs,
        mergeRecentJobs,
        touchLastCheck,
        storeNotificationPayload: (notificationId, payload) =>
            notificationPayloadStorage.storeNotificationPayload(notificationId, payload),
        removeNotificationPayload: (notificationId) =>
            notificationPayloadStorage.removeNotificationPayload(notificationId),
        consumeNotificationPayload: (notificationId) =>
            notificationPayloadStorage.consumeNotificationPayload(notificationId),
        pruneNotificationPayloads: () => notificationPayloadStorage.pruneNotificationPayloads(),
        storePendingDownloadCleanup: (payload) =>
            downloadCleanupStorage.storePendingDownloadCleanup(payload),
        consumePendingDownloadCleanup: (downloadId) =>
            downloadCleanupStorage.consumePendingDownloadCleanup(downloadId),
        listPendingDownloadCleanups: () => downloadCleanupStorage.listPendingDownloadCleanups(),
        pruneExpiredDownloadCleanups: () => downloadCleanupStorage.pruneExpiredDownloadCleanups(),
        getAdminMessages: () => adminMessageStorage.getAdminMessages(),
        storeAdminMessage: (msg) => adminMessageStorage.storeAdminMessage(msg),
        markAdminMessagesRead: () => adminMessageStorage.markAdminMessagesRead(),
        clearAdminMessages: () => adminMessageStorage.clearAdminMessages(),
    };
}

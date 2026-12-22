import { DEFAULT_STATS, MAX_RECENT_JOBS, MAX_SEEN_JOBS, type StoredState } from '../schema';
import type { StorageClient } from '../../browser/storage-client';
import { STORAGE_FIELDS } from '../storage-keys';
import type { JobRecord } from '../../../entities/job/model';
import type { ExtensionStats } from '../../../entities/monitoring/model';
import type { RuntimeState } from '../../../entities/runtime/model';
import type { ExtensionSettings } from '../../../entities/settings/model';
import { getJobRecordKey } from '../../../entities/job/identity';
import { mergeJobs, normalizeJobs, sortJobs } from './job-storage';

function isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

export interface IngestedJobsResult {
    newJobs: JobRecord[];
    seenJobs: string[];
    recentJobs: JobRecord[];
    stats: ExtensionStats;
    settings: ExtensionSettings;
    notificationsEnabled: boolean;
}

function normalizeStats(value: unknown): ExtensionStats {
    if (!isObject(value)) {
        return {
            ...DEFAULT_STATS,
            todayDate: new Date().toDateString(),
        };
    }

    return {
        lastCheck: typeof value.lastCheck === 'string' ? value.lastCheck : null,
        todayCount: Number.isFinite(value.todayCount) ? Number(value.todayCount) : 0,
        todayDate:
            typeof value.todayDate === 'string' && value.todayDate.length > 0
                ? value.todayDate
                : new Date().toDateString(),
    };
}

export function normalizeSeenJobs(value: unknown): string[] {
    return Array.isArray(value)
        ? value
              .map((item) => String(item))
              .filter(Boolean)
              .slice(-MAX_SEEN_JOBS)
        : [];
}

export function normalizeMonitoringFields(
    value: Record<string, unknown>
): Pick<StoredState, 'seenJobs' | 'recentJobs' | 'stats'> {
    return {
        seenJobs: normalizeSeenJobs(value.seenJobs),
        recentJobs: sortJobs(normalizeJobs(value.recentJobs)).slice(0, MAX_RECENT_JOBS),
        stats: normalizeStats(value.stats),
    };
}

function resetDailyStats(stats: ExtensionStats): ExtensionStats {
    if (stats.todayDate === new Date().toDateString()) {
        return stats;
    }

    return {
        ...stats,
        todayCount: 0,
        todayDate: new Date().toDateString(),
    };
}

export interface MonitoringStorageModule {
    getUnseenJobs(snapshot: Pick<StoredState, 'seenJobs'>, jobs: JobRecord[]): JobRecord[];
    rememberJobsWithoutStats(
        snapshot: Pick<StoredState, 'seenJobs'>,
        jobs: JobRecord[]
    ): Promise<string[]>;
    ingestJobs(
        snapshot: Pick<
            StoredState,
            'seenJobs' | 'recentJobs' | 'stats' | 'settings' | 'notificationsEnabled'
        >,
        jobs: JobRecord[]
    ): Promise<IngestedJobsResult>;
    mergeRecentJobs(jobs: JobRecord[]): Promise<JobRecord[]>;
    touchLastCheck(
        runtime: RuntimeState,
        reason: string,
        options?: { readonly skipRuntimeWrite?: boolean }
    ): Promise<ExtensionStats>;
}

export function createMonitoringStorage(client: StorageClient): MonitoringStorageModule {
    return {
        getUnseenJobs(snapshot, jobs) {
            const seenJobs = new Set(snapshot.seenJobs);

            return jobs.filter((job) => job.id && !seenJobs.has(getJobRecordKey(job)));
        },
        async rememberJobsWithoutStats(snapshot, jobs) {
            const seenJobs = new Set(snapshot.seenJobs);

            for (const job of jobs) {
                if (job.id) {
                    seenJobs.add(getJobRecordKey(job));
                }
            }

            const nextSeenJobs = [...seenJobs].slice(-MAX_SEEN_JOBS);
            await client.set({ [STORAGE_FIELDS.seenJobs]: nextSeenJobs });
            return nextSeenJobs;
        },
        async ingestJobs(snapshot, jobs) {
            const seenJobs = new Set(snapshot.seenJobs);
            const newJobs: JobRecord[] = [];

            for (const job of jobs) {
                const jobKey = getJobRecordKey(job);

                if (!job.id || seenJobs.has(jobKey)) {
                    continue;
                }

                seenJobs.add(jobKey);
                newJobs.push(job);
            }

            const recentJobs = mergeJobs(snapshot.recentJobs, jobs);
            const stats = resetDailyStats(snapshot.stats);
            stats.lastCheck = new Date().toISOString();
            stats.todayCount += newJobs.length;

            const nextSeenJobs = [...seenJobs].slice(-MAX_SEEN_JOBS);

            await client.set({
                [STORAGE_FIELDS.seenJobs]: nextSeenJobs,
                [STORAGE_FIELDS.recentJobs]: recentJobs,
                [STORAGE_FIELDS.stats]: stats,
            });

            return {
                newJobs,
                seenJobs: nextSeenJobs,
                recentJobs,
                stats,
                settings: snapshot.settings,
                notificationsEnabled: snapshot.notificationsEnabled,
            };
        },
        async mergeRecentJobs(jobs) {
            const response = await client.get(STORAGE_FIELDS.recentJobs);
            const currentJobs = sortJobs(normalizeJobs(response[STORAGE_FIELDS.recentJobs]));
            const recentJobs = mergeJobs(currentJobs, jobs);

            await client.set({ [STORAGE_FIELDS.recentJobs]: recentJobs });
            return recentJobs;
        },
        async touchLastCheck(runtime, reason, options) {
            const response = await client.get(STORAGE_FIELDS.stats);
            const stats = resetDailyStats(normalizeStats(response[STORAGE_FIELDS.stats]));
            stats.lastCheck = new Date().toISOString();

            if (options?.skipRuntimeWrite) {
                await client.set({
                    [STORAGE_FIELDS.stats]: stats,
                });
            } else {
                await client.set({
                    [STORAGE_FIELDS.stats]: stats,
                    [STORAGE_FIELDS.runtime]: {
                        ...runtime,
                        lastPollingReason: reason,
                    },
                });
            }

            return stats;
        },
    };
}

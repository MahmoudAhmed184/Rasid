import { applyJobFilters } from './job-filters';
import { fetchPlatformFeedJobsResult, hydratePlatformJob } from './fetch-platform-html';
import { delay } from '../../shared/network/delay';
import {
    createFailedJobBatchResult,
    createNoopJobBatchResult,
    publishJobBatch,
    type JobBatchResult,
    type JobNotifier,
} from './job-batch-publisher';
import type { ExtensionStorage } from '../../shared/storage/extension-storage';
import type { JobRecord } from '../../entities/job/model';
import type { PlatformMonitoringAdapter } from '../../platforms/contracts';
import type { PlatformId } from '../../platforms/platform-ids';
import { getJobRecordKey, resolveJobPlatformId } from '../../entities/job/identity';
import { parseJobPostedAt } from '../../shared/parsing/arabic-date';

export const KHAMSAT_PUBLISH_FRESHNESS_HOURS = 48;
const KHAMSAT_PUBLISH_FRESHNESS_WINDOW_MS = KHAMSAT_PUBLISH_FRESHNESS_HOURS * 60 * 60 * 1000;

export const MANUAL_SCAN_TOTAL_BUDGET_MS = 3800;
export const MANUAL_SCAN_FETCH_TIMEOUT_MS = 2000;
export const MANUAL_SCAN_HYDRATION_BUDGET_MS = 1500;
export const MANUAL_SCAN_CONCURRENCY = 4;
export const MAX_MANUAL_SCAN_SYNC_HYDRATION_PER_PLATFORM = 4;

export function isManualMonitoringScan(reason: string): boolean {
    const normalized = reason.toLowerCase();
    return (
        normalized.includes('manual') ||
        normalized.includes('checknow') ||
        normalized.includes('check-now') ||
        normalized.includes('scan')
    );
}

export async function mapConcurrent<T, R>(
    items: readonly T[],
    concurrency: number,
    fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
    if (items.length === 0) {
        return [];
    }
    const results = new Array<R>(items.length);
    let nextIndex = 0;

    async function worker(): Promise<void> {
        while (nextIndex < items.length) {
            const current = nextIndex++;
            results[current] = await fn(items[current], current);
        }
    }

    const workerCount = Math.min(concurrency, items.length);
    const workers = Array.from({ length: workerCount }, () => worker());
    await Promise.all(workers);
    return results;
}

function classifyKhamsatFreshness(
    job: Readonly<JobRecord>,
    now: Date
): 'fresh' | 'stale' | 'retry' {
    const directPostedAt = parseJobPostedAt(job.postedAt, now);
    // Only fall back to job.time when it is not a last-interaction timestamp.
    const fallbackPostedAt =
        !directPostedAt && !job.lastInteractionAt && job.time && !job.time.includes('تفاعل')
            ? parseJobPostedAt(job.time, now)
            : null;
    const postedAt = directPostedAt ?? fallbackPostedAt;

    if (!postedAt) {
        return 'retry';
    }

    return postedAt.getTime() >= now.getTime() - KHAMSAT_PUBLISH_FRESHNESS_WINDOW_MS
        ? 'fresh'
        : 'stale';
}

export async function runPollingCycle(options: {
    storage: ExtensionStorage;
    notifyJobs: JobNotifier;
    reason: string;
    monitoring: readonly PlatformMonitoringAdapter[];
    playNotificationSound?: () => Promise<void>;
}): Promise<JobBatchResult> {
    const { storage, notifyJobs, reason, monitoring, playNotificationSound } = options;
    const scanStartTime = Date.now();
    const isManualScan = isManualMonitoringScan(reason);
    const scanDeadline = isManualScan ? scanStartTime + MANUAL_SCAN_TOTAL_BUDGET_MS : Infinity;
    const snapshot = await storage.getSnapshot();
    const settings = snapshot.settings;
    const attemptedAt = new Date().toISOString();
    const monitoringErrors: Record<string, { message: string; failedAt: string }> = {};
    const lastHydrationTime = new Map<PlatformId, number>();

    if (settings.systemEnabled === false) {
        await storage.touchLastCheck(`${reason}:disabled`);
        return createNoopJobBatchResult('polling', snapshot.seenJobs.length, 'system-disabled');
    }

    const feedJobs = new Map<string, JobRecord>();
    const activeMonitoring = monitoring.filter(
        (adapter) => adapter.resolveFeeds(settings).length > 0
    );

    if (activeMonitoring.length === 0) {
        await storage.touchLastCheck(`${reason}:no-platforms`);
        await storage.patchRuntimeState({
            lastPollingReason: reason,
            lastMonitoringAttemptAt: attemptedAt,
            lastMonitoringErrors: {},
        });
        return createNoopJobBatchResult('polling', snapshot.seenJobs.length, 'no-platforms');
    }

    const successfulPlatforms = new Set<PlatformId>();

    const feedFetchOptions = isManualScan ? { timeoutMs: MANUAL_SCAN_FETCH_TIMEOUT_MS } : undefined;

    await Promise.all(
        activeMonitoring.map(async (adapter) => {
            const feeds = adapter.resolveFeeds(settings);
            const results = await Promise.all(
                feeds.map((url) => fetchPlatformFeedJobsResult(adapter, url, feedFetchOptions))
            );

            for (const result of results) {
                if (result.kind !== 'success') {
                    monitoringErrors[adapter.id] = {
                        message: `${adapter.displayName}: ${result.reason}`,
                        failedAt: attemptedAt,
                    };
                    continue;
                }

                successfulPlatforms.add(adapter.id);

                for (const job of result.jobs) {
                    const jobWithPlatform = {
                        ...job,
                        platformId: job.platformId ?? adapter.id,
                    } satisfies JobRecord;
                    const jobKey = getJobRecordKey(jobWithPlatform);
                    const existingFeedJob = feedJobs.get(jobKey);

                    if (existingFeedJob) {
                        const definedIncoming = Object.fromEntries(
                            Object.entries(jobWithPlatform).filter(
                                ([, value]) => value !== undefined
                            )
                        ) as Partial<JobRecord>;
                        feedJobs.set(jobKey, {
                            ...existingFeedJob,
                            ...definedIncoming,
                        });
                    } else {
                        feedJobs.set(jobKey, jobWithPlatform);
                    }
                }
            }
        })
    );

    if (successfulPlatforms.size === 0) {
        await storage.patchRuntimeState({
            lastPollingReason: `${reason}:fetch-failed`,
            lastMonitoringAttemptAt: attemptedAt,
            lastMonitoringErrors: monitoringErrors,
        });
        return createFailedJobBatchResult(
            'polling',
            snapshot.seenJobs.length,
            'fetch-failed',
            monitoringErrors
        );
    }

    const monitoringById = new Map<PlatformId, PlatformMonitoringAdapter>(
        activeMonitoring.map((adapter) => [adapter.id, adapter])
    );
    const feedJobList = [...feedJobs.values()];
    const rememberWithoutStats: JobRecord[] = [];
    const unseenCandidates = await storage.getUnseenJobs(feedJobList);
    const freshnessNow = new Date(attemptedAt);
    const hydrationDeadline = isManualScan
        ? Math.min(scanDeadline, Date.now() + MANUAL_SCAN_HYDRATION_BUDGET_MS)
        : Infinity;
    const khamsatCandidates = unseenCandidates.filter(
        (job) => resolveJobPlatformId(job) === 'khamsat'
    );
    const otherCandidates = unseenCandidates.filter(
        (job) => resolveJobPlatformId(job) !== 'khamsat'
    );
    const matchingJobs: JobRecord[] = [];

    if (isManualScan && khamsatCandidates.length > 0) {
        const monitoringAdapter = monitoringById.get('khamsat');
        const hydrationResults = await mapConcurrent(
            khamsatCandidates,
            MANUAL_SCAN_CONCURRENCY,
            async (job) => {
                const remainingBudget = hydrationDeadline - Date.now();
                if (remainingBudget <= 200) {
                    return { job, status: 'budget-skipped' as const };
                }
                const timeoutMs = Math.min(MANUAL_SCAN_FETCH_TIMEOUT_MS, remainingBudget);
                const hydrated = monitoringAdapter
                    ? await hydratePlatformJob(monitoringAdapter, job, { timeoutMs })
                    : job;
                const freshness = classifyKhamsatFreshness(hydrated, freshnessNow);
                return {
                    job: hydrated,
                    status: freshness === 'retry' ? ('missing-date' as const) : freshness,
                };
            }
        );

        for (const res of hydrationResults) {
            if (res.status === 'fresh') {
                if (applyJobFilters(res.job, settings)) {
                    matchingJobs.push(res.job);
                } else {
                    rememberWithoutStats.push(res.job);
                }
            } else if (res.status === 'stale') {
                rememberWithoutStats.push(res.job);
            } else if (res.status === 'missing-date') {
                monitoringErrors.khamsat = {
                    message: `Khamsat: missing publish date after detail hydration for job ${res.job.id}.`,
                    failedAt: attemptedAt,
                };
            }
        }
    } else {
        for (const job of khamsatCandidates) {
            const monitoringAdapter = monitoringById.get('khamsat');
            let hydrated = job;
            if (monitoringAdapter) {
                if (monitoringAdapter.hydrationDelayMs) {
                    const last = lastHydrationTime.get('khamsat') ?? 0;
                    const elapsed = Date.now() - last;
                    if (elapsed < monitoringAdapter.hydrationDelayMs) {
                        await delay(monitoringAdapter.hydrationDelayMs - elapsed);
                    }
                }
                hydrated = await hydratePlatformJob(monitoringAdapter, job);
                lastHydrationTime.set('khamsat', Date.now());
            }
            const freshness = classifyKhamsatFreshness(hydrated, freshnessNow);

            if (freshness === 'fresh') {
                if (applyJobFilters(hydrated, settings)) {
                    matchingJobs.push(hydrated);
                } else {
                    rememberWithoutStats.push(hydrated);
                }
                continue;
            }

            if (freshness === 'stale') {
                rememberWithoutStats.push(hydrated);
                continue;
            }

            monitoringErrors.khamsat = {
                message: `Khamsat: missing publish date after detail hydration for job ${job.id}.`,
                failedAt: attemptedAt,
            };
        }
    }

    const otherByPlatform = new Map<PlatformId, JobRecord[]>();
    for (const job of otherCandidates) {
        const platformId = resolveJobPlatformId(job);
        const list = otherByPlatform.get(platformId) ?? [];
        list.push(job);
        otherByPlatform.set(platformId, list);
    }

    const hasDetailDependentFilters =
        Boolean(settings.keywordsInclude.trim()) ||
        Boolean(settings.keywordsExclude.trim()) ||
        settings.minBudget > 0 ||
        settings.minHiringRate > 0 ||
        settings.maxDuration > 0 ||
        settings.minClientAge > 0;

    const otherHydrationResults = await Promise.all(
        [...otherByPlatform.entries()].map(async ([platformId, jobs]) => {
            const monitoringAdapter = monitoringById.get(platformId);
            const matched: JobRecord[] = [];
            const filteredOut: JobRecord[] = [];

            if (isManualScan) {
                const hydratedEntries = await mapConcurrent(
                    jobs,
                    MANUAL_SCAN_CONCURRENCY,
                    async (job, index) => {
                        if (!monitoringAdapter) {
                            return { job, hydrated: true };
                        }
                        if (index >= MAX_MANUAL_SCAN_SYNC_HYDRATION_PER_PLATFORM) {
                            return { job, hydrated: false };
                        }
                        const remainingBudget = hydrationDeadline - Date.now();
                        if (remainingBudget <= 200) {
                            return { job, hydrated: false };
                        }
                        const timeoutMs = Math.min(MANUAL_SCAN_FETCH_TIMEOUT_MS, remainingBudget);
                        return {
                            job: await hydratePlatformJob(monitoringAdapter, job, { timeoutMs }),
                            hydrated: true,
                        };
                    }
                );

                for (const entry of hydratedEntries) {
                    // When detail-dependent filters are active, leave unhydrated budget-skipped
                    // jobs unseen so the next poll can hydrate and evaluate them accurately.
                    if (!entry.hydrated && hasDetailDependentFilters) {
                        continue;
                    }
                    if (applyJobFilters(entry.job, settings)) {
                        matched.push(entry.job);
                    } else {
                        filteredOut.push(entry.job);
                    }
                }

                return { matched, filteredOut };
            }

            for (const job of jobs) {
                let hydrated = job;

                if (monitoringAdapter) {
                    if (monitoringAdapter.hydrationDelayMs) {
                        const last = lastHydrationTime.get(platformId) ?? 0;
                        const elapsed = Date.now() - last;
                        if (elapsed < monitoringAdapter.hydrationDelayMs) {
                            await delay(monitoringAdapter.hydrationDelayMs - elapsed);
                        }
                    }
                    hydrated = await hydratePlatformJob(monitoringAdapter, job);
                    lastHydrationTime.set(platformId, Date.now());
                }

                if (applyJobFilters(hydrated, settings)) {
                    matched.push(hydrated);
                } else {
                    filteredOut.push(hydrated);
                }
            }

            return { matched, filteredOut };
        })
    );

    for (const group of otherHydrationResults) {
        matchingJobs.push(...group.matched);
        rememberWithoutStats.push(...group.filteredOut);
    }

    if (rememberWithoutStats.length > 0) {
        await storage.rememberJobsWithoutStats(rememberWithoutStats);
    }

    const ingested = await storage.ingestJobs(matchingJobs);
    await storage.patchRuntimeState({
        lastPollingReason: reason,
        lastMonitoringAttemptAt: attemptedAt,
        lastMonitoringSuccessAt: attemptedAt,
        lastMonitoringErrors: monitoringErrors,
    });

    const hydratedJobs = ingested.newJobs;

    if (hydratedJobs.length > 0) {
        await storage.mergeRecentJobs(hydratedJobs);
    }

    return publishJobBatch({
        source: 'polling',
        jobs: hydratedJobs,
        totalChecked: ingested.seenJobs.length,
        settings,
        notificationsEnabled: ingested.notificationsEnabled,
        notifyJobs,
        playNotificationSound,
    });
}

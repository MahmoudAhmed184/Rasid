import { MAX_RECENT_JOBS } from '../schema';
import type { JobRecord, ProjectAttachment } from '../../../entities/job/model';
import {
    inferSupportedPlatformIdFromUrl,
    isPlatformId,
    normalizeSupportedPlatformUrl,
} from '../../../entities/platform/model';
import { getJobRecordKey } from '../../../entities/job/identity';
import { parseJobPostedAt } from '../../parsing/arabic-date';

function isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function stripUndefinedFields<T extends object>(record: T): Partial<T> {
    const result: Partial<T> = {};

    for (const [key, value] of Object.entries(record)) {
        if (value !== undefined) {
            (result as Record<string, unknown>)[key] = value;
        }
    }

    return result;
}

export function normalizeText(value: unknown, fallback = ''): string {
    return typeof value === 'string' ? value : fallback;
}

export function normalizeOptionalText(value: unknown): string | undefined {
    return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export function cloneAttachments(
    value: readonly ProjectAttachment[] | undefined
): ProjectAttachment[] | undefined {
    return value?.map((attachment) => ({ ...attachment }));
}

export function normalizeAttachments(value: unknown): ProjectAttachment[] | undefined {
    if (!Array.isArray(value)) {
        return undefined;
    }

    const attachments: ProjectAttachment[] = [];

    for (const attachment of value) {
        if (!isObject(attachment)) {
            continue;
        }

        const safeUrl = normalizeSupportedPlatformUrl(normalizeText(attachment.url));

        if (!safeUrl) {
            continue;
        }

        attachments.push({
            name: normalizeText(attachment.name),
            url: safeUrl,
        });
    }

    return attachments.length > 0 ? attachments : undefined;
}

export function normalizeJob(value: unknown): JobRecord | null {
    if (!isObject(value)) {
        return null;
    }

    const id = normalizeText(value.id);
    const title = normalizeText(value.title);
    const safeUrl = normalizeSupportedPlatformUrl(normalizeText(value.url));

    if (!id || !title || !safeUrl) {
        return null;
    }

    const urlPlatformId = inferSupportedPlatformIdFromUrl(safeUrl);

    if (!urlPlatformId) {
        return null;
    }

    if (isPlatformId(value.platformId) && value.platformId !== urlPlatformId) {
        return null;
    }

    return {
        id,
        title,
        url: safeUrl,
        platformId: urlPlatformId,
        budget: normalizeOptionalText(value.budget),
        description: normalizeOptionalText(value.description),
        duration: normalizeOptionalText(value.duration),
        hiringRate: normalizeOptionalText(value.hiringRate),
        registrationDate: normalizeOptionalText(value.registrationDate),
        status: normalizeOptionalText(value.status),
        communications: normalizeOptionalText(value.communications),
        poster: normalizeOptionalText(value.poster),
        time: normalizeOptionalText(value.time),
        postedAt: normalizeOptionalText(value.postedAt),
        lastInteractionAt: normalizeOptionalText(value.lastInteractionAt),
        bidsText: normalizeOptionalText(value.bidsText),
        category: normalizeOptionalText(value.category),
        clientName: normalizeOptionalText(value.clientName),
        clientType: normalizeOptionalText(value.clientType),
        tags: Array.isArray(value.tags)
            ? value.tags.map((tag) => String(tag)).filter(Boolean)
            : undefined,
        attachments: normalizeAttachments(value.attachments),
    };
}

export function normalizeJobs(value: unknown): JobRecord[] {
    if (!Array.isArray(value)) {
        return [];
    }

    return value.map((job) => normalizeJob(job)).filter((job): job is JobRecord => Boolean(job));
}

function getJobSortTimestamp(job: Readonly<JobRecord>): number {
    const parsed = parseJobPostedAt(job.postedAt);
    return parsed ? parsed.getTime() : Number.NEGATIVE_INFINITY;
}

export function sortJobs(jobs: JobRecord[]): JobRecord[] {
    return [...jobs].sort((left, right) => {
        const leftTs = getJobSortTimestamp(left);
        const rightTs = getJobSortTimestamp(right);

        if (leftTs !== rightTs) {
            return rightTs - leftTs;
        }

        const leftId = Number(left.id);
        const rightId = Number(right.id);
        const leftIsNumeric = Number.isFinite(leftId);
        const rightIsNumeric = Number.isFinite(rightId);

        if (leftIsNumeric !== rightIsNumeric) {
            return leftIsNumeric ? -1 : 1;
        }

        if (leftIsNumeric && rightIsNumeric && leftId !== rightId) {
            return rightId - leftId;
        }

        return right.url.localeCompare(left.url);
    });
}

export function mergeJobs(existing: JobRecord[], incoming: JobRecord[]): JobRecord[] {
    const jobsById = new Map(existing.map((job) => [getJobRecordKey(job), job]));

    for (const job of incoming) {
        if (!job.id) {
            continue;
        }

        const jobKey = getJobRecordKey(job);
        const current = jobsById.get(jobKey);

        jobsById.set(
            jobKey,
            current
                ? {
                      ...current,
                      ...stripUndefinedFields(job),
                  }
                : job
        );
    }

    return sortJobs([...jobsById.values()]).slice(0, MAX_RECENT_JOBS);
}

import type { StorageClient } from '../../browser/storage-client';
import { STORAGE_FIELDS } from '../storage-keys';
import type { TrackedProject } from '../../../entities/job/model';
import { parseQualifiedProjectKey } from '../../../entities/job/identity';
import {
    inferSupportedPlatformIdFromUrl,
    normalizeSupportedPlatformUrl,
    resolvePlatformId,
} from '../../../entities/platform/model';
import {
    cloneAttachments,
    normalizeAttachments,
    normalizeOptionalText,
    normalizeText,
} from './job-storage';

function isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function cloneTrackedProjects(
    value: Readonly<Record<string, TrackedProject>>
): Record<string, TrackedProject> {
    return Object.fromEntries(
        Object.entries(value).map(([id, project]) => [
            id,
            {
                ...project,
                attachments: cloneAttachments(project.attachments),
            },
        ])
    );
}

export function normalizeTrackedProjects(value: unknown): Record<string, TrackedProject> {
    if (!isObject(value)) {
        return {};
    }

    const trackedProjects: Array<readonly [string, TrackedProject]> = [];

    for (const [storageKey, project] of Object.entries(value)) {
        const record = isObject(project) ? project : {};
        const safeUrl = normalizeSupportedPlatformUrl(normalizeText(record.url));

        if (!safeUrl) {
            continue;
        }

        const keyIdentity = parseQualifiedProjectKey(storageKey);
        const normalizedId = normalizeText(record.id) || keyIdentity?.id || storageKey;
        const urlPlatformId = inferSupportedPlatformIdFromUrl(safeUrl);
        const resolvedPlatformId =
            urlPlatformId ??
            resolvePlatformId(record.platformId, {
                url: safeUrl,
                fallback: keyIdentity?.platformId,
            });
        const resolvedStorageKey =
            keyIdentity && keyIdentity.platformId !== resolvedPlatformId
                ? `${resolvedPlatformId}:${normalizedId}`
                : storageKey;

        trackedProjects.push([
            resolvedStorageKey,
            {
                id: normalizedId,
                platformId: resolvedPlatformId,
                title: normalizeText(record.title),
                url: safeUrl,
                status: normalizeOptionalText(record.status),
                communications: normalizeOptionalText(record.communications),
                lastChecked: normalizeOptionalText(record.lastChecked),
                budget: normalizeOptionalText(record.budget),
                duration: normalizeOptionalText(record.duration),
                publishDate: normalizeOptionalText(record.publishDate),
                clientName: normalizeOptionalText(record.clientName),
                tags: normalizeOptionalText(record.tags),
                category: normalizeOptionalText(record.category),
                hiringRate: normalizeOptionalText(record.hiringRate),
                openProjects: normalizeOptionalText(record.openProjects),
                underwayProjects: normalizeOptionalText(record.underwayProjects),
                clientJoined: normalizeOptionalText(record.clientJoined),
                clientType: normalizeOptionalText(record.clientType),
                attachments: normalizeAttachments(record.attachments),
            },
        ] as const);
    }

    return Object.fromEntries(trackedProjects);
}

export interface TrackingStorageModule {
    getTrackedProjects(): Promise<Record<string, TrackedProject>>;
    setTrackedProjects(
        projects: Record<string, TrackedProject>
    ): Promise<Record<string, TrackedProject>>;
}

export function createTrackingStorage(client: StorageClient): TrackingStorageModule {
    return {
        async getTrackedProjects() {
            const response = await client.get(STORAGE_FIELDS.trackedProjects);
            return cloneTrackedProjects(
                normalizeTrackedProjects(response[STORAGE_FIELDS.trackedProjects])
            );
        },
        async setTrackedProjects(projects) {
            const next = normalizeTrackedProjects(projects);
            await client.set({ [STORAGE_FIELDS.trackedProjects]: next });
            return cloneTrackedProjects(next);
        },
    };
}

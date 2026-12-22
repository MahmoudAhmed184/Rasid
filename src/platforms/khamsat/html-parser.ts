import type { JobRecord } from '../../entities/job/model';
import { resolvePlatformUrl } from '../../entities/platform/url';
import { parseSafeDocument } from '../../shared/dom/safe-html';
import { parseJobPostedAt } from '../../shared/parsing/arabic-date';
import { KHAMSAT_SELECTORS, queryAll, queryFirst } from './selectors';

const KHAMSAT_HOSTS = ['khamsat.com'] as const;
const KHAMSAT_BASE_URL = 'https://khamsat.com/';
const KHAMSAT_REQUEST_PATH_PATTERN = /^\/community\/requests\/\d+(?:[-/]|$)/;
const KHAMSAT_REQUEST_ID_PATTERN = /\/community\/requests\/(\d+)/;

function parseDocument(html: string): Document {
    return parseSafeDocument(html);
}

function normalizeText(value: string | null | undefined): string {
    return value?.replace(/\s+/g, ' ').trim() ?? '';
}

function resolveKhamsatRequestUrl(href: string | null): string | null {
    return resolvePlatformUrl(href, {
        baseUrl: KHAMSAT_BASE_URL,
        allowedHosts: KHAMSAT_HOSTS,
        pathPattern: KHAMSAT_REQUEST_PATH_PATTERN,
    });
}

function resolveKhamsatUrl(href: string | null): string | null {
    return resolvePlatformUrl(href, {
        baseUrl: KHAMSAT_BASE_URL,
        allowedHosts: KHAMSAT_HOSTS,
    });
}

function extractKhamsatRequestId(url: string): string | null {
    return new URL(url).pathname.match(KHAMSAT_REQUEST_ID_PATTERN)?.[1] ?? null;
}

function findKhamsatSidebarPublishDate(doc: Document): string {
    const sidebars = queryAll<HTMLElement>(doc, [
        ...KHAMSAT_SELECTORS.project.sidebarContainers,
        '.sidebar',
        '.community-sidebar',
        'aside',
    ]);

    const candidateSelectors = ['span[title]', 'time[datetime]', 'time[title]', '[title]'] as const;

    for (const sidebar of sidebars) {
        for (const selector of candidateSelectors) {
            for (const titledValue of sidebar.querySelectorAll<HTMLElement>(selector)) {
                if (titledValue.tagName === 'A' && titledValue.closest('.sidebar_user')) {
                    continue;
                }

                const metadataRow =
                    titledValue.closest('li, tr, .media, .d-flex, .row, p') ??
                    titledValue.parentElement;
                if (!metadataRow || metadataRow === sidebar) {
                    continue;
                }

                const rowText = normalizeText(metadataRow.textContent);

                if (
                    !rowText.includes('تاريخ النشر') &&
                    !rowText.includes('نشر في') &&
                    !rowText.includes('تاريخ الإضافة')
                ) {
                    continue;
                }

                const resolved =
                    normalizeText(titledValue.getAttribute('title')) ||
                    normalizeText(titledValue.getAttribute('datetime')) ||
                    normalizeText(titledValue.textContent);
                if (resolved) {
                    return resolved;
                }
            }
        }
    }

    return '';
}

export function parseKhamsatListingHtml(html: string): JobRecord[] {
    const doc = parseDocument(html);
    const jobs: JobRecord[] = [];
    const seenIds = new Set<string>();

    doc.querySelectorAll(KHAMSAT_SELECTORS.listing.rows).forEach((row) => {
        const link = queryFirst<HTMLAnchorElement>(row, KHAMSAT_SELECTORS.listing.requestLinks);

        if (!link) {
            return;
        }

        const url = resolveKhamsatRequestUrl(link.getAttribute('href'));
        const id = url ? extractKhamsatRequestId(url) : null;

        if (!url || !id || seenIds.has(id)) {
            return;
        }

        const detailsCell = row.querySelector(KHAMSAT_SELECTORS.listing.detailsCell);
        const ownerLink = detailsCell?.querySelector<HTMLAnchorElement>(
            KHAMSAT_SELECTORS.listing.ownerLink
        );
        const spansWithTitle = Array.from(
            detailsCell?.querySelectorAll<HTMLSpanElement>('.details-list span[title]') ?? []
        );

        let publishTimeSpan: HTMLSpanElement | null = null;
        let lastInteractionSpan: HTMLSpanElement | null = null;

        if (spansWithTitle.length >= 2) {
            publishTimeSpan = spansWithTitle[0];
            lastInteractionSpan = spansWithTitle[1];
        } else if (spansWithTitle.length === 1) {
            const span = spansWithTitle[0];
            const title = span?.getAttribute('title') ?? '';
            const dir = span?.getAttribute('dir');
            const spanText = normalizeText(span?.textContent);

            if (
                title.includes('GMT') ||
                dir === 'ltr' ||
                (!spanText.includes('تفاعل') && title.includes('/'))
            ) {
                publishTimeSpan = span;
            } else {
                lastInteractionSpan = span;
            }
        }

        const rawPublishTitle = normalizeText(publishTimeSpan?.getAttribute('title'));
        const rawPublishText = normalizeText(publishTimeSpan?.textContent);
        const rawInteractionTitle = normalizeText(lastInteractionSpan?.getAttribute('title'));
        const rawInteractionText = normalizeText(lastInteractionSpan?.textContent);

        const publishTime = rawPublishText || rawInteractionText;

        let postedAt: string | undefined;
        if (rawPublishTitle) {
            postedAt = rawPublishTitle;
        } else if (rawPublishText) {
            const parsed = parseJobPostedAt(rawPublishText);
            postedAt = parsed ? parsed.toISOString() : undefined;
        }

        seenIds.add(id);

        jobs.push({
            id,
            platformId: 'khamsat',
            title: normalizeText(link.textContent),
            url,
            poster: normalizeText(ownerLink?.textContent),
            time: publishTime || undefined,
            postedAt,
            lastInteractionAt: rawInteractionTitle || undefined,
        });
    });

    return jobs;
}

export function parseKhamsatProjectHtml(html: string): Partial<JobRecord> | null {
    const doc = parseDocument(html);
    const description =
        KHAMSAT_SELECTORS.project.descriptionCandidates.flatMap((selector) => {
            const texts = [...doc.querySelectorAll<HTMLElement>(selector)]
                .map((element) => normalizeText(element.textContent))
                .filter(Boolean);

            const detailedCandidate = texts.find((text) => text.length >= 80);
            return detailedCandidate ? [detailedCandidate] : texts.slice(0, 1);
        })[0] ?? '';
    const clientName =
        normalizeText(
            queryFirst<HTMLElement>(doc, KHAMSAT_SELECTORS.project.sidebarOwnerLinks)?.textContent
        ) ||
        normalizeText(
            queryFirst<HTMLElement>(doc, KHAMSAT_SELECTORS.project.authorCandidates)?.textContent
        );
    const publishDateEl = queryFirst<HTMLElement>(
        doc,
        KHAMSAT_SELECTORS.project.publishDateCandidates
    );
    const publishDate =
        findKhamsatSidebarPublishDate(doc) ||
        normalizeText(publishDateEl?.getAttribute('datetime') ?? publishDateEl?.textContent);

    const attachments = queryAll<HTMLAnchorElement>(doc, KHAMSAT_SELECTORS.project.attachmentLinks)
        .map((link) => {
            const url = resolveKhamsatUrl(link.getAttribute('href'));
            const name = normalizeText(link.textContent) || normalizeText(url?.split('/').at(-1));

            return {
                name,
                url: url ?? '',
            };
        })
        .filter((attachment) => attachment.url.length > 0);

    if (!description && !clientName && !publishDate && attachments.length === 0) {
        return null;
    }

    return {
        platformId: 'khamsat',
        description: description || undefined,
        clientName: clientName || undefined,
        postedAt: publishDate || undefined,
        attachments: attachments.length > 0 ? attachments : undefined,
    };
}

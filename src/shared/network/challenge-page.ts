const TITLE_SCOPED_MARKERS = ['just a moment', 'attention required'] as const;

const STRUCTURAL_CHALLENGE_MARKERS = [
    'challenge-platform',
    'cf_chl_',
    '__cf_chl_',
    'cf-browser-verification',
    'challenges.cloudflare.com',
    'cf-turnstile',
    'x-amzn-waf-action',
    'token.awswaf.com',
    'awswafintegration',
    'aws-waf-integration',
    "verify that you're not a robot",
    'ddos-guard',
] as const;

type ChallengePageMarker =
    (typeof TITLE_SCOPED_MARKERS)[number] | (typeof STRUCTURAL_CHALLENGE_MARKERS)[number];

const MARKETPLACE_CONTENT_HINTS = [
    'project-row',
    'forum_post',
    'project-box',
    'project-post__body',
    'main-nafez-box-styles',
    'community/requests',
] as const;

export interface ChallengePageMatch {
    readonly marker: ChallengePageMarker;
}

function hasMarketplaceContent(normalizedHtml: string): boolean {
    return MARKETPLACE_CONTENT_HINTS.some((hint) => normalizedHtml.includes(hint));
}

export function detectChallengePage(html: string): ChallengePageMatch | null {
    const normalized = html.trim().toLowerCase();

    if (!normalized) {
        return null;
    }

    const titleMatch = normalized.match(/<title\b[^>]*>([\s\S]*?)<\/title>/);
    const titleText = titleMatch?.[1] ?? '';

    for (const marker of TITLE_SCOPED_MARKERS) {
        if (titleText.includes(marker)) {
            return { marker };
        }
    }

    // If the document contains real marketplace listing/project markup, ignore body mentions
    // of challenge/WAF terms (e.g., job posts asking to integrate Cloudflare Turnstile).
    if (hasMarketplaceContent(normalized)) {
        return null;
    }

    for (const marker of TITLE_SCOPED_MARKERS) {
        if (normalized.includes(marker)) {
            return { marker };
        }
    }

    for (const marker of STRUCTURAL_CHALLENGE_MARKERS) {
        if (normalized.includes(marker)) {
            return { marker };
        }
    }

    return null;
}

export function looksLikeChallengePage(html: string): boolean {
    return detectChallengePage(html) !== null;
}

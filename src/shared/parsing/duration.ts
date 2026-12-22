function normalizeNumerals(text: string): string {
    return text
        .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 1632))
        .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 1776));
}

const YEAR_WORD_PATTERN =
    /(?:^|[\sو])(?:سنة|سنتان|سنتين|سنوات|عام|عامان|عامين|أعوام|اعوام)(?=$|[\s،,.-])/u;
const MONTH_WORD_PATTERN = /(?:^|[\sو])(?:شهر|شهران|شهرين|أشهر|اشهر|شهور)(?=$|[\s،,.-])/u;
const WEEK_WORD_PATTERN =
    /(?:^|[\sو])(?:أسبوع|اسبوع|أسبوعان|اسبوعان|أسبوعين|اسبوعين|أسابيع|اسابيع)(?=$|[\s،,.-])/u;
const DAY_WORD_PATTERN = /(?:^|[\sو])(?:يوم|يومان|يومين|أيام|ايام)(?=$|[\s،,.-])/u;
const SUBDAY_WORD_PATTERN =
    /(?:^|[\sو])(?:ساعة|ساعتان|ساعتين|ساعات|دقيقة|دقيقتان|دقيقتين|دقائق|ثانية|ثانيتان|ثانيتين|ثوان|ثواني|hours?|hrs?|minutes?|mins?|seconds?|secs?)(?=$|[\s،,.-])/iu;

function parseDurationSegmentDays(segment: string): {
    readonly matched: boolean;
    readonly days: number;
} {
    const match = segment.match(/\d+/);
    const amount = match ? Number.parseInt(match[0], 10) : null;

    if (YEAR_WORD_PATTERN.test(segment)) {
        if (amount !== null) {
            return { matched: true, days: amount * 365 };
        }
        if (/(?:^|[\sو])(?:سنتان|سنتين|عامان|عامين)(?=$|[\s،,.-])/u.test(segment)) {
            return { matched: true, days: 730 };
        }
        return { matched: true, days: 365 };
    }

    if (MONTH_WORD_PATTERN.test(segment)) {
        if (amount !== null) {
            return { matched: true, days: amount * 30 };
        }
        if (/(?:^|[\sو])(?:شهران|شهرين)(?=$|[\s،,.-])/u.test(segment)) {
            return { matched: true, days: 60 };
        }
        return { matched: true, days: 30 };
    }

    if (WEEK_WORD_PATTERN.test(segment)) {
        if (amount !== null) {
            return { matched: true, days: amount * 7 };
        }
        if (/(?:^|[\sو])(?:أسبوعان|اسبوعان|أسبوعين|اسبوعين)(?=$|[\s،,.-])/u.test(segment)) {
            return { matched: true, days: 14 };
        }
        return { matched: true, days: 7 };
    }

    if (DAY_WORD_PATTERN.test(segment)) {
        if (amount !== null) {
            return { matched: true, days: amount };
        }
        if (/(?:^|[\sو])(?:يومان|يومين)(?=$|[\s،,.-])/u.test(segment)) {
            return { matched: true, days: 2 };
        }
        return { matched: true, days: 1 };
    }

    if (SUBDAY_WORD_PATTERN.test(segment)) {
        return { matched: true, days: 0 };
    }

    return { matched: false, days: 0 };
}

export function parseDurationDays(durationText: string | null | undefined): number {
    if (!durationText) {
        return 0;
    }

    const text = normalizeNumerals(String(durationText)).replace(/\s+/g, ' ').trim();
    if (!text) {
        return 0;
    }

    const segments = text.split(/(?<=\S)\s+و\s*(?=\S)/);
    let totalDays = 0;
    let matchedAnyUnit = false;

    for (const rawSegment of segments) {
        const segment = rawSegment.trim();
        if (!segment) {
            continue;
        }

        const parsed = parseDurationSegmentDays(segment);
        if (parsed.matched) {
            matchedAnyUnit = true;
            totalDays += parsed.days;
        }
    }

    if (matchedAnyUnit) {
        return totalDays;
    }

    const fallbackMatch = text.match(/\d+/);
    if (fallbackMatch) {
        return Number.parseInt(fallbackMatch[0], 10) || 0;
    }

    return 0;
}

import { describe, expect, it } from 'vitest';

import type { JobRecord } from '../../../../src/entities/job/model';
import { DEFAULT_SETTINGS } from '../../../../src/shared/storage/schema';
import {
    applyJobFilters,
    evaluateJobFilters,
    isQuietHour,
} from '../../../../src/features/monitoring/job-filters';

const baseJob: JobRecord = {
    id: '1',
    platformId: 'mostaql',
    title: 'تطوير تطبيق TypeScript',
    url: 'https://mostaql.com/project/1',
    description: 'مشروع نظيف لبناء إضافة متصفح',
    budget: '$500 - $1000',
    hiringRate: '80%',
    duration: '10 أيام',
    registrationDate: '1 يناير 2025',
};

describe('monitoring job filters', () => {
    it('passes jobs that satisfy all configured thresholds', () => {
        expect(
            applyJobFilters(baseJob, {
                ...DEFAULT_SETTINGS,
                minBudget: 400,
                minHiringRate: 70,
                maxDuration: 10,
                keywordsInclude: 'typescript, extension',
                keywordsExclude: 'wordpress',
                minClientAge: 30,
            })
        ).toBe(true);
    });

    it('returns diagnostic failure codes for filtered jobs', () => {
        const diagnostic = evaluateJobFilters(
            baseJob,
            {
                ...DEFAULT_SETTINGS,
                minBudget: 1200,
                minHiringRate: 90,
                maxDuration: 5,
                keywordsInclude: 'python',
                keywordsExclude: 'متصفح',
                minClientAge: 1000,
            },
            new Date(2026, 4, 22)
        );

        expect(diagnostic.passed).toBe(false);
        expect(diagnostic.failures.map((failure) => failure.code)).toEqual([
            'min-budget',
            'min-hiring-rate',
            'include-keyword',
            'exclude-keyword',
            'max-duration',
            'min-client-age',
        ]);
    });

    it('does not filter out jobs when hiring rate is not applicable or uncalculated', () => {
        const khamsatJob: JobRecord = {
            id: 'k1',
            platformId: 'khamsat',
            title: 'مطلوب تصميم شعار احترافي',
            url: 'https://khamsat.com/community/requests/1',
        };
        const freshMostaqlJob: JobRecord = {
            ...baseJob,
            hiringRate: 'لم يحسب بعد',
        };

        expect(
            applyJobFilters(khamsatJob, {
                ...DEFAULT_SETTINGS,
                minHiringRate: 80,
            })
        ).toBe(true);

        expect(
            applyJobFilters(freshMostaqlJob, {
                ...DEFAULT_SETTINGS,
                minHiringRate: 80,
            })
        ).toBe(true);
    });

    it('matches include and exclude keywords against job tags', () => {
        const taggedJob: JobRecord = {
            id: 't1',
            platformId: 'nafezly',
            title: 'مشروع تطوير موقع',
            url: 'https://nafezly.com/project/t1',
            tags: ['React', 'Next.js', 'Tailwind'],
        };

        expect(
            applyJobFilters(taggedJob, {
                ...DEFAULT_SETTINGS,
                keywordsInclude: 'next.js',
            })
        ).toBe(true);

        expect(
            applyJobFilters(taggedJob, {
                ...DEFAULT_SETTINGS,
                keywordsExclude: 'tailwind',
            })
        ).toBe(false);
    });

    it('supports Arabic commas in keyword lists and ignores delimiter-only keyword strings', () => {
        expect(
            applyJobFilters(baseJob, {
                ...DEFAULT_SETTINGS,
                keywordsInclude: 'بايثون، typescript',
            })
        ).toBe(true);

        expect(
            applyJobFilters(baseJob, {
                ...DEFAULT_SETTINGS,
                keywordsExclude: 'ووردبريس، متصفح',
            })
        ).toBe(false);

        expect(
            applyJobFilters(baseJob, {
                ...DEFAULT_SETTINGS,
                keywordsInclude: ' , ، , ',
                keywordsExclude: ' , ، ',
            })
        ).toBe(true);
    });

    it('handles quiet-hour windows that cross midnight', () => {
        const settings = {
            ...DEFAULT_SETTINGS,
            quietHoursStart: '22:00',
            quietHoursEnd: '06:00',
        };

        expect(isQuietHour(settings, new Date('2026-05-22T23:00:00'))).toBe(true);
        expect(isQuietHour(settings, new Date('2026-05-22T05:30:00'))).toBe(true);
        expect(isQuietHour(settings, new Date('2026-05-22T12:00:00'))).toBe(false);

        // Malformed or empty strings
        expect(
            isQuietHour(
                { ...DEFAULT_SETTINGS, quietHoursStart: '', quietHoursEnd: '06:00' },
                new Date('2026-05-22T05:30:00')
            )
        ).toBe(false);
        expect(
            isQuietHour(
                { ...DEFAULT_SETTINGS, quietHoursStart: 'invalid', quietHoursEnd: '06:00' },
                new Date('2026-05-22T05:30:00')
            )
        ).toBe(false);

        // Identical start and end times should not silence notifications 24/7
        expect(
            isQuietHour(
                { ...DEFAULT_SETTINGS, quietHoursStart: '22:00', quietHoursEnd: '22:00' },
                new Date('2026-05-22T12:00:00')
            )
        ).toBe(false);
        expect(
            isQuietHour(
                { ...DEFAULT_SETTINGS, quietHoursStart: '00:00', quietHoursEnd: '00:00' },
                new Date('2026-05-22T12:00:00')
            )
        ).toBe(false);

        // Out-of-range hours or minutes
        expect(
            isQuietHour(
                { ...DEFAULT_SETTINGS, quietHoursStart: '25:00', quietHoursEnd: '06:00' },
                new Date('2026-05-22T05:30:00')
            )
        ).toBe(false);
        expect(
            isQuietHour(
                { ...DEFAULT_SETTINGS, quietHoursStart: '22:70', quietHoursEnd: '06:00' },
                new Date('2026-05-22T23:00:00')
            )
        ).toBe(false);
        expect(
            isQuietHour(
                { ...DEFAULT_SETTINGS, quietHoursStart: '-1:00', quietHoursEnd: '06:00' },
                new Date('2026-05-22T05:30:00')
            )
        ).toBe(false);
    });
});

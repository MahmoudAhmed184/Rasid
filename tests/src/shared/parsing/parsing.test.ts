import { describe, expect, it } from 'vitest';

import {
    calculateArabicDateAgeDays,
    parseArabicDate,
    parseJobPostedAt,
} from '../../../../src/shared/parsing/arabic-date';
import { parseDurationDays } from '../../../../src/shared/parsing/duration';
import {
    parseBudgetCeiling,
    parseBudgetFloor,
    parseHiringRate,
} from '../../../../src/shared/parsing/numbers';

describe('shared parsing helpers', () => {
    it.each([
        ['range dollars', '$100 - $250', 100, 250],
        ['arabic currency label', 'من 50 إلى 75 دولار', 50, 75],
        ['eastern arabic numerals', 'من ٥٠ إلى ١٠٠ دولار', 50, 100],
        ['arabic comma separated', '١،٥٠٠ - ٢،٠٠٠ دولار', 1500, 2000],
        ['arabic thousands separator', '١٬٥٠٠ - ٢٬٠٠٠ دولار', 1500, 2000],
        ['persian numerals', '۵۰ - ۱۰۰ دولار', 50, 100],
        ['arabic decimal separator', '١٫٥ - ٢٫٥ دولار', 1.5, 2.5],
        ['comma separated', '1,500 - 2,000 USD', 1500, 2000],
        ['empty', '', 0, 0],
        ['nullish', null, 0, 0],
    ] as const)('parses budget floor and ceiling for %s', (_label, value, floor, ceiling) => {
        expect(parseBudgetFloor(value)).toBe(floor);
        expect(parseBudgetCeiling(value)).toBe(ceiling);
    });

    it.each([
        ['percentage', '87%', 87],
        ['arabic text', 'معدل التوظيف 45%', 45],
        ['future signal text', 'بعد 10 مشاريع', 0],
        ['empty', undefined, 0],
    ] as const)('parses hiring rates for %s', (_label, value, expected) => {
        expect(parseHiringRate(value)).toBe(expected);
    });

    it.each([
        ['explicit days', '15 يوم', 15],
        ['single day phrase', 'يوم واحد', 1],
        ['dual day phrase nom', 'يومان', 2],
        ['dual day phrase acc', 'يومين', 2],
        ['single week phrase', 'أسبوع', 7],
        ['dual week phrase nom', 'أسبوعان', 14],
        ['dual week phrase acc', 'أسبوعين', 14],
        ['plural weeks', '3 أسابيع', 21],
        ['single month phrase', 'شهر', 30],
        ['dual month phrase nom', 'شهران', 60],
        ['dual month phrase acc', 'شهرين', 60],
        ['plural months', '3 أشهر', 90],
        ['eastern arabic days', '٥ أيام', 5],
        ['arabic plural', '3 أيام', 3],
        ['hostile script text', '<script>999</script>', 999],
        ['missing', null, 0],
    ] as const)('parses duration days for %s', (_label, value, expected) => {
        expect(parseDurationDays(value)).toBe(expected);
    });

    it('parses Arabic dates and calculates deterministic ages', () => {
        expect(parseArabicDate('1 يناير 2026')?.getMonth()).toBe(0);
        expect(parseArabicDate('22 مايو 2026')?.getDate()).toBe(22);
        expect(parseArabicDate('  31   ديسمبر   2025  ')?.getMonth()).toBe(11);
        expect(parseArabicDate('bad input')).toBeNull();
        expect(parseArabicDate('22 Foo 2026')).toBeNull();
        expect(parseArabicDate('اليوم مايو 2026')).toBeNull();
        expect(parseArabicDate('22 مايو السنة')).toBeNull();
        expect(parseArabicDate(undefined)).toBeNull();
        expect(parseArabicDate('15 كانون الثاني 2026')?.getMonth()).toBe(0);
        expect(parseArabicDate('20 تشرين الأول 2026')?.getMonth()).toBe(9);
        expect(parseArabicDate('1 أيار 2026')?.getMonth()).toBe(4);
        expect(calculateArabicDateAgeDays('20 مايو 2026', new Date(2026, 4, 22))).toBe(2);
        expect(calculateArabicDateAgeDays('24 مايو 2026', new Date(2026, 4, 22))).toBe(2);
        expect(calculateArabicDateAgeDays('', new Date(2026, 4, 22))).toBe(-1);
    });

    it('parses Khamsat GMT sidebar dates as day-first UTC timestamps', () => {
        expect(parseJobPostedAt('05/06/2026 08:30 GMT')?.toISOString()).toBe(
            '2026-06-05T08:30:00.000Z'
        );
        expect(parseJobPostedAt('05/06/2026 GMT')?.toISOString()).toBe('2026-06-05T00:00:00.000Z');
        expect(parseJobPostedAt('31/02/2026 08:30 GMT')).toBeNull();
    });

    it('parses Mostaql space-separated UTC datetime strings', () => {
        expect(parseJobPostedAt('2026-11-14 12:06:32')?.toISOString()).toBe(
            '2026-11-14T12:06:32.000Z'
        );
        expect(parseJobPostedAt('2026-05-22 08:30')?.toISOString()).toBe(
            '2026-05-22T08:30:00.000Z'
        );
    });

    it('parses relative Arabic date strings accurately', () => {
        const now = new Date('2026-11-14T12:00:00.000Z');

        expect(parseJobPostedAt('منذ لحظات', now)?.toISOString()).toBe('2026-11-14T12:00:00.000Z');
        expect(parseJobPostedAt('الآن', now)?.toISOString()).toBe('2026-11-14T12:00:00.000Z');
        expect(parseJobPostedAt('منذ دقيقة', now)?.toISOString()).toBe('2026-11-14T11:59:00.000Z');
        expect(parseJobPostedAt('منذ دقيقتين', now)?.toISOString()).toBe(
            '2026-11-14T11:58:00.000Z'
        );
        expect(parseJobPostedAt('منذ 18 دقيقة', now)?.toISOString()).toBe(
            '2026-11-14T11:42:00.000Z'
        );
        expect(parseJobPostedAt('منذ ١٨ دقيقة', now)?.toISOString()).toBe(
            '2026-11-14T11:42:00.000Z'
        );
        expect(parseJobPostedAt('منذ ساعة', now)?.toISOString()).toBe('2026-11-14T11:00:00.000Z');
        expect(parseJobPostedAt('منذ ساعتين', now)?.toISOString()).toBe('2026-11-14T10:00:00.000Z');
        expect(parseJobPostedAt('منذ 3 ساعات', now)?.toISOString()).toBe(
            '2026-11-14T09:00:00.000Z'
        );
        expect(parseJobPostedAt('منذ يوم', now)?.toISOString()).toBe('2026-11-13T12:00:00.000Z');
        expect(parseJobPostedAt('منذ يومين', now)?.toISOString()).toBe('2026-11-12T12:00:00.000Z');
        expect(parseJobPostedAt('منذ ٣ أيام', now)?.toISOString()).toBe('2026-11-11T12:00:00.000Z');
        expect(parseJobPostedAt('منذ أسبوع', now)?.toISOString()).toBe('2026-11-07T12:00:00.000Z');
        expect(parseJobPostedAt('منذ شهر', now)?.toISOString()).toBe('2026-10-15T12:00:00.000Z');
        expect(parseJobPostedAt('منذ شهرين', now)?.toISOString()).toBe('2026-09-15T12:00:00.000Z');
        expect(parseJobPostedAt('منذ سنة', now)?.toISOString()).toBe('2025-11-14T12:00:00.000Z');
        expect(parseJobPostedAt('منذ يوم و18 ساعة', now)?.toISOString()).toBe(
            '2026-11-12T18:00:00.000Z'
        );
        expect(parseJobPostedAt('منذ ثانية', now)?.toISOString()).toBe('2026-11-14T11:59:59.000Z');
        expect(parseJobPostedAt('منذ ثانيتين', now)?.toISOString()).toBe(
            '2026-11-14T11:59:58.000Z'
        );
        expect(parseJobPostedAt('منذ 10 ثواني', now)?.toISOString()).toBe(
            '2026-11-14T11:59:50.000Z'
        );
        expect(parseJobPostedAt('منذ لحظة', now)?.toISOString()).toBe('2026-11-14T12:00:00.000Z');
        expect(parseJobPostedAt('أقل من دقيقة', now)?.toISOString()).toBe(
            '2026-11-14T12:00:00.000Z'
        );
        expect(parseJobPostedAt('منذ أقل من دقيقة', now)?.toISOString()).toBe(
            '2026-11-14T12:00:00.000Z'
        );
        expect(parseJobPostedAt('منذ نصف دقيقة', now)?.toISOString()).toBe(
            '2026-11-14T11:59:30.000Z'
        );
        expect(parseJobPostedAt('منذ ثلث ساعة', now)?.toISOString()).toBe(
            '2026-11-14T11:40:00.000Z'
        );
        expect(parseJobPostedAt('منذ ساعة ونصف', now)?.toISOString()).toBe(
            '2026-11-14T10:30:00.000Z'
        );
        expect(parseJobPostedAt('منذ ساعة وربع', now)?.toISOString()).toBe(
            '2026-11-14T10:45:00.000Z'
        );
        expect(parseJobPostedAt('منذ ساعة وثلث', now)?.toISOString()).toBe(
            '2026-11-14T10:40:00.000Z'
        );
        expect(parseJobPostedAt('منذ يوم ونصف', now)?.toISOString()).toBe(
            '2026-11-13T00:00:00.000Z'
        );
        expect(parseJobPostedAt('منذ حوالي 5 دقائق', now)?.toISOString()).toBe(
            '2026-11-14T11:55:00.000Z'
        );
        expect(parseJobPostedAt('منذ قرابة ساعة', now)?.toISOString()).toBe(
            '2026-11-14T11:00:00.000Z'
        );
        expect(parseJobPostedAt('منذ نحو ساعتين', now)?.toISOString()).toBe(
            '2026-11-14T10:00:00.000Z'
        );
        expect(parseJobPostedAt('5 دقائق تقريبا', now)?.toISOString()).toBe(
            '2026-11-14T11:55:00.000Z'
        );
        expect(parseJobPostedAt('منذ اسبوع', now)?.toISOString()).toBe('2026-11-07T12:00:00.000Z');
        expect(parseJobPostedAt('منذ اسبوعين', now)?.toISOString()).toBe(
            '2026-10-31T12:00:00.000Z'
        );
        expect(parseJobPostedAt('منذ 3 ايام', now)?.toISOString()).toBe('2026-11-11T12:00:00.000Z');
        expect(parseJobPostedAt('منذ امس', now)?.toISOString()).toBe('2026-11-13T12:00:00.000Z');
        expect(parseDurationDays('سنة')).toBe(365);
        expect(parseDurationDays('سنتين')).toBe(730);
        expect(parseDurationDays('2 سنة')).toBe(730);
    });
});

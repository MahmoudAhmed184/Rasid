import { describe, expect, it } from 'vitest';

import { parseDurationDays } from '../../../../src/shared/parsing/duration';

describe('Arabic and English duration parser', () => {
    it('parses compound Arabic durations accurately', () => {
        expect(parseDurationDays('شهر و 15 يوم')).toBe(45);
        expect(parseDurationDays('سنة و 6 أشهر')).toBe(545);
        expect(parseDurationDays('أسبوع و 3 أيام')).toBe(10);
        expect(parseDurationDays('أسبوعين و يومين')).toBe(16);
    });

    it('does not treat hours, minutes, or seconds as days', () => {
        expect(parseDurationDays('5 ساعات')).toBe(0);
        expect(parseDurationDays('30 دقيقة')).toBe(0);
        expect(parseDurationDays('2 hours')).toBe(0);
    });

    it('does not match Arabic substrings like عامة or عامل as عام (year)', () => {
        expect(parseDurationDays('مدة عامة 5 أيام')).toBe(5);
        expect(parseDurationDays('مشروع عامل لمدة أسبوع')).toBe(7);
    });
});

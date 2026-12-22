import type { PlatformDisposer } from '../../contracts';
import { MOSTAQL_SELECTORS, queryFirst } from '../selectors';

// ==========================================
// mostaql/profile.js — Profile page injector
// ==========================================

export function injectProfileTools(): PlatformDisposer | undefined {
    const target = queryFirst<HTMLElement>(document, MOSTAQL_SELECTORS.profile.targets);
    if (!target) {
        return;
    }

    const existing = document.getElementById('mostaql-profile-tools');
    if (existing) {
        return () => {
            existing.remove();
        };
    }

    const box = document.createElement('div');
    const button = document.createElement('button');
    box.id = 'mostaql-profile-tools';
    button.className = 'btn btn-success';
    button.textContent = 'أداة بروفايل';
    box.appendChild(button);
    target.appendChild(box);

    return () => {
        box.remove();
    };
}

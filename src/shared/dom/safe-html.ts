const SCRIPT_PATTERN = /<script\b[\s\S]*?<\/script\s*>/gi;
const UNCLOSED_OR_EMPTY_SCRIPT_PATTERN = /<script\b[^>]*\/?>/gi;
const COMMENT_PATTERN = /<!--[\s\S]*?-->/g;
const DANGEROUS_URL_PROTOCOL_PATTERN = /^(?:javascript|vbscript|data\s*:\s*text\/html)\s*:/i;
const EVENT_HANDLER_NAME_PATTERN = /^on[a-z]/i;
const POTENTIAL_THREAT_PATTERN = /on|javascript|vbscript|data\s*:|&#|&colon;/i;

function decodeHtmlEntities(value: string): string {
    return value
        .replace(/&#x([0-9a-f]+);?/gi, (_match, hex: string) => {
            const codePoint = Number.parseInt(hex, 16);
            return Number.isFinite(codePoint) && codePoint <= 0x10ffff
                ? String.fromCodePoint(codePoint)
                : '';
        })
        .replace(/&#([0-9]+);?/g, (_match, dec: string) => {
            const codePoint = Number.parseInt(dec, 10);
            return Number.isFinite(codePoint) && codePoint <= 0x10ffff
                ? String.fromCodePoint(codePoint)
                : '';
        })
        .replace(/&colon;/gi, ':')
        .replace(/&tab;/gi, '\t')
        .replace(/&newline;/gi, '\n')
        .replace(/&amp;/gi, '&');
}

function isDangerousUrlValue(value: string): boolean {
    // Decode entities and strip ASCII control chars & whitespace browsers ignore in schemes.
    const decoded = decodeHtmlEntities(value)
        // eslint-disable-next-line no-control-regex -- Strip ASCII control chars browsers ignore in URL schemes.
        .replace(/[\u0000-\u0020]+/g, '');
    return DANGEROUS_URL_PROTOCOL_PATTERN.test(decoded);
}

function isWhitespace(char: string): boolean {
    return char === ' ' || char === '\t' || char === '\n' || char === '\r' || char === '\f';
}

function sanitizeAttributes(attributesString: string): string {
    let index = 0;
    const length = attributesString.length;
    let sanitized = '';

    while (index < length) {
        while (
            index < length &&
            (isWhitespace(attributesString[index]) || attributesString[index] === '/')
        ) {
            index += 1;
        }

        if (index >= length) {
            break;
        }

        const nameStart = index;
        while (
            index < length &&
            !isWhitespace(attributesString[index]) &&
            attributesString[index] !== '=' &&
            attributesString[index] !== '>' &&
            attributesString[index] !== '/'
        ) {
            index += 1;
        }

        const name = attributesString.slice(nameStart, index);
        if (!name) {
            index += 1;
            continue;
        }

        while (index < length && isWhitespace(attributesString[index])) {
            index += 1;
        }

        let quoteChar: '"' | "'" | '' = '';
        let hasValue = false;
        let rawValue = '';

        if (index < length && attributesString[index] === '=') {
            hasValue = true;
            index += 1;
            while (index < length && isWhitespace(attributesString[index])) {
                index += 1;
            }

            if (
                index < length &&
                (attributesString[index] === '"' || attributesString[index] === "'")
            ) {
                quoteChar = attributesString[index] as '"' | "'";
                index += 1;
                const valueStart = index;
                while (index < length && attributesString[index] !== quoteChar) {
                    index += 1;
                }
                rawValue = attributesString.slice(valueStart, index);
                if (index < length && attributesString[index] === quoteChar) {
                    index += 1;
                }
            } else {
                const valueStart = index;
                while (
                    index < length &&
                    !isWhitespace(attributesString[index]) &&
                    attributesString[index] !== '>'
                ) {
                    index += 1;
                }
                rawValue = attributesString.slice(valueStart, index);
            }
        }

        if (EVENT_HANDLER_NAME_PATTERN.test(name)) {
            continue;
        }

        if (hasValue && isDangerousUrlValue(rawValue)) {
            continue;
        }

        if (!hasValue) {
            sanitized += ` ${name}`;
        } else if (quoteChar === '"') {
            sanitized += ` ${name}="${rawValue}"`;
        } else if (quoteChar === "'") {
            sanitized += ` ${name}='${rawValue}'`;
        } else {
            const escapedValue = rawValue.replace(/"/g, '&quot;');
            sanitized += ` ${name}="${escapedValue}"`;
        }
    }

    return sanitized;
}

function stripScriptTagsIteratively(html: string): string {
    let current = html;
    for (let pass = 0; pass < 10; pass += 1) {
        const next = current
            .replace(SCRIPT_PATTERN, '')
            .replace(UNCLOSED_OR_EMPTY_SCRIPT_PATTERN, '');
        if (next === current) {
            break;
        }
        current = next;
    }
    return current;
}

function findTagEnd(html: string, startIndex: number): number {
    let index = startIndex;
    const length = html.length;

    while (index < length) {
        const ch = html[index];
        if (ch === '>') {
            return index;
        }

        if (ch === '=') {
            index += 1;
            while (index < length && isWhitespace(html[index])) {
                index += 1;
            }
            if (index < length && (html[index] === '"' || html[index] === "'")) {
                const quote = html[index];
                index += 1;
                while (index < length && html[index] !== quote) {
                    index += 1;
                }
                if (index < length) {
                    index += 1;
                }
                continue;
            }
            continue;
        }

        index += 1;
    }

    return -1;
}

/**
 * Sanitizes an HTML string prior to parsing with DOMParser.
 * Removes scripts, comments, inline event handlers (e.g. onload, onerror, onclick),
 * and javascript: URLs to prevent CSP violations in MV3 contexts such as offscreen documents.
 */
export function sanitizeHtmlForParsing(html: string): string {
    if (!html || typeof html !== 'string') {
        return '';
    }

    // Strip scripts before comments so script string literals containing "<!--" cannot consume markup.
    let cleaned = stripScriptTagsIteratively(html);
    cleaned = cleaned.replace(COMMENT_PATTERN, '');
    cleaned = stripScriptTagsIteratively(cleaned);

    let result = '';
    let cursor = 0;
    const length = cleaned.length;

    while (cursor < length) {
        const tagStart = cleaned.indexOf('<', cursor);
        if (tagStart === -1) {
            result += cleaned.slice(cursor);
            break;
        }

        result += cleaned.slice(cursor, tagStart);

        const nextChar = cleaned[tagStart + 1];
        if (!nextChar || !/[a-zA-Z]/.test(nextChar)) {
            result += '<';
            cursor = tagStart + 1;
            continue;
        }

        let nameEnd = tagStart + 2;
        while (nameEnd < length && /[a-zA-Z0-9:-]/.test(cleaned[nameEnd])) {
            nameEnd += 1;
        }

        const tagEnd = findTagEnd(cleaned, nameEnd);
        if (tagEnd === -1) {
            result += cleaned.slice(tagStart);
            break;
        }

        const tag = cleaned.slice(tagStart + 1, nameEnd);
        let rawAttributes = cleaned.slice(nameEnd, tagEnd);
        let selfClosing = false;

        const trimmedEnd = rawAttributes.trimEnd();
        if (trimmedEnd.endsWith('/')) {
            selfClosing = true;
            rawAttributes = trimmedEnd.slice(0, -1);
        }

        if (!POTENTIAL_THREAT_PATTERN.test(rawAttributes)) {
            result += `<${tag}${rawAttributes}${selfClosing ? ' /' : ''}>`;
        } else {
            const safeAttributes = sanitizeAttributes(rawAttributes);
            result += `<${tag}${safeAttributes}${selfClosing ? ' /' : ''}>`;
        }

        cursor = tagEnd + 1;
    }

    return result;
}

/**
 * Safely parses HTML into a Document using DOMParser after stripping inline
 * event handlers, script blocks, and javascript: URLs.
 */
export function parseSafeDocument(html: string): Document {
    return new DOMParser().parseFromString(sanitizeHtmlForParsing(html), 'text/html');
}

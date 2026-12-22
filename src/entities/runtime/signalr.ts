export const DEFAULT_SIGNALR_URL = 'https://rasid.runasp.net/jobNotificationHub';

export function redactSignalRUrl(serverUrl: string = DEFAULT_SIGNALR_URL): string {
    try {
        const url = new URL(serverUrl);
        if (url.protocol !== 'https:' && url.protocol !== 'http:') {
            return DEFAULT_SIGNALR_URL;
        }
        return `${url.origin}${url.pathname}`;
    } catch {
        return DEFAULT_SIGNALR_URL;
    }
}

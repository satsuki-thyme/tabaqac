import * as https from 'node:https';
import { ConfigError } from './config';

export type Request = typeof https.get;

/** A single total deadline covers redirects, headers and body (not just idle sockets). */
export async function fetchSettings(url: string, signal?: AbortSignal, get: Request = https.get, timeoutMs = 15_000): Promise<string> {
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) { controller.abort(); }
    const timer = setTimeout(abort, timeoutMs);
    const visit = (address: string, redirects: number): Promise<string> => new Promise((resolve, reject) => {
        let parsed: URL;
        try { parsed = new URL(address); } catch { reject(new ConfigError(address, 'Invalid URL')); return; }
        if (parsed.protocol !== 'https:') { reject(new ConfigError(address, 'Only HTTPS is supported')); return; }
        const fail = (detail: string) => reject(new ConfigError(address, detail));
        if (controller.signal.aborted) { fail('Request cancelled or timed out'); return; }
        const request = get(parsed, { signal: controller.signal }, response => {
            // Even rejected/redirect responses can fail while their bodies are drained.
            response.on('aborted', () => fail('Response aborted'));
            response.on('error', () => fail('Response failed'));
            const status = response.statusCode;
            if ([301, 302, 303, 307, 308].includes(status ?? 0)) {
                response.resume();
                if (!response.headers.location || redirects >= 5) { fail('Invalid or excessive redirects'); return; }
                try { resolve(visit(new URL(response.headers.location, parsed).href, redirects + 1)); }
                catch { fail('Invalid redirect URL'); }
                return;
            }
            if (status !== 200) { response.resume(); fail(`HTTP status ${status ?? 'unknown'}`); return; }
            const chunks: Buffer[] = [];
            response.on('data', chunk => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
            response.on('end', () => {
                if (!response.complete) { fail('Incomplete response'); return; }
                resolve(Buffer.concat(chunks).toString('utf8'));
            });
        });
        // Do not expose raw errors: they can contain credentials or query values.
        request.on('error', () => fail(controller.signal.aborted ? 'Request cancelled or timed out' : 'HTTPS request failed'));
    });
    try { return await visit(url, 0); }
    finally { clearTimeout(timer); signal?.removeEventListener('abort', abort); }
}

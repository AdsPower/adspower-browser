import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as apiModule from '../src/constants/api.js';
import { browserHandlers } from '../src/handlers/browser.js';

function mockResponse(data: unknown) {
    const post = vi.fn().mockResolvedValue({ data });
    vi.spyOn(apiModule, 'getApiClient').mockReturnValue({ post } as any);
}

describe('browserHandlers.closeAllProfiles', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it('reports the API message when the request is rejected without data', async () => {
        mockResponse({ code: -1, msg: 'API Key mismatch. Please replace it' });

        await expect(browserHandlers.closeAllProfiles({})).rejects.toThrow(
            'API Key mismatch. Please replace it'
        );
    });

    it('reports the API message from a nested failure', async () => {
        mockResponse({ code: 0, msg: 'success', data: { code: -1, msg: 'failed' } });

        await expect(browserHandlers.closeAllProfiles({})).rejects.toThrow('failed');
    });

    it.each([
        ['nested', { data: { code: 0, msg: 'success' } }],
        ['flat', { code: 0, msg: 'success' }],
    ])('returns the result for a %s success response', async (_shape, data) => {
        mockResponse(data);

        const out = await browserHandlers.closeAllProfiles({});
        expect(JSON.parse(out)).toEqual({ code: 0, msg: 'success' });
    });
});

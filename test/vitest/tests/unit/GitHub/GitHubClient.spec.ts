import Axios from 'axios';
import { describe, expect, test, vi } from 'vitest';
import R2Error from '../../../../../src/model/errors/R2Error';
import GitHubClient, { parseRepository, repositoryToString, utf8ToBase64 } from '../../../../../src/r2mm/github/GitHubClient';

describe('parseRepository', () => {
    test.each([
        ['owner/name', 'owner', 'name'],
        ['  owner/name  ', 'owner', 'name'],
        ['https://github.com/owner/name', 'owner', 'name'],
        ['https://github.com/owner/name.git', 'owner', 'name'],
        ['https://github.com/owner/name/releases/tag/v1.0.0', 'owner', 'name'],
        ['github.com/owner/name', 'owner', 'name'],
        ['www.github.com/owner/name', 'owner', 'name'],
        ['git@github.com:owner/name.git', 'owner', 'name'],
        ['owner-1/my.mod_name', 'owner-1', 'my.mod_name'],
    ])('parses %s', (input, owner, name) => {
        expect(parseRepository(input)).toStrictEqual({ owner, name });
    });

    test.each([
        [''],
        ['owner'],
        ['owner/'],
        ['/name'],
        ['owner/name with space'],
        ['https://gitlab.com/owner/name'],
    ])('rejects %s', (input) => {
        expect(() => parseRepository(input)).toThrow(R2Error);
    });

    test('round-trips through repositoryToString', () => {
        expect(repositoryToString(parseRepository('https://github.com/A/B'))).toBe('A/B');
    });
});

describe('utf8ToBase64', () => {
    test('encodes ascii', () => {
        expect(utf8ToBase64('profileName: Test')).toBe(Buffer.from('profileName: Test', 'utf8').toString('base64'));
    });

    test('encodes multi-byte characters', () => {
        const input = 'name: Épée ✓ 日本';
        expect(utf8ToBase64(input)).toBe(Buffer.from(input, 'utf8').toString('base64'));
    });

    test('encodes inputs longer than one chunk', () => {
        const input = 'x'.repeat(100000);
        expect(utf8ToBase64(input)).toBe(Buffer.from(input, 'utf8').toString('base64'));
    });
});

describe('request caching', () => {
    test.each([
        ['metadata', (client: GitHubClient) => client.getContentMeta({ owner: 'o', name: 'r' }, 'profiles/a/profile.r2z')],
        ['raw content', (client: GitHubClient) => client.getRawContent({ owner: 'o', name: 'r' }, 'profiles/a/profile.r2z')],
    ])('bypasses the browser cache for %s', async (_label, call) => {
        const request = vi.spyOn(Axios, 'request').mockResolvedValue({ data: {} } as any);
        try {
            await call(new GitHubClient(async () => null)).catch(() => undefined);
            expect(request).toHaveBeenCalledWith(expect.objectContaining({ headers: expect.objectContaining({ 'Cache-Control': 'no-cache' }) }));
        } finally {
            request.mockRestore();
        }
    });
});

import { deepStrictEqual } from 'node:assert/strict';

export function assertSettings(actual: unknown, expected: unknown): void {
    deepStrictEqual(JSON.parse(JSON.stringify(actual)), JSON.parse(JSON.stringify(expected)));
}

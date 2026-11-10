import { assertSettings } from './assert-settings';
suite('Intentional harness failure (only run by failure-signal)', () => {
    test('assertion reaches Mocha', () => assertSettings({ value: false }, { value: true }));
});

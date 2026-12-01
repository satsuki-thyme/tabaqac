import * as assert from 'node:assert/strict';
import { parseObject } from '../../config';
import { editSettingValue } from '../../jsonc-edit';
import { assertSettings } from '../assert-settings';

for (const workspace of [false, true]) {
    for (const [eol, bom] of [['\n', ''], ['\r\n', '\uFEFF']]) {
        suite(`Output spacing: ${workspace ? 'workspace' : 'folder'}, ${eol.length === 2 ? 'CRLF with BOM' : 'LF'}`, () => {
            const indent = workspace ? '\t\t' : '\t';
            const prefix = workspace ? ['{', '\t"folders": [ { "path": "." } ],', '\t"settings": {'] : ['{'];
            const suffix = workspace ? ['\t},', '', '\t"launch": { /* outside */ }', '}', ''] : ['}', ''];
            const wrap = (lines: string[]) => bom + [...prefix, ...lines.map(line => line ? indent + line : ''), ...suffix].join(eol);
            const apply = (text: string, key: string, value: unknown) => editSettingValue(text, key, value, workspace);
            const blankLines = (text: string) => text.split(eol).slice(0, -1).filter(line => /^[\t ]*$/.test(line)).length;

            test('appending settings does not reformat the preceding property', () => {
                const previous = '"existing": { "inline" : 123 }';
                const output = apply(wrap([previous]), 'added', { hello: [1, 2] });
                assert.ok(output.includes(indent + previous + ','), output);
                if (workspace) {
                    const withoutSettings = bom + ['{', '\t"folders": [ { "path" : "." } ]', '}', ''].join(eol);
                    const after = apply(withoutSettings, 'added', 1);
                    assert.ok(after.startsWith(bom + '{' + eol + '\t"folders": [ { "path" : "." } ],' + eol), after);
                }
            });

            test('shrinking an object and an array removes vacated lines across repeated switches', () => {
                let output = wrap([
                    '// user heading', '', '"object": {', '\t"a": 1,', '\t"b": {',
                    '\t\t"nested": 2', '\t},', '\t"c": 3', '},', '"array": [', '\t1,',
                    '\t{', '\t\t"nested": 2', '\t},', '\t3', '],', '"other": "untouched"',
                ]);
                const small = { object: { a: 1 }, array: [1], other: 'untouched' };
                const large = { object: { a: 1, b: { nested: 2 }, c: 3 }, array: [1, { nested: 2 }, 3], other: 'untouched' };
                for (const expected of [small, large, small, large, small]) {
                    output = apply(apply(output, 'object', expected.object), 'array', expected.array);
                    const decoded = parseObject(output, 'output');
                    assertSettings(workspace ? decoded.settings : decoded, expected);
                    assert.equal(blankLines(output), workspace ? 2 : 1, output);
                    assert.ok(output.startsWith(bom + prefix.join(eol) + eol), output);
                    assert.ok(output.endsWith(suffix.join(eol)), output);
                    assert.ok(output.includes('// user heading' + eol + eol + indent + '"object"'));
                    if (eol.length === 2) { assert.ok(!output.replace(/\r\n/g, '').includes('\n')); }
                    const reapplied = apply(apply(output, 'object', expected.object), 'array', expected.array);
                    assert.deepEqual(Buffer.from(reapplied), Buffer.from(output));
                }
            });

            test('type changes and removal retain comments without keeping the discarded code lines', () => {
                const initial = wrap([
                    '"[javascript]": {', '\t"editor.rulers": [', '\t\t// keep with the setting',
                    '\t\t20,', '\t\t40,', '\t\t60', '\t]', '},', '', '"other": 1',
                ]);
                let output = initial;
                for (const value of [false, { 'editor.rulers': [80, 100] }, false, undefined]) {
                    output = apply(output, '[javascript]', value);
                    assert.equal(blankLines(output), blankLines(initial), output);
                    assert.equal(output.match(/\/\/ keep with the setting/g)?.length, 1, output);
                    const decoded = parseObject(output, 'output');
                    const expected = value === undefined ? { other: 1 } : { '[javascript]': value, other: 1 };
                    assertSettings(workspace ? decoded.settings : decoded, expected);
                    assert.deepEqual(Buffer.from(apply(output, '[javascript]', value)), Buffer.from(output));
                }
            });
        });
    }
}

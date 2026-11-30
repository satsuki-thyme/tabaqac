import * as assert from 'node:assert/strict';
import { createScanner, SyntaxKind } from 'jsonc-parser';
import { editSettingValue } from '../../jsonc-edit';
import { parseObject } from '../../config';
import { assertSettings } from '../assert-settings';
import { saveLanguageEdit } from '../../language-edit';

function comments(text: string): string[] {
    const scanner = createScanner(text, false), result: string[] = [];
    for (let token = scanner.scan(); token !== SyntaxKind.EOF; token = scanner.scan()) {
        if (token === SyntaxKind.LineCommentTrivia || token === SyntaxKind.BlockCommentTrivia) {
            result.push(text.slice(scanner.getTokenOffset(), scanner.getTokenOffset() + scanner.getTokenLength()));
        }
    }
    return result;
}
function check(before: string, next: unknown, expected: unknown, workspace = false): string {
    const after = editSettingValue(before, 'value', next, workspace);
    assertSettings(parseObject(after, 'out'), expected);
    assert.deepEqual(comments(after).sort(), comments(before).sort(), 'every original comment survives exactly once');
    return after;
}

suite('Composite settings comments and replacement semantics', () => {
    test('updates nested values, removes omitted keys, adds keys without deep merging', () => {
        check('{"value": {/* object */ "keep":1, /* removed */ "drop":{"x":1}, "nested":{/* nested */ "x":1,"y":2}}, "other":true}',
            {keep:2, nested:{x:3}, added:false}, {value:{keep:2,nested:{x:3},added:false},other:true});
    });
    for (const keep of [[], ['a'], ['b'], ['c'], ['a','c'], ['a','b','c']]) {
        for (const trailing of ['', ',']) {
            test(`property deletions ${keep.join(',') || 'all'}, trailing=${!!trailing}`, () => {
                const next=Object.fromEntries(keep.map(key=>[key,2]));
                check(`{"value": { // header\n "a":1, /* between a/b */ "b":1, "c":1${trailing} /* end */}}`,next,{value:next});
            });
        }
    }
    test('array element replacement and shrink retain comments without concatenating arrays', () => {
        check('{"value":[/*head*/1, {"x":2/*inside*/},3/*tail*/], "other":1}',[false],{value:[false],other:1});
    });
    test('array removal and growth cover empty through longer results', () => {
        for(let size=0;size<=5;size++) {
            const next=Array.from({length:size},(_,i)=>({index:i}));
            check('{"value":[/*first*/0,/*middle*/1,/*last*/2,]}',next,{value:next});
        }
    });
    test('array growth retains old comments', () => {
        check('{"value":[/*head*/1,]}',[2,{x:'日本 // text'}],{value:[2,{x:'日本 // text'}]});
    });
    test('type changes retain discarded subtree comments', () => {
        check('{"value":{"x": [1,/*keep*/2]}}',false,{value:false});
    });
    test('strings containing comment symbols remain literal values', () => {
        check('{"value":{"x":"https://x/", "y":"/*not a comment*/"}}',{x:'//new\n日本'}, {value:{x:'//new\n日本'}});
    });
    test('unchanged values preserve bytes including CRLF, tabs, and BOM', () => {
        const text='\uFEFF{\r\n\t"value": { /*keep*/ "x":1 },\r\n}\r\n';
        assert.equal(editSettingValue(text,'value',{x:1},false),text);
        const after=check(text,{x:2},{value:{x:2}});
        assert.ok(after.startsWith('\uFEFF'));
        assert.ok(!after.replace(/\r\n/g,'').includes('\n'));
    });
    for (const unit of ['  ', '    ', '\t']) {
        test(`nested insertions use the document indentation ${JSON.stringify(unit)}`, () => {
            const before = [
                '{', unit + '"settings": {', unit.repeat(2) + '"value": {',
                unit.repeat(3) + '"actions": {/*keep*/ "one": true},',
                unit.repeat(3) + '"rulers": [80]', unit.repeat(2) + '},',
                unit.repeat(2) + '"other": 1', unit + '}', '}',
            ].join('\r\n');
            const value = {actions: {one: true, two: false}, rulers: [80, 100]};
            const after = check(before, value, {settings: {value, other: 1}}, true);
            const lines = after.split('\r\n');
            assert.ok(lines.includes(unit.repeat(4) + '"two": false'), after);
            assert.ok(lines.includes(unit.repeat(3) + '},'), after);
            assert.ok(lines.includes(unit.repeat(4) + '100'), after);
            assert.ok(lines.includes(unit.repeat(3) + ']'), after);
            assert.ok(lines.includes(unit.repeat(2) + '"other": 1'), after);
        });
    }
    test('workspace edits preserve folders, launch and sibling settings', () => {
        check('{"folders":[{"path":"one"}],"settings":{"value":{"a":1/*keep*/},"other":2},"launch":{}}',
            {a:2},{folders:[{path:'one'}],settings:{value:{a:2},other:2},launch:{}},true);
    });
    test('last duplicate key is edited; removing a key removes all duplicates', () => {
        const before='{"value":{"x":1/*first*/, "x":2/*last*/},"value":{"x":3/*effective*/}}';
        const after=check(before,{x:4},{value:{x:4}});
        check(after,undefined,{});
    });
    test('special keys remain data without changing prototypes', () => {
        const next=parseObject('{"__proto__":{"x":1},"constructor":2}','in');
        check('{"value":{/*keep*/}}',next,{value:next});
        assert.equal(({} as Record<string,unknown>).x,undefined);
    });
    test('removing a setting retains its comments', () => {
        check('{"value":{"x":1/*keep*/},"other":2}',undefined,{other:2});
    });
    test('invalid output and invalid workspace settings are rejected before editing', () => {
        assert.throws(()=>editSettingValue('{','value',{},false));
        assert.throws(()=>editSettingValue('{"settings":[]}','value',{},true));
    });
});

suite('Observed disk changes during guarded edits', () => {
    test('stale open document prevents editing and saving', async () => {
        let applied=0, saved=0;
        const doc={isDirty:false,version:1,getText:()=>'{}',save:async()=>{saved++;return true;}};
        await assert.rejects(saveLanguageEdit(doc,'value',{},false,async()=>{applied++;return true;},async()=>'{"user":1}'),/changed on disk/);
        assert.equal(applied,0);assert.equal(saved,0);
    });
    test('a document edit during the asynchronous disk check is not saved', async () => {
        let text='{}', reads=0, saved=0;
        const doc={isDirty:false,version:1,getText:()=>text,save:async()=>{saved++;return true;}};
        await assert.rejects(saveLanguageEdit(doc,'value',{x:1},false,async(_before,after)=>{
            text=after;doc.version++;doc.isDirty=true;return true;
        },async()=>{if(++reads===2){text+=' ';doc.version++;}return '{}';}),/Concurrent edit detected before save/);
        assert.equal(saved,0);
    });
    test('disk change after the edit is left unsaved for review', async () => {
        let text='{}', disk='{}', saved=0;
        const doc={isDirty:false,version:1,getText:()=>text,save:async()=>{saved++;return true;}};
        await assert.rejects(saveLanguageEdit(doc,'value',{x:1},false,async(_before,after)=>{
            text=after;doc.version++;doc.isDirty=true;disk='{"user":1}';return true;
        },async()=>disk),/changed on disk during edit/);
        assert.equal(saved,0);assert.equal(disk,'{"user":1}');assert.ok(doc.isDirty);
    });
});

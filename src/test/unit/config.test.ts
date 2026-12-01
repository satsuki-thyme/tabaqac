import * as assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { fileNames, mergeSettings, parseConfig, parseObject, parseSettings, displaySource } from '../../config';
import { loadConfig, newTrace, resolveReference } from '../../config-loader';
import { assertSettings } from '../assert-settings';
import { watchPlan } from '../../watch-plan';

suite('JSONC input contracts', () => {
    test('all comments, trailing commas, escaped strings and Unicode survive', () => {
        const text = '\ufeff{ // line\n "settings": {"url":"https://例.jp/a//b", "comment":"/*keep*/", "escaped":"\\\"\\\\", "list":[0,false,null,"",],}, /* block */ }';
        assertSettings(parseConfig(text, 'config').settings, { url: 'https://例.jp/a//b', comment: '/*keep*/', escaped: '"\\', list: [0,false,null,''] });
        assertSettings(parseSettings('{/*x*/"x":1,}', 'local.jsonc'), { x: 1 });
    });
    for (const invalid of ['', '// only', '/* only */', '{', '{"a":1} {}', "{'a':1}", '{a:1}', '{"a":0x11}', '{"a":NaN}', '{"a":Infinity}', '\ufeff\ufeff{}']) {
        test(`reject invalid syntax ${JSON.stringify(invalid)}`, () => assert.throws(() => parseObject(invalid, 'bad.jsonc'), /bad\.jsonc:.*line \d+, column \d+/));
    }
    for (const invalid of ['null','[]','{"root":1}','{"extends":""}','{"extends":false}','{"settings":null}','{"settings":[]}','{"settings":{"[js]":1}}','{"$schema":false}']) {
        test(`reject invalid type ${invalid}`, () => assert.throws(() => parseConfig(invalid, 'bad')));
    }
    test('mergeObjects validates exact non-language setting keys', () => {
        for (const value of [null, false, 'files.associations', [''], [' '], ['files. associations'], ['[markdown]'], [1], [{}]]) {
            assert.throws(() => parseConfig(JSON.stringify({mergeObjects: value}), 'config.jsonc'), /config\.jsonc: mergeObjects/);
        }
    });
    test('optional fields, metadata, unknown fields and duplicate keys', () => {
        assertSettings(parseConfig('{}','empty').settings, {});
        const value = parseConfig('{"$schema":"old","unknown":1,"settings":{"x":1,"x":2}}','a');
        assertSettings(value.settings, { x: 2 });
        assert.equal(value.warnings.length,1);
        assertSettings(parseSettings('{"$schema":"old","editor.fontSize":14}', 'a'), { 'editor.fontSize':14 });
    });
    test('extends accepts a string, an empty array and repeated references in order', () => {
        assert.deepEqual(parseConfig('{"extends":"./base.jsonc"}', 'config').extends, ['./base.jsonc']);
        assert.deepEqual(parseConfig('{"extends":[]}', 'config').extends, []);
        assert.deepEqual(parseConfig('{"extends":["a.json","b.jsonc","a.json",]}', 'config').extends,
            ['a.json', 'b.jsonc', 'a.json']);
    });
    test('duplicate wrapper extends identifies the second key, including an escaped spelling', () => {
        const source = '\uFEFF{\r\n "extends": "one.json",\r\n "\\u0065xtends": "two.json",\r\n}';
        assert.throws(() => parseConfig(source, 'tabaqac.jsonc'),
            /tabaqac\.jsonc: Duplicate extends \(line 3, column 2\).*single extends array/);
        assertSettings(parseSettings('{"extends":1,"extends":2}', 'reference'), {extends: 2});
        assertSettings(parseConfig('{"settings":{"extends":1,"extends":2}}', 'config').settings, {extends: 2});
    });
    for (const invalid of [null, false, 42, {}, [], '', '  ']) {
        test(`rejects invalid extends array element ${JSON.stringify(invalid)} with its index`, () => {
            const input = JSON.stringify({extends: ['ok.json', invalid]});
            assert.throws(() => parseConfig(input, 'config.jsonc'), /config\.jsonc: extends\[1\] must be a nonempty string/);
        });
    }
    test('shallow object/array replacement, false/null and language key merging', () => {
        const high = parseSettings('{"x":{"a":1},"list":[1],"off":false,"nil":null,"[js][ts]":{"a":0}}','a');
        const low = parseSettings('{"x":{"b":2},"list":[2],"off":true,"nil":1,"[js][ts]":{"a":1,"b":2}}','b');
        assertSettings(mergeSettings(high,low), { x:{a:1},list:[1],off:false,nil:null,'[js][ts]':{a:0,b:2} });
    });
    test('prototype-like keys remain data and do not pollute objects', () => {
        const result = mergeSettings(parseSettings('{"__proto__":{"polluted":true},"constructor":4,"[js]":{"__proto__":5}}','x'), parseSettings('{"toString":3,"[js]":{"constructor":6}}','y'));
        assert.equal(Object.getPrototypeOf(result), null);
        assert.equal(Object.prototype.hasOwnProperty.call(result,'__proto__'),true);
        assertSettings(result, JSON.parse('{"__proto__":{"polluted":true},"constructor":4,"toString":3,"[js]":{"__proto__":5,"constructor":6}}'));
        assert.equal(({} as Record<string,unknown>).polluted, undefined);
    });
    test('diagnostics redact query values and credentials', () => {
        assert.equal(displaySource('https://name:secret@example.com/x.json?token=secret#x'), 'https://example.com/x.json?[redacted]');
    });
});

suite('Discovery and inheritance', () => {
    let root: string;
    const write = async (relative: string, text: string) => {
        const file = path.join(root,relative);
        await fs.mkdir(path.dirname(file),{recursive:true}); await fs.writeFile(file,text); return file;
    };
    setup(async () => { root = await fs.mkdtemp(path.join(os.tmpdir(),'tabaqac-unit-')); });
    teardown(async () => { await fs.rm(root,{recursive:true,force:true}); });
    for (let mask=1; mask<8; mask++) {
        test(`file priority combination ${mask}`, async () => {
            const names = fileNames.filter((_,i) => mask & (1<<i));
            for (const name of names) { await write(`.vscode/${name}`,JSON.stringify({root:true,settings:{chosen:name}})); }
            const value = await loadConfig(root,path.join(root,'.vscode/settings.json'));
            assert.equal(value.settings.chosen,names[0]);
            assert.equal(value.trace.selected.length,1); assert.equal(value.trace.shadowed.length,names.length-1);
        });
    }
    test('invalid higher priority does not fall back',async () => {
        await write('.vscode/tabaqac.jsonc','{'); await write('.vscode/tabaqa.json','{"root":true,"settings":{"ok":1}}');
        await assert.rejects(loadConfig(root,path.join(root,'out.json')),/tabaqac\.jsonc/);
    });
    test('child legacy beats parent new; direct beats extends; root stops',async () => {
        await write('.vscode/tabaqac.jsonc','{"root":true,"settings":{"x":1,"parent":1}}');
        await write('child/.vscode/tabaqa.json','{"extends":"../base.jsonc","settings":{"x":3}}');
        await write('child/base.jsonc','{/*c*/"x":2,"base":2,}');
        const child = path.join(root,'child');
        const value = await loadConfig(child,path.join(child,'.vscode/settings.json'));
        assertSettings(value.settings,{x:3,base:2,parent:1});
        assert.equal(value.parentOnly,false); assert.equal(value.trace.selected.length,2);
        assert.equal(value.trace.files.size,7);
    });
    test('raw extends wrapper is not recursively interpreted',async () => {
        await write('.vscode/tabaqa.json','{"root":true,"extends":"../raw.json"}');
        await write('raw.json','{"settings":{"x":1},"extends":"absent.json"}');
        assertSettings((await loadConfig(root,path.join(root,'out.json'))).settings,{settings:{x:1},extends:'absent.json'});
    });
    test('missing dependency is traced and recovers when created',async () => {
        await write('.vscode/tabaqa.json','{"root":true,"extends":"../missing.jsonc","settings":{"x":3}}');
        const trace = newTrace();
        await assert.rejects(loadConfig(root,path.join(root,'out.json'),trace),/missing\.jsonc/);
        assert.ok(trace.files.has(path.join(root,'missing.jsonc')));
        await write('missing.jsonc','{"y":2}');
        assertSettings((await loadConfig(root,path.join(root,'out.json'))).settings,{x:3,y:2});
    });
    test('output self-reference including symlink is rejected',async () => {
        const output=await write('.vscode/settings.json','{"x":1}');
        await write('.vscode/tabaqa.json','{"root":true,"extends":"./sub/../settings.json"}');
        await assert.rejects(loadConfig(root,output),/output settings file/);
        if(process.platform!=='win32') {
            await fs.symlink(output,path.join(root,'alias.json'));
            await write('.vscode/tabaqa.json','{"root":true,"extends":"../alias.json"}');
            await assert.rejects(loadConfig(root,output),/output settings file/);
        }
    });
    test('HTTPS query uses shared JSONC parser; failure rejects whole candidate',async () => {
        await write('.vscode/tabaqa.json','{"root":true,"extends":"https://example.com/x.jsonc?v=1","settings":{"x":3}}');
        const value = await loadConfig(root,path.join(root,'out.json'),newTrace(),{remote:async url => {assert.equal(url,'https://example.com/x.jsonc?v=1'); return '{/*c*/"日本":true,}';}});
        assertSettings(value.settings,{x:3,'日本':true});
        await assert.rejects(loadConfig(root,path.join(root,'out.json'),newTrace(),{remote:async ()=>'null'}));
    });
    test('mixed references apply in order, including repeated files, before direct and parent settings', async () => {
        await write('.vscode/tabaqac.jsonc','{"root":true,"settings":{"excluded":true}}');
        await write('parent/.vscode/tabaqac.jsonc','{"root":true,"extends":["./base.jsonc"],"settings":{"parent":true,"winner":"parent","direct":"parent","[js]":{"parent":1}}}');
        await write('parent/.vscode/base.jsonc','{"parentReference":true,"[js]":{"parentReference":1}}');
        const local = await write('parent/child/.vscode/one.jsonc','{/* local */"winner":"local","same":{"local":1},"list":[1],"[js]":{"local":1,"winner":"local"},}');
        const last = await write('last.json','{"list":[2],"direct":"reference","[js]":{"winner":"last"}}');
        const url = 'https://example.com/base.jsonc?rev=1';
        const folder = path.join(root, 'parent', 'child');
        await write('parent/child/.vscode/tabaqac.jsonc', JSON.stringify({
            extends: ['./one.jsonc', url, './one.jsonc', last],
            settings: {direct: 'direct', '[js]': {own: 1}},
        }));
        const loaded = await loadConfig(folder, path.join(folder,'out.json'), newTrace(), {remote: async source => {
            assert.equal(source, url);
            return '{"winner":"https","same":{"https":1},"remote":true,"[js]":{"remote":1,"winner":"https"},}';
        }});
        assertSettings(loaded.settings, {
            parent: true, parentReference: true, remote: true, winner: 'local', same: {local: 1}, list: [2], direct: 'direct',
            '[js]': {parent: 1, parentReference: 1, local: 1, remote: 1, winner: 'last', own: 1},
        });
        assert.deepEqual(loaded.trace.references, [local, url, local, last, path.join(root, 'parent/.vscode/base.jsonc')]);
        assert.ok(loaded.trace.files.has(local) && loaded.trace.files.has(last));
    });
    test('tracks later local references when an earlier reference fails and reports the first failure', async () => {
        const early = path.join(root, 'early.jsonc');
        const later = path.join(root, 'later.json');
        const url = 'https://example.com/bad.jsonc?token=secret';
        await write('.vscode/tabaqac.jsonc', JSON.stringify({root: true, extends: [early, url, later]}));
        const output = path.join(root, 'out.json');
        const trace = newTrace();
        await assert.rejects(loadConfig(root, output, trace), /tabaqac\.jsonc:.*early\.jsonc: Cannot read file/);
        assert.ok(trace.files.has(early) && trace.files.has(later));
        await write('early.jsonc', '{}');
        await assert.rejects(loadConfig(root, output, newTrace(), {remote: async () => { throw new Error('secret'); }}),
            /tabaqac\.jsonc: https:\/\/example\.com\/bad\.jsonc\?\[redacted\]: Failed to load extends/);
        await assert.rejects(loadConfig(root, output, newTrace(), {remote: async () => '{}'}), /later\.json: Cannot read file/);
        await write('later.json', '{"later":true}');
        assertSettings((await loadConfig(root, output, newTrace(), {remote: async () => '{}'})).settings, {later: true});
    });
    test('opt-in object merge preserves one shared rule and fifteen workspace rules', async () => {
        const shared = {shared: {filter: 'md', decorations: [{color: 'green'}]}};
        const local = Object.fromEntries(Array.from({length: 15}, (_, i) => [`local-${i}`, {color: 'blue'}]));
        await write('.vscode/shared.jsonc', JSON.stringify({'highlight.regexes': shared, 'plain.object': {shared: 1}}));
        await write('.vscode/local.jsonc', JSON.stringify({'highlight.regexes': local, 'plain.object': {local: 1}}));
        const input = {root: true, extends: ['./shared.jsonc', './local.jsonc']};
        await write('.vscode/tabaqac.jsonc', JSON.stringify({...input, mergeObjects: ['highlight.regexes', 'highlight.regexes']}));
        const output = path.join(root, 'settings.json');
        const loaded = await loadConfig(root, output);
        assertSettings(loaded.settings, {'highlight.regexes': {...shared, ...local}, 'plain.object': {local: 1}});
        assert.deepEqual(loaded.trace.warnings, []);
        await write('.vscode/tabaqac.jsonc', JSON.stringify({...input, mergeObjects: []}));
        assertSettings((await loadConfig(root, output)).settings, {'highlight.regexes': local, 'plain.object': {local: 1}});
    });
    test('opt-in uses exact keys and replaces colliding items, with direct settings highest', async () => {
        await write('.vscode/share.json', '{"rules":{"stay":1,"changed":{"old":true},"direct":"one"},"rules.extra":{"old":1}}');
        await write('.vscode/later.json', '{"rules":{"changed":{"new":true},"direct":"two","last":[2]},"rules.extra":{"new":1}}');
        await write('.vscode/tabaqac.jsonc', '{"root":true,"extends":["./share.json","./later.json"],"mergeObjects":["rules"],"settings":{"rules":{"direct":3}}}');
        const loaded = await loadConfig(root, path.join(root, 'settings.json'));
        assertSettings(loaded.settings, {'rules': {stay:1, changed:{new:true}, direct:3, last:[2]}, 'rules.extra': {new:1}});
    });
    test('opt-in treats null, scalar and array as replacement boundaries', async () => {
        await write('.vscode/first.json', '{"rules":{"old":1},"list":[1],"scalar":{"a":1},"nil":{"a":1}}');
        await write('.vscode/second.json', '{"rules":null,"list":[2],"scalar":3,"nil":null}');
        await write('.vscode/third.json', '{"rules":{"new":1}}');
        await write('.vscode/tabaqac.jsonc', '{"root":true,"extends":["./first.json","./second.json","./third.json"],"mergeObjects":["rules","list","scalar","nil"]}');
        assertSettings((await loadConfig(root, path.join(root, 'settings.json'))).settings,
            {rules:{new:1}, list:[2], scalar:3, nil:null});
    });
    test('opt-in applies in its own layer while child keys and root preserve hierarchy', async () => {
        await write('.vscode/tabaqac.jsonc', '{"root":true,"extends":["./first.json","./second.json"],"mergeObjects":["parentOnly","rules"]}');
        await write('.vscode/first.json', '{"rules":{"parentFirst":1},"parentOnly":{"first":1}}');
        await write('.vscode/second.json', '{"rules":{"parentSecond":2},"parentOnly":{"second":2}}');
        const config = {extends: ['./child.json'], mergeObjects: ['rules'], settings: {rules: {direct: true}}};
        await write('child/.vscode/tabaqac.jsonc', JSON.stringify(config));
        await write('child/.vscode/child.json', '{"rules":{"child":1}}');
        const folder = path.join(root, 'child');
        const output = path.join(folder, 'settings.json');
        const rules = {child: 1, direct: true};
        assertSettings((await loadConfig(folder, output)).settings, {rules, parentOnly: {first: 1, second: 2}});
        await write('child/.vscode/tabaqac.jsonc', JSON.stringify({...config, root: true}));
        assertSettings((await loadConfig(folder, output)).settings, {rules});
    });
    test('backslashes resolve relative to declaring .vscode; absolute paths retained',()=>{
        assert.equal(resolveReference('..\\base.jsonc',path.join(root,'.vscode')).value,path.join(root,'base.jsonc'));
        assert.equal(resolveReference(path.join(root,'base.json'),root).value,path.join(root,'base.json'));
        assert.throws(()=>resolveReference('http://example.com/a.json',root),/HTTPS/);
        assert.throws(()=>resolveReference('https://example.com/a.txt?x=.json',root),/pathname/);
    });
    test('watch plan detects missing .vscode without recursive root monitoring',async()=>{
        const target=path.join(root,'.vscode/tabaqac.jsonc');
        let plan=watchPlan([target]);
        assert.deepEqual([...plan.keys()],[root]); assert.ok(plan.get(root)?.has(path.join(root,'.vscode')));
        await fs.mkdir(path.join(root,'.vscode'));
        plan=watchPlan([target]);
        assert.deepEqual([...plan.keys()],[path.join(root,'.vscode'),root]); assert.ok(plan.get(path.join(root,'.vscode'))?.has(target));
    });
    test('parent-only and empty selection are distinct',async()=>{
        await write('.vscode/tabaqac.json','{"root":true,"settings":{}}');
        await fs.mkdir(path.join(root,'child'));
        const loaded=await loadConfig(path.join(root,'child'),path.join(root,'out.json'));
        assert.equal(loaded.parentOnly,true); assertSettings(loaded.settings,{});
    });
    for(const [level,relative] of [['0',''],['1','level1'],['2','level1/level2'],['2-1','level1/level2-1'],['3','level1/level2/level3']]) {
        test(`existing level ${level} fixture`,async()=>{
            const source=path.resolve(__dirname,'../../..','src/test');
            await fs.cp(path.join(source,'sample'),root,{recursive:true});
            const folder=path.join(root,relative);
            const actual=await loadConfig(folder,path.join(folder,'.vscode/settings.json'),newTrace(),{remote:async()=>fs.readFile(path.join(source,'fixtures/remote-settings.json'),'utf8')});
            assertSettings(actual.settings,JSON.parse(await fs.readFile(path.join(source,`fixtures/level-${level}-settings.json`),'utf8')));
        });
    }
});

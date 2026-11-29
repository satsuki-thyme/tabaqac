import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as vm from 'node:vm';
import { createRequire } from 'node:module';
import { canonical, loadConfig, newTrace } from '../../config-loader';
import { watchPlan } from '../../watch-plan';

// Execute the actual compiled modules with Windows path/FS semantics, without
// changing process.platform globally. This is a model test, not Windows evidence.
function windowsModel(vscode: unknown = {}) {
    const p = path.win32;
    const nodes = new Map<string, { spelling: string; text?: string; target?: string }>();
    const key = (file: string) => p.resolve(file).toLowerCase();
    const missing = (file: string) => Object.assign(new Error(file), { code: 'ENOENT' });
    function mkdir(file: string): void {
        file = p.resolve(file);
        if (nodes.has(key(file))) { return; }
        const parent = p.dirname(file);
        if (parent !== file) { mkdir(parent); }
        nodes.set(key(file), { spelling: file });
    }
    function write(file: string, text: string): void {
        mkdir(p.dirname(file)); nodes.set(key(file), { spelling: file, text });
    }
    function node(file: string): { spelling: string; text?: string; target?: string } {
        const value = nodes.get(key(file));
        if (!value) { throw missing(file); }
        return value.target ? node(value.target) : value;
    }
    const statSync = (file: string) => ({ isDirectory: () => node(file).text === undefined });
    const io = {
        stat: async (file: string) => { node(file); return statSync(file); },
        realpath: async (file: string) => node(file).spelling,
        readFile: async (file: string) => {
            const value = node(file); if (value.text === undefined) { throw new Error('EISDIR'); }
            return value.text;
        },
    };
    const cache = new Map<string, { exports: unknown }>();
    function load<T>(name: string): T {
        const filename = path.resolve(__dirname, '../..', name + '.js');
        function moduleAt(file: string): unknown {
            const prior = cache.get(file); if (prior) { return prior.exports; }
            const module = { exports: {} }; cache.set(file, module);
            const nativeRequire = createRequire(file);
            const requireModel = (request: string): unknown => {
                if (request === 'node:path') { return p; }
                if (request === 'node:fs/promises') { return io; }
                if (request === 'node:fs') { return { statSync }; }
                if (request === 'vscode') { return vscode; }
                if (request.startsWith('.')) { return moduleAt(nativeRequire.resolve(request)); }
                return nativeRequire(request);
            };
            const run = vm.runInNewContext('(function(require,module,exports,__filename,__dirname){\n' + fs.readFileSync(file, 'utf8') + '\n})',
                { process: { platform: 'win32' }, console, setTimeout, clearTimeout, AbortController, URL, Buffer }, { filename: file });
            run(requireModel, module, module.exports, file, path.dirname(file));
            return module.exports;
        }
        return moduleAt(filename) as T;
    }
    const root = 'C:\\Users\\Camellia\\Trace-MiXeD';
    mkdir(root);
    return { root, p, key, io, write, mkdir, load, link: (alias: string, target: string) => {
        mkdir(p.dirname(alias)); nodes.set(key(alias), { spelling: alias, target });
    } };
}

suite('Windows path identity (modeled filesystem; not real host)', () => {
    test('same extends path with different realpath casing has exactly seven dependencies', async () => {
        const m = windowsModel(), child = m.p.join(m.root, 'child');
        m.write(m.p.join(m.root, '.vscode/tabaqac.jsonc'), '{"root":true,"settings":{"x":1,"parent":1}}');
        m.write(m.p.join(child, '.vscode/tabaqa.json'), '{"extends":"../base.jsonc","settings":{"x":3}}');
        const base = m.p.join(child, 'base.jsonc'); m.write(base, '{/*c*/"x":2,"base":2,}');
        const realpath = m.io.realpath;
        m.io.realpath = async file => (await realpath(file)).toLowerCase();
        const loader = m.load<typeof import('../../config-loader')>('config-loader');
        const snapshots: string[][] = [];
        const loaded = await loader.loadConfig(child, m.p.join(child, '.vscode/settings.json'), loader.newTrace(), {
            onDependency: files => snapshots.push([...files]),
        });
        assert.deepEqual(JSON.parse(JSON.stringify(loaded.settings)), { x: 3, base: 2, parent: 1 });
        assert.equal(loaded.trace.files.size, 7);
        assert.ok(loaded.trace.files.has(base), 'retain the original I/O spelling');
        assert.ok(snapshots.every(files => files.length === new Set(files.map(m.key)).size));
        const expected = [m.root, child].flatMap(dir => ['tabaqac.jsonc', 'tabaqac.json', 'tabaqa.json'].map(name => m.p.join(dir, '.vscode', name))).concat(base);
        assert.deepEqual([...loaded.trace.files].map(m.key).sort(), expected.map(m.key).sort());
    });

    test('missing nested dependency is registered before resolution and recovers after creation', async () => {
        const m = windowsModel(), missing = m.p.join(m.root, 'Missing/Nested/Base.jsonc');
        m.write(m.p.join(m.root, '.vscode/tabaqa.json'), '{"root":true,"extends":"../Missing/Nested/Base.jsonc"}');
        const loader = m.load<typeof import('../../config-loader')>('config-loader'), trace = loader.newTrace();
        let notified = false;
        const realpath = m.io.realpath;
        m.io.realpath = async file => {
            if (m.key(file) === m.key(missing)) { assert.ok(notified); assert.ok(trace.files.has(missing)); }
            return realpath(file);
        };
        await assert.rejects(loader.loadConfig(m.root, m.p.join(m.root, 'out.json'), trace, {
            onDependency: files => { notified ||= files.has(missing); },
        }), /Cannot read file/);
        assert.equal(trace.files.size, 4);
        m.write(missing, '{"ok":true}');
        assert.equal((await loader.loadConfig(m.root, m.p.join(m.root, 'out.json'))).settings.ok, true);
    });

    test('non-ENOENT canonical failure leaves the original dependency registered', async () => {
        const m = windowsModel(), base = m.p.join(m.root, 'Denied/Base.jsonc');
        m.write(m.p.join(m.root, '.vscode/tabaqa.json'), '{"root":true,"extends":"../Denied/Base.jsonc"}');
        const loader = m.load<typeof import('../../config-loader')>('config-loader'), trace = loader.newTrace();
        m.io.realpath = async () => { throw Object.assign(new Error('denied'), { code: 'EACCES' }); };
        await assert.rejects(loader.loadConfig(m.root, m.p.join(m.root, 'out.json'), trace), /Cannot resolve path/);
        assert.ok(trace.files.has(base)); assert.equal(trace.files.size, 4);
    });

    test('case-varied output reference is still rejected', async () => {
        const m = windowsModel(), output = m.p.join(m.root, '.vscode/settings.json');
        m.write(output, '{"keep":1}');
        m.write(m.p.join(m.root, '.vscode/tabaqa.json'), JSON.stringify({ root: true, extends: output.toLowerCase() }));
        const loader = m.load<typeof import('../../config-loader')>('config-loader');
        await assert.rejects(loader.loadConfig(m.root, output), /output settings file/);
        assert.equal(await m.io.readFile(output), '{"keep":1}');
    });

    test('symlink alias and real target both keep their filesystem spelling', async () => {
        const m = windowsModel(), target = 'C:\\External\\MiXeD\\Base.jsonc', alias = m.p.join(m.root, 'Alias.jsonc');
        m.write(target, '{"base":2}'); m.link(alias, target);
        m.write(m.p.join(m.root, '.vscode/tabaqa.json'), '{"root":true,"extends":"../Alias.jsonc"}');
        const loader = m.load<typeof import('../../config-loader')>('config-loader');
        const loaded = await loader.loadConfig(m.root, m.p.join(m.root, 'out.json'));
        assert.equal(loaded.trace.files.size, 5);
        assert.ok(loaded.trace.files.has(alias)); assert.ok(loaded.trace.files.has(target));
    });

    test('watch plans coalesce base and target casing while retaining original paths', () => {
        const m = windowsModel(), base = m.p.join(m.root, 'Config'); m.mkdir(base);
        const target = m.p.join(base, 'Base.jsonc');
        const plan = m.load<typeof import('../../watch-plan')>('watch-plan').watchPlan([target, target.toLowerCase()]);
        assert.equal(plan.size, 2);
        assert.ok(plan.has(base)); assert.equal(plan.get(base)?.size, 1); assert.ok(plan.get(base)?.has(target));
        assert.equal(new Set([...plan.keys()].map(m.key)).size, plan.size);
    });

    test('missing watch directories use a nonrecursive existing ancestor then switch', () => {
        const m = windowsModel(), directory = m.p.join(m.root, 'New/Nested'), target = m.p.join(directory, 'Base.jsonc');
        const planner = m.load<typeof import('../../watch-plan')>('watch-plan');
        let plan = planner.watchPlan([target, target.toLowerCase()]);
        assert.deepEqual([...plan.keys()], [m.root]); assert.deepEqual([...plan.get(m.root)!], [m.p.join(m.root, 'New')]);
        m.mkdir(directory); plan = planner.watchPlan([target]);
        assert.ok(plan.get(directory)?.has(target)); assert.equal(plan.size, 2);
    });

    test('watcher reuse, create/change/delete routing and dependency removal share the same identity', () => {
        type W = { base: string; disposed: boolean; callbacks: Array<(uri: { fsPath: string }) => void>; dispose: () => void };
        const watchers: W[] = [];
        const mock = {
            Uri: { file: (file: string) => ({ fsPath: file }) },
            RelativePattern: class { constructor(readonly baseUri: { fsPath: string }, readonly pattern: string) {} },
            window: { createOutputChannel: () => ({ appendLine: () => {}, dispose: () => {} }) },
            workspace: { createFileSystemWatcher: (pattern: { baseUri: { fsPath: string }; pattern: string }) => {
                assert.equal(pattern.pattern, '*');
                const w = { base: pattern.baseUri.fsPath, disposed: false, callbacks: [] as W['callbacks'], dispose() { this.disposed = true; } };
                watchers.push(w);
                return Object.assign(w, { onDidCreate: (fn: W['callbacks'][0]) => w.callbacks.push(fn),
                    onDidChange: (fn: W['callbacks'][0]) => w.callbacks.push(fn), onDidDelete: (fn: W['callbacks'][0]) => w.callbacks.push(fn) });
            } },
        };
        const m = windowsModel(mock), base = 'C:\\External\\MiXeD', target = m.p.join(base, 'Base.jsonc'); m.mkdir(base);
        const Merger = m.load<typeof import('../../settings-merger')>('settings-merger').SettingsMerger;
        const merger = new Merger(m.root);
        const adapter = merger as unknown as { updateWatchers: (files: Set<string>) => void; queue: { request: () => Promise<void> } };
        let requests = 0; adapter.queue.request = async () => { requests++; };
        adapter.updateWatchers(new Set([target, target.toLowerCase()]));
        assert.equal(watchers.length, 2); assert.ok(watchers.every(w => !w.disposed));
        adapter.updateWatchers(new Set([target.toLowerCase()]));
        assert.equal(watchers.length, 2, 'reuse watchers across spelling changes');
        const fileWatcher = watchers.find(w => m.key(w.base) === m.key(base))!;
        fileWatcher.callbacks.forEach(fn => fn({ fsPath: target.toUpperCase() }));
        assert.equal(requests, 3);
        fileWatcher.callbacks.forEach(fn => fn({ fsPath: m.p.join(base, 'unrelated.json') }));
        assert.equal(requests, 3);
        adapter.updateWatchers(new Set()); assert.ok(watchers.every(w => w.disposed));
        merger.dispose();
    });
});

suite('Native filesystem path regression (current OS)', () => {
    let root: string;
    setup(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'tabaqac-Trace-MiXeD-')); fs.mkdirSync(path.join(root, '.vscode')); });
    teardown(() => { fs.rmSync(root, { recursive: true, force: true }); });
    test('mixed-case real directory traces each dependency once', async () => {
        const base = path.join(root, 'Base.jsonc'); fs.writeFileSync(base, '{/*base*/"x":2,}');
        fs.writeFileSync(path.join(root, '.vscode/tabaqa.json'), '{"root":true,"extends":"../Base.jsonc","settings":{"x":3}}');
        const loaded = await loadConfig(root, path.join(root, '.vscode/settings.json'));
        assert.equal(loaded.trace.files.size, 4); assert.ok(loaded.trace.files.has(base)); assert.equal(loaded.settings.x, 3);
    });
    test('canonical missing descendants preserve the spelling of the resolved parent', async () => {
        const parent = await fs.promises.realpath(root);
        assert.equal(await canonical(path.join(root, 'Missing/Nested/Base.jsonc')), path.join(parent, 'Missing/Nested/Base.jsonc'));
    });
    test('filesystem case behavior is observed and distinct paths remain distinct on Linux', async () => {
        const upper = path.join(root, 'Case.jsonc'), lower = path.join(root, 'case.jsonc');
        fs.writeFileSync(upper, '{"case":"upper"}');
        const sensitive = !fs.existsSync(lower);
        if (process.platform === 'linux') { assert.ok(sensitive, 'Linux test fixture must use a case-sensitive filesystem'); }
        if (process.platform === 'win32') { assert.equal(sensitive, false, 'native Windows acceptance requires default case-insensitive directories'); }
        if (sensitive) {
            fs.writeFileSync(lower, '{"case":"lower"}');
            assert.notEqual(await canonical(upper), await canonical(lower));
            const plan = watchPlan([upper, lower]); assert.ok(plan.get(root)?.has(upper)); assert.ok(plan.get(root)?.has(lower));
            fs.writeFileSync(path.join(root, '.vscode/tabaqa.json'), '{"root":true,"extends":"../Case.jsonc"}');
            assert.equal((await loadConfig(root, lower)).settings.case, 'upper', 'distinct Linux output is not a self-reference');
        } else {
            fs.writeFileSync(path.join(root, '.vscode/tabaqa.json'), '{"root":true,"extends":"../case.jsonc"}');
            await assert.rejects(loadConfig(root, upper), /output settings file/);
        }
    });
    test('native symlink target and alias remain watched (Windows file spelling fallback)', async () => {
        const target = path.join(root, 'Target.jsonc'), alias = path.join(root, 'Alias.jsonc');
        fs.writeFileSync(target, '{"base":1}');
        if (process.platform === 'win32') {
            // Do not require Developer Mode/admin merely to run unit tests.
            // Windows symlinks are covered by the model and remain a real-host check.
            fs.writeFileSync(alias, '{"base":1}');
        } else { fs.symlinkSync(target, alias); }
        fs.writeFileSync(path.join(root, '.vscode/tabaqa.json'), '{"root":true,"extends":"../Alias.jsonc"}');
        const loaded = await loadConfig(root, path.join(root, 'out.json'), newTrace());
        assert.ok(loaded.trace.files.has(alias));
        assert.equal(loaded.trace.files.size, process.platform === 'win32' ? 4 : 5);
        if (process.platform !== 'win32') { assert.ok(loaded.trace.files.has(target)); }
    });
});

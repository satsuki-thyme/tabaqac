import * as path from 'node:path';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import { runTests } from '@vscode/test-electron';

async function main(): Promise<void> {
    const scenario = process.env.TABAQAC_TEST_CASE ?? 'folder';
    if (!['folder', 'workspace', 'empty'].includes(scenario)) { throw new Error('TABAQAC_TEST_CASE must be folder, workspace or empty'); }
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'tabaqac-integration-'));
    const workspace = path.join(temp, 'workspace');
    const second = path.join(temp, 'second');
    const userData = path.join(temp, 'user-data');
    const extensions = path.join(temp, 'extensions');
    await fs.mkdir(path.join(workspace, '.vscode'), { recursive: true });
    await fs.mkdir(path.join(second, '.vscode'), { recursive: true });
    await fs.mkdir(path.join(userData, 'User'), { recursive: true });
    await fs.mkdir(extensions);
    await fs.writeFile(path.join(temp, '.tabaqac-test-root'), temp);
    await fs.writeFile(path.join(workspace, '.vscode', 'tabaqac.jsonc'), '{"root":true,"settings":{}}');
    await fs.writeFile(path.join(second, '.vscode', 'settings.json'), '{"editor.fontSize":31}');
    // VS Code 1.125+ migrates extensions.autoUpdate: false to "off" on startup.
    // Use a native value for each tested release so the byte-preservation check stays meaningful.
    const version = process.env.TABAQAC_TEST_VSCODE ?? '1.90.0';
    const versionMatch = /^(\d+)\.(\d+)\.\d+$/.exec(version);
    const legacyAutoUpdate = versionMatch !== null && Number(versionMatch[1]) === 1 && Number(versionMatch[2]) < 125;
    const global = JSON.stringify({'editor.fontSize':11, '[javascript]':{'editor.tabSize':7}, 'update.mode':'none', 'extensions.autoUpdate':legacyAutoUpdate ? false : 'off', 'telemetry.telemetryLevel':'off'});
    await fs.writeFile(path.join(userData, 'User', 'settings.json'), global);
    const workspaceFile = path.join(temp, 'test.code-workspace');
    await fs.writeFile(workspaceFile, JSON.stringify({folders:[{path:workspace},{path:second}], settings:{}}));
    const target = scenario === 'empty' ? [] : [scenario === 'workspace' ? workspaceFile : workspace];
    // test-electron merges process.env back into the child environment.
    // This runner has its own Node process, so clear parent host flags here.
    for (const key of Object.keys(process.env)) {
        if (/^(?:ELECTRON_RUN_AS_NODE$|VSCODE_)/i.test(key)) { delete process.env[key]; }
    }
    let passed = false;
    console.log(`Isolated test: ${scenario}; requested VS Code: ${version}; evidence: ${temp}`);
    try {
        await runTests({
            version,
            vscodeExecutablePath: process.env.TABAQAC_TEST_EXECUTABLE || undefined,
            extensionDevelopmentPath: path.resolve(__dirname, '../..'),
            extensionTestsPath: path.join(__dirname, 'suite/index.js'),
            extensionTestsEnv: {
                TABAQAC_ISOLATED_TEST:'1', TABAQAC_TEST_ROOT:temp, TABAQAC_TEST_CASE:scenario,
                TABAQAC_TEST_INJECT_FAILURE:process.env.TABAQAC_TEST_INJECT_FAILURE,
            },
            launchArgs: [...target, '--user-data-dir', userData, '--extensions-dir', extensions,
                '--skip-welcome', '--skip-release-notes', '--disable-workspace-trust', '--no-sandbox'],
        });
        passed = true;
    } finally {
        if (passed && process.env.TABAQAC_KEEP_TEST_DATA !== '1') { await fs.rm(temp, {recursive:true,force:true}); }
        else { console.log(`Test workspace, profile and logs retained: ${temp}`); }
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

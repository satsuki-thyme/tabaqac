import * as path from 'node:path';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import { runTests } from '@vscode/test-electron';

async function main(): Promise<void> {
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'tabaqac-integration-'));
    const workspace = path.join(temp, 'workspace');
    await fs.mkdir(path.join(workspace, '.vscode'), { recursive: true });
    await fs.writeFile(path.join(workspace, '.vscode', 'tabaqac.jsonc'), '{"root":true,"settings":{}}');
    try {
        await runTests({
            version: process.env.TABAQAC_TEST_VSCODE ?? '1.90.0',
            extensionDevelopmentPath: path.resolve(__dirname, '../..'),
            extensionTestsPath: path.join(__dirname, 'suite/index.js'),
            extensionTestsEnv: { TABAQAC_ISOLATED_TEST: '1' },
            launchArgs: [workspace, '--user-data-dir', path.join(temp, 'user-data'), '--extensions-dir', path.join(temp, 'extensions'), '--skip-welcome', '--skip-release-notes', '--disable-workspace-trust', '--no-sandbox'],
        });
    } finally { await fs.rm(temp, { recursive: true, force: true }); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

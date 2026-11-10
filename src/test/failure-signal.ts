import { spawnSync } from 'node:child_process';
import * as path from 'node:path';
const result = spawnSync(process.execPath, [require.resolve('mocha/bin/mocha.js'), '--ui', 'tdd', path.join(__dirname, 'failure-probe.js')], { encoding: 'utf8' });
if (result.status !== 1 || !result.stdout.includes('1 failing') || !result.stdout.includes('assertion reaches Mocha')) {
    console.error(result.error ?? result.stdout + result.stderr);
    process.exitCode = 1;
} else { console.log('PASS: intentional mismatch produced one Mocha failure and process exit 1.'); }

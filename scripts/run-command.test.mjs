import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { runProcess } from './run-command.mjs';

test('真实命令失败仍然返回错误，启动异常也不会被当成正常中断', async () => {
  await assert.rejects(runProcess(process.execPath, ['-e', 'process.exit(23)'], { stdio: 'ignore' }), /23/);
  await assert.rejects(runProcess('/missing-zesblog-command', [], { stdio: 'ignore' }), /ENOENT/);
});

test('一次 Ctrl+C 等待子进程组退出，停止忽略信号的孙进程，不输出失败', { timeout: 10000 }, async t => {
  const module = new URL('./run-command.mjs', import.meta.url).href;
  const grandchild = 'process.on("SIGINT",()=>{}); console.log("GRANDCHILD",process.pid); setInterval(()=>{},1000)';
  const child = `import { spawn } from 'node:child_process'; spawn(process.execPath, ['-e', ${JSON.stringify(grandchild)}], { stdio: 'inherit' }); setInterval(()=>{},1000);`;
  const wrapper = `import { runProcess, InterruptedError } from ${JSON.stringify(module)}; try { await runProcess(process.execPath,['--input-type=module','-e',${JSON.stringify(child)}],{stdio:'inherit'}); } catch(error) { if (!(error instanceof InterruptedError)) { console.error(error);process.exitCode=1; } }`;
  const proc = spawn(process.execPath, ['--input-type=module', '-e', wrapper], { stdio: ['ignore', 'pipe', 'pipe'] });
  const closed = once(proc, 'close');
  let output = '';
  let grandPid;
  t.after(() => { proc.kill('SIGKILL'); if (grandPid) { try { process.kill(grandPid, 'SIGKILL'); } catch {} } });
  proc.stdout.on('data', chunk => { output += chunk; });
  proc.stderr.on('data', chunk => { output += chunk; });
  for (let n=0; n<100 && !/GRANDCHILD (\d+)/.test(output); n++) await new Promise(done => setTimeout(done, 25));
  assert.match(output, /GRANDCHILD (\d+)/);
  grandPid = Number(output.match(/GRANDCHILD (\d+)/)[1]);
  proc.kill('SIGINT');
  const [code, signal] = await closed;
  assert.equal(code, 0);
  assert.equal(signal, null);
  assert.doesNotMatch(output, /Error|失败|ERR_PNPM/);
  // Allow the OS to reap a child killed at the process-group boundary.
  let alive = true;
  for (let n=0; n<80 && alive; n++) {
    try { process.kill(grandPid, 0); await new Promise(done => setTimeout(done, 25)); }
    catch(error) { assert.equal(error.code, 'ESRCH'); alive = false; }
  }
  assert.equal(alive, false, '孙进程不应在退出后继续运行');
});

import { spawn } from 'node:child_process';

export class InterruptedError extends Error {
  constructor(signal) { super(`已停止（${signal}）。`); this.name = 'InterruptedError'; }
}

// Keep the wrapper alive until its whole child process group has shut down.
export function runProcess(command, args, options = {}) {
  return new Promise((done, reject) => {
    const grouped = process.platform !== 'win32';
    const child = spawn(command, args, { ...options, detached: grouped });
    let interrupted;
    let timer;
    const send = signal => {
      if (!child.pid) return;
      try { grouped ? process.kill(-child.pid, signal) : child.kill(signal); }
      catch (error) { if (error.code !== 'ESRCH') throw error; }
    };
    const stop = signal => {
      if (interrupted) { send('SIGKILL'); return; }
      interrupted = signal;
      send(signal);
      timer = setTimeout(() => send('SIGKILL'), 5000);
      timer.unref();
    };
    const onInt = () => stop('SIGINT');
    const onTerm = () => stop('SIGTERM');
    process.on('SIGINT', onInt);
    process.on('SIGTERM', onTerm);
    const clean = () => {
      clearTimeout(timer);
      process.off('SIGINT', onInt);
      process.off('SIGTERM', onTerm);
    };
    child.once('error', error => { clean(); reject(error); });
    child.once('close', (code, signal) => {
      clean();
      if (interrupted) {
        // pnpm may exit before an interrupted script's grandchildren.
        send('SIGKILL');
        reject(new InterruptedError(interrupted));
      }
      else if (code === 0) done();
      else reject(new Error(`${command} ${args.join(' ')} 失败（${signal || code}）。`));
    });
  });
}

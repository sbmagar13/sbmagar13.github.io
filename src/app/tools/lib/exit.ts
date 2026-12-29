// Pure exit code and signal lookup. Numbers are Linux on x86 and arm64;
// a few differ on other architectures and on the BSDs (see ARCH_NOTE).

export type Action = 'terminate' | 'core dump' | 'stop' | 'continue' | 'ignore';

export interface Signal {
  num: number;
  name: string;
  action: Action;
  // how it is usually sent, or what raises it
  sent: string;
  // cannot be caught, blocked or ignored
  uncatchable?: boolean;
}

export const SIGNALS: Signal[] = [
  { num: 1, name: 'SIGHUP', action: 'terminate', sent: 'The terminal closed. Daemons reuse it as the reload signal.' },
  { num: 2, name: 'SIGINT', action: 'terminate', sent: 'Ctrl+C.' },
  { num: 3, name: 'SIGQUIT', action: 'core dump', sent: 'Ctrl+\\ (backslash). Like Ctrl+C, but leaves a core file.' },
  { num: 4, name: 'SIGILL', action: 'core dump', sent: 'Illegal instruction: a corrupt binary, or one built for another CPU.' },
  { num: 5, name: 'SIGTRAP', action: 'core dump', sent: 'A breakpoint. Debuggers live here.' },
  { num: 6, name: 'SIGABRT', action: 'core dump', sent: 'abort(): a failed assertion, or glibc catching heap corruption.' },
  { num: 7, name: 'SIGBUS', action: 'core dump', sent: 'A misaligned or impossible memory access, often a truncated mmap file.' },
  { num: 8, name: 'SIGFPE', action: 'core dump', sent: 'Arithmetic error. Integer division by zero, despite the name.' },
  { num: 9, name: 'SIGKILL', action: 'terminate', sent: 'kill -9. Cannot be caught, blocked or ignored.', uncatchable: true },
  { num: 10, name: 'SIGUSR1', action: 'terminate', sent: 'Up to the program. Often reload, reopen logs, or print stats.' },
  { num: 11, name: 'SIGSEGV', action: 'core dump', sent: 'Segmentation fault: memory the process does not own.' },
  { num: 12, name: 'SIGUSR2', action: 'terminate', sent: 'Up to the program. The other spare.' },
  { num: 13, name: 'SIGPIPE', action: 'terminate', sent: 'Writing to a pipe or socket nobody reads any more. Piping into head does this.' },
  { num: 14, name: 'SIGALRM', action: 'terminate', sent: 'An alarm() timer went off. The original timeout.' },
  { num: 15, name: 'SIGTERM', action: 'terminate', sent: 'kill with no flags. docker stop, kubectl delete and systemctl stop start with this.' },
  { num: 16, name: 'SIGSTKFLT', action: 'terminate', sent: 'Coprocessor stack fault. Defined, never sent, kept for the number.' },
  { num: 17, name: 'SIGCHLD', action: 'ignore', sent: 'A child process exited or stopped. Init systems and shells wait on this.' },
  { num: 18, name: 'SIGCONT', action: 'continue', sent: 'fg, bg, or kill -CONT. Resumes a stopped process.' },
  { num: 19, name: 'SIGSTOP', action: 'stop', sent: 'kill -STOP. Pauses the process; cannot be caught or ignored.', uncatchable: true },
  { num: 20, name: 'SIGTSTP', action: 'stop', sent: 'Ctrl+Z. The polite stop, which a program may refuse.' },
  { num: 21, name: 'SIGTTIN', action: 'stop', sent: 'A background job tried to read from the terminal.' },
  { num: 22, name: 'SIGTTOU', action: 'stop', sent: 'A background job tried to write to the terminal, with tostop set.' },
  { num: 23, name: 'SIGURG', action: 'ignore', sent: 'Urgent data on a socket. Rare outside telnet.' },
  { num: 24, name: 'SIGXCPU', action: 'core dump', sent: 'CPU time limit exceeded (ulimit -t).' },
  { num: 25, name: 'SIGXFSZ', action: 'core dump', sent: 'File size limit exceeded (ulimit -f).' },
  { num: 26, name: 'SIGVTALRM', action: 'terminate', sent: 'A virtual timer: CPU time in user mode ran out.' },
  { num: 27, name: 'SIGPROF', action: 'terminate', sent: 'A profiling timer. Profilers sample on it.' },
  { num: 28, name: 'SIGWINCH', action: 'ignore', sent: 'The terminal window changed size. vim and tmux redraw on it.' },
  { num: 29, name: 'SIGIO', action: 'terminate', sent: 'Asynchronous I/O is possible. Also called SIGPOLL.' },
  { num: 30, name: 'SIGPWR', action: 'terminate', sent: 'Power failure, from a UPS daemon. Hopefully never.' },
  { num: 31, name: 'SIGSYS', action: 'core dump', sent: 'A bad system call. seccomp filters raise it when a container asks for the forbidden.' },
];

export const ARCH_NOTE =
  'Numbers are Linux on x86 and arm64. SIGUSR1, SIGUSR2, SIGCHLD, SIGCONT, SIGSTOP, SIGTSTP, SIGBUS and SIGSYS have different numbers on Alpha, SPARC, MIPS and PA-RISC, and on macOS and the BSDs (there SIGUSR1 is 30, SIGCHLD is 20 and SIGSTOP is 17). The first fifteen, from SIGHUP to SIGTERM, are the same everywhere that matters.';

export function signalByNumber(n: number): Signal | null {
  return SIGNALS.find((s) => s.num === n) ?? null;
}

// BSD sysexits.h, used by sendmail, Postfix and a few CLI tools.
const SYSEXITS: Record<number, string> = {
  64: 'EX_USAGE, command line usage error',
  65: 'EX_DATAERR, bad input data',
  66: 'EX_NOINPUT, an input file did not exist or was unreadable',
  67: 'EX_NOUSER, user unknown',
  68: 'EX_NOHOST, host unknown',
  69: 'EX_UNAVAILABLE, a service is unavailable',
  70: 'EX_SOFTWARE, an internal software error',
  71: 'EX_OSERR, an operating system error, like fork failing',
  72: 'EX_OSFILE, a system file is missing or unreadable',
  73: 'EX_CANTCREAT, cannot create the output file',
  74: 'EX_IOERR, an I/O error',
  75: 'EX_TEMPFAIL, a temporary failure, try again later',
  76: 'EX_PROTOCOL, a remote protocol error',
  77: 'EX_NOPERM, permission denied',
  78: 'EX_CONFIG, a configuration error',
};

export interface ExitInfo {
  code: number;
  // short name for the row: "Success", "Killed by SIGKILL (9)"
  title: string;
  // what it means, a sentence or two
  meaning: string;
  signal: Signal | null;
  // what Docker and Kubernetes make of it
  containers: string;
  // a shell line that produces this code, when there is a simple one
  reproduce: string | null;
}

export type ExitResult = { ok: true; info: ExitInfo } | { ok: false; error: string };

export function parseExit(text: string): ExitResult {
  const t = text.trim();
  if (!t) return { ok: false, error: 'Type an exit code from 0 to 255. Try 137.' };
  if (!/^[+-]?\d+$/.test(t)) return { ok: false, error: `"${t}" is not a whole number. Exit codes are 0 to 255.` };
  const n = Number(t);
  if (n < 0) {
    return { ok: false, error: `Exit codes are unsigned. exit ${n} wraps to ${((n % 256) + 256) % 256}; type that instead.` };
  }
  if (n > 255) {
    return { ok: false, error: `Exit codes are a single byte, 0 to 255. exit ${n} would come out as ${n % 256}.` };
  }
  return { ok: true, info: describeExit(n) };
}

const GENERIC_CONTAINERS =
  'Any non zero code puts a Kubernetes pod in Error, and under restartPolicy Always it restarts with growing back off: CrashLoopBackOff is this code happening repeatedly. kubectl describe pod shows it under Last State; docker ps -a and docker inspect show it for a container.';

export function describeExit(code: number): ExitInfo {
  const base = { code, signal: null as Signal | null, reproduce: null as string | null };

  if (code === 0) {
    return {
      ...base,
      title: 'Success',
      meaning: 'The program finished and reported no problem. Shell conditionals treat this as true, and nothing else.',
      containers:
        'A container that exits 0 shows Completed. With restartPolicy Always, which is what a Deployment uses, Kubernetes restarts it anyway, since a Deployment expects its process to keep running. A Job is happy with it.',
      reproduce: 'true; echo $?',
    };
  }
  if (code === 1) {
    return {
      ...base,
      title: 'General error',
      meaning:
        'The catch all. The program hit an error it did not want to classify, or a script called exit 1, or false ran. grep returns 1 when it found nothing, which is not an error, only honesty.',
      containers: GENERIC_CONTAINERS,
      reproduce: 'false; echo $?',
    };
  }
  if (code === 2) {
    return {
      ...base,
      title: 'Misuse of a shell builtin, or a usage error',
      meaning:
        'Bash returns 2 when a builtin is used wrongly, including exit with a non numeric argument, and when a script has a syntax error. Many GNU tools return 2 for bad options or a missing file: ls, grep and find among them.',
      containers: GENERIC_CONTAINERS,
      reproduce: "bash -c 'exit abc'; echo $?",
    };
  }
  if (code === 126) {
    return {
      ...base,
      title: 'Command found but not executable',
      meaning:
        'The shell found the file and could not run it. Usually the execute bit is missing (chmod +x), or it is a directory, or it is a binary for another CPU architecture, which the shell reports as Exec format error.',
      containers:
        'In a container this is often an ENTRYPOINT script copied without its execute bit, or an amd64 image started on an arm64 node (or the other way round). Check the image platform and the file mode in the Dockerfile.',
      reproduce: 'bash -c /etc/passwd; echo $?',
    };
  }
  if (code === 127) {
    return {
      ...base,
      title: 'Command not found',
      meaning:
        'The shell searched PATH and did not find the program. A typo, a tool that is not installed, or a PATH that is different under cron or sudo than in your terminal.',
      containers:
        'In a container the usual causes are a CMD that names a binary the image does not have, an ENTRYPOINT written for a shell the image lacks (bash on Alpine), or a script with Windows line endings so the shell looks for /bin/sh\\r.',
      reproduce: 'bash -c nosuchcommand; echo $?',
    };
  }
  if (code === 128) {
    return {
      ...base,
      title: 'Invalid argument to exit, by convention',
      meaning:
        'The old Bash scripting guide lists 128 as "invalid argument to exit". In practice modern bash returns 2 for exit abc and older shells return 255, so a real 128 usually means a program chose it, or something reported signal 0, which does not exist.',
      containers: GENERIC_CONTAINERS,
    };
  }
  if (code > 128 && code <= 159) {
    const sig = signalByNumber(code - 128);
    if (sig && (sig.action === 'terminate' || sig.action === 'core dump')) {
      return {
        ...base,
        signal: sig,
        title: `Killed by ${sig.name} (signal ${sig.num})`,
        meaning: `128 + ${sig.num}. The shell reports a process that died from a signal as 128 plus the signal number. ${sig.name}: ${sig.sent}${
          sig.action === 'core dump' ? ' Leaves a core file where ulimit -c allows one.' : ''
        }${sig.uncatchable ? '' : ' A program can catch this signal and exit with a code of its own, so seeing it means the program did not.'}`,
        containers: containersForSignal(sig),
        reproduce: `bash -c 'kill -${sig.name.slice(3)} $$'; echo $?`,
      };
    }
    if (sig && sig.action === 'stop') {
      return {
        ...base,
        signal: sig,
        title: `Stopped by ${sig.name} (signal ${sig.num})`,
        meaning: `128 + ${sig.num}, but ${sig.name} pauses a process rather than killing it. Bash sets $? to this when a foreground job is stopped, so 148 after Ctrl+Z is normal and the job is still there (fg brings it back). As a container exit code it means the program chose the number itself.`,
        containers: GENERIC_CONTAINERS,
      };
    }
    if (sig) {
      return {
        ...base,
        signal: sig,
        title: `128 + ${sig.num}, which is ${sig.name}`,
        meaning: `A process cannot die from ${sig.name}: its default action is to ${
          sig.action === 'continue' ? 'resume a stopped process' : 'ignore it'
        }, and no shell reports it as an exit status. If something exited with ${code}, the program picked the number itself.`,
        containers: GENERIC_CONTAINERS,
      };
    }
  }
  if (code >= 160 && code <= 254) {
    return {
      ...base,
      title: 'Nothing standard',
      meaning: `No shell convention covers ${code}. Bash would report 128 + n for a real time signal (SIGRTMIN is 34, so 162 and up), but almost nothing dies from those. More likely the program picked this number itself; its manual knows.`,
      containers: GENERIC_CONTAINERS,
    };
  }
  if (code === 255) {
    return {
      ...base,
      title: 'Exit status out of range',
      meaning:
        'exit -1, or any value past 255, wraps around to this (256 wraps to 0). ssh returns 255 when it could not connect at all, as opposed to the remote command failing. Older shells return it for exit with a non numeric argument.',
      containers:
        'A Kubernetes init container or a Job that runs ssh or rsync shows 255 when the connection, not the command, failed. ' + GENERIC_CONTAINERS,
      reproduce: 'bash -c "exit -1"; echo $?',
    };
  }
  // 3 to 125
  const sysexit = SYSEXITS[code];
  return {
    ...base,
    title: sysexit ? `sysexits.h: ${sysexit.split(',')[0]}` : 'Program defined',
    meaning: sysexit
      ? `From BSD sysexits.h, where ${code} is ${sysexit}. sendmail, Postfix and some command line tools use these; most programs do not.`
      : `No general meaning. Codes from 3 to 125 are the program's own; check its manual. Well known ones: curl 6 is could not resolve host, curl 7 is connection refused, curl 22 is an HTTP error with -f, rsync 23 is partial transfer, pg_isready 2 is no response.`,
    containers: GENERIC_CONTAINERS,
  };
}

function containersForSignal(sig: Signal): string {
  switch (sig.num) {
    case 9:
      return 'Kubernetes shows reason OOMKilled when the cgroup memory limit was hit and the kernel killed the biggest process. If the reason is only Error, the kubelet sent SIGKILL itself: the process ignored SIGTERM through the termination grace period (30 s by default), often because PID 1 is a shell script that does not forward signals. docker stop gives 10 s before it does the same.';
    case 15:
      return 'The expected code when a container is stopped and its process handles SIGTERM, or does not catch it at all. kubectl delete, a rolling update, a node drain and docker stop all begin with SIGTERM. If you see 137 instead, PID 1 was not listening; exec form in the Dockerfile, or tini, fixes that.';
    case 2:
      return 'docker run without -d forwards Ctrl+C to the container as SIGINT. In Kubernetes it is rare; nobody is at the keyboard.';
    case 6:
      return 'Common from runtimes that abort on fatal errors: Go on a panic in a cgo callback, the JVM on an internal error, and glibc on heap corruption. The core dump goes wherever core_pattern points on the node, not into the container.';
    case 11:
      return 'A native crash. In a container, check whether the image was built for the node architecture and whether a native library was swapped by a base image update.';
    case 13:
      return 'Usually from a log pipeline: a process writing to stdout after the thing reading it went away. Harmless if the main process ends anyway, puzzling in a sidecar.';
    case 1:
      return 'Often a reload gone wrong: a daemon that treats SIGHUP as reload will exit if the new configuration does not parse. Also what a process gets when its container runtime closes the attached terminal.';
    default:
      return GENERIC_CONTAINERS;
  }
}

// One dry line about the code, for the ones with a reputation.
export function remark(code: number): string | null {
  switch (code) {
    case 0:
      return 'Success. Enjoy it.';
    case 1:
      return 'Something went wrong and the program declined to say what. The logs know, probably.';
    case 2:
      return 'Either the shell is complaining about itself, or a GNU tool could not find the file you were so sure existed.';
    case 126:
      return 'Found it, cannot run it. chmod +x, or stop trying to execute a directory.';
    case 127:
      return 'Command not found. Usually a PATH problem, occasionally a typo, always at 2 am.';
    case 130:
      return 'Ctrl+C. You did this, and you know you did.';
    case 134:
      return 'Aborted. The program checked its own work and did not like what it found.';
    case 137:
      return 'Killed. If this is a container, it ate more memory than it was allowed, and the kernel was not asked twice.';
    case 139:
      return 'Segfault. It touched memory it did not own. Somewhere, a C programmer nods.';
    case 141:
      return 'Broken pipe. You piped into head, head left early, and nobody told the writer. Mostly harmless.';
    case 143:
      return 'Terminated politely. Something asked it to stop and it listened. This is the good ending.';
    case 255:
      return 'Out of range. Someone returned -1 and the byte did what bytes do.';
    default:
      return null;
  }
}

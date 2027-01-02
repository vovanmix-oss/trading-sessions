#!/usr/bin/env node
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getCalendar, listSupportedExchanges } from './calendar.js';

const HELP = `Usage:
  trading-sessions list [--json]
  trading-sessions session <MIC> <YYYY-MM-DD> [--json]
  trading-sessions schedule <MIC> <YYYY-MM-DD> [--json]
  trading-sessions phase <MIC> <ISO_UTC_TIMESTAMP|EPOCH_MS> [--json]
  trading-sessions range <MIC> <START> <END> [--json]
  trading-sessions settle <MIC> <TRADE_DATE> [--json]

Exit codes:
  0  Success
  2  CLI usage, unknown flag/MIC, or invalid/out-of-range ISO date/timestamp
`;

export interface CliIo {
  stdout: (chunk: string) => void;
  stderr: (chunk: string) => void;
}

const defaultIo: CliIo = {
  stdout: (s) => {
    process.stdout.write(s);
  },
  stderr: (s) => {
    process.stderr.write(s);
  },
};

function emitCliError(io: CliIo, asJson: boolean, message: string): number {
  if (asJson) {
    io.stdout(JSON.stringify({ ok: false, error: message, exitCode: 2 }) + '\n');
  } else {
    io.stderr(`trading-sessions error: ${message}\n`);
  }
  return 2;
}

function parseTimestampArg(raw: string): number {
  if (/^-?\d+$/.test(raw)) {
    return Number(raw);
  }
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) {
    throw new Error(`Invalid UTC timestamp '${raw}' (expected ISO-8601 timestamp or epoch milliseconds)`);
  }
  return ms;
}

export function runCli(argv: readonly string[], io: CliIo = defaultIo): number {
  const asJson = argv.includes('--json');
  if (argv.length === 0 || argv.includes('-h') || argv.includes('--help')) {
    if (asJson && (argv.includes('-h') || argv.includes('--help'))) {
      io.stdout(JSON.stringify({ ok: true, usage: HELP.trim() }) + '\n');
      return 0;
    }
    io.stdout(HELP);
    return 0;
  }

  const positionals: string[] = [];
  for (const arg of argv) {
    if (arg === '--json') continue;
    if (arg.startsWith('-')) {
      return emitCliError(io, asJson, `unknown option '${arg}'`);
    }
    positionals.push(arg);
  }

  const cmd = positionals[0];
  if (!cmd) {
    return emitCliError(io, asJson, 'missing subcommand (expected list, session, schedule, phase, range, or settle)');
  }

  try {
    if (cmd === 'list') {
      if (positionals.length !== 1) throw new Error('list takes no positional arguments');
      const mics = listSupportedExchanges();
      if (asJson) {
        io.stdout(JSON.stringify(mics, null, 2) + '\n');
      } else {
        io.stdout(`Supported exchanges (${mics.length}): ${mics.join(', ')}\n`);
      }
      return 0;
    }
    if (cmd === 'session') {
      if (positionals.length !== 3) throw new Error('session requires <MIC> <YYYY-MM-DD>');
      const cal = getCalendar(positionals[1]!);
      const date = positionals[2]!;
      const session = cal.getSession(date);
      if (asJson) {
        io.stdout(
          JSON.stringify(
            session ?? { mic: cal.mic, date, isOpen: false, holidayReason: cal.holidayReason(date) },
            null,
            2,
          ) + '\n',
        );
      } else if (session) {
        const earlyNote = session.isEarlyClose ? `, Early Close: ${session.earlyCloseReason}` : '';
        io.stdout(
          `${cal.mic} ${session.date}: OPEN ${session.openLocal}–${session.closeLocal} ${session.timeZone} (${session.tradingMinutes} min${earlyNote})\n`,
        );
      } else {
        io.stdout(`${cal.mic} ${date}: CLOSED (${cal.holidayReason(date)})\n`);
      }
      return 0;
    }
    if (cmd === 'schedule') {
      if (positionals.length !== 3) throw new Error('schedule requires <MIC> <YYYY-MM-DD>');
      const cal = getCalendar(positionals[1]!);
      const sched = cal.getSessionSchedule(positionals[2]!);
      if (asJson) {
        io.stdout(JSON.stringify(sched, null, 2) + '\n');
      } else {
        const parts: string[] = [];
        if (sched.preMarket) parts.push(`pre=${sched.preMarket.startLocal}-${sched.preMarket.endLocal}`);
        if (sched.regular) parts.push(`reg=${sched.regular.openLocal}-${sched.regular.closeLocal}`);
        if (sched.afterHours) parts.push(`ah=${sched.afterHours.startLocal}-${sched.afterHours.endLocal}`);
        if (sched.overnightAts) parts.push(`overnight=${sched.overnightAts.startLocal}-${sched.overnightAts.endLocal}(+1d)`);
        io.stdout(
          `${cal.mic} ${sched.date}: ${parts.length > 0 ? parts.join(' | ') : `CLOSED (${sched.holidayReason})`}\n`,
        );
      }
      return 0;
    }
    if (cmd === 'phase') {
      if (positionals.length !== 3) throw new Error('phase requires <MIC> <ISO_UTC_TIMESTAMP|EPOCH_MS>');
      const cal = getCalendar(positionals[1]!);
      const utcMs = parseTimestampArg(positionals[2]!);
      const phase = cal.getPhaseAt(utcMs);
      const isOpenRegular = phase === 'regular';
      if (asJson) {
        io.stdout(JSON.stringify({ mic: cal.mic, utcMs, phase, isOpenRegular }) + '\n');
      } else {
        io.stdout(`${cal.mic} @ ${new Date(utcMs).toISOString()}: ${phase}\n`);
      }
      return 0;
    }
    if (cmd === 'range') {
      if (positionals.length !== 4) throw new Error('range requires <MIC> <START> <END>');
      const cal = getCalendar(positionals[1]!);
      const sessions = cal.sessionsInRange(positionals[2]!, positionals[3]!);
      if (asJson) {
        io.stdout(JSON.stringify(sessions, null, 2) + '\n');
      } else {
        io.stdout(`${cal.mic} ${positionals[2]}..${positionals[3]}: ${sessions.length} trading session(s)\n`);
        for (const s of sessions) {
          io.stdout(`  ${s.date} ${s.openLocal}–${s.closeLocal} (${s.tradingMinutes}m${s.isEarlyClose ? ' early' : ''})\n`);
        }
      }
      return 0;
    }
    if (cmd === 'settle') {
      if (positionals.length !== 3) throw new Error('settle requires <MIC> <TRADE_DATE>');
      const cal = getCalendar(positionals[1]!);
      const tradeDate = positionals[2]!;
      const settlementDate = cal.settlementDate(tradeDate);
      if (asJson) {
        io.stdout(JSON.stringify({ mic: cal.mic, tradeDate, settlementDate }) + '\n');
      } else {
        io.stdout(`${cal.mic} trade ${tradeDate} -> settles ${settlementDate}\n`);
      }
      return 0;
    }
    return emitCliError(io, asJson, `unknown subcommand '${cmd}'`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return emitCliError(io, asJson, msg);
  }
}

export function isDirect(metaUrl: string, argv1: string | undefined): boolean {
  if (!argv1) return false;
  try {
    return realpathSync(fileURLToPath(metaUrl)) === realpathSync(resolve(argv1));
  } catch {
    return metaUrl === pathToFileURL(resolve(argv1)).href;
  }
}

/* v8 ignore next 3 */
if (isDirect(import.meta.url, process.argv[1])) {
  process.exitCode = runCli(process.argv.slice(2));
}

#!/usr/bin/env node
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getCalendar, listSupportedExchanges } from './calendar.js';

const HELP = `Usage:
  trading-sessions list [--json]
  trading-sessions session <MIC> <YYYY-MM-DD> [--json]
  trading-sessions range <MIC> <START> <END> [--json]
  trading-sessions settle <MIC> <TRADE_DATE> [--json]
`;

export function runCli(argv: readonly string[]): number {
  const args = argv.filter((a) => a !== '--json');
  const cmd = args[0];
  if (!cmd || cmd === '-h' || cmd === '--help') {
    process.stdout.write(HELP);
    return 0;
  }
  try {
    if (cmd === 'list') {
      process.stdout.write(JSON.stringify(listSupportedExchanges(), null, 2) + '\n');
      return 0;
    }
    if (cmd === 'session') {
      if (!args[1] || !args[2]) throw new Error('session requires <MIC> <YYYY-MM-DD>');
      const cal = getCalendar(args[1]);
      const date = args[2];
      const session = cal.getSession(date);
      process.stdout.write(
        JSON.stringify(
          session ?? { mic: cal.mic, date, isOpen: false, holidayReason: cal.holidayReason(date) },
          null,
          2,
        ) + '\n',
      );
      return 0;
    }
    if (cmd === 'range') {
      if (!args[1] || !args[2] || !args[3]) throw new Error('range requires <MIC> <START> <END>');
      const cal = getCalendar(args[1]);
      const sessions = cal.sessionsInRange(args[2], args[3]);
      process.stdout.write(JSON.stringify(sessions, null, 2) + '\n');
      return 0;
    }
    if (cmd === 'settle') {
      if (!args[1] || !args[2]) throw new Error('settle requires <MIC> <TRADE_DATE>');
      const cal = getCalendar(args[1]);
      const tradeDate = args[2];
      process.stdout.write(
        JSON.stringify({ mic: cal.mic, tradeDate, settlementDate: cal.settlementDate(tradeDate) }) + '\n',
      );
      return 0;
    }
    process.stderr.write(`trading-sessions error: unknown subcommand '${cmd}'\n`);
    return 2;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`trading-sessions error: ${msg}\n`);
    return 2;
  }
}

function isDirect(metaUrl: string, argv1: string | undefined): boolean {
  if (!argv1) return false;
  try {
    return realpathSync(fileURLToPath(metaUrl)) === realpathSync(resolve(argv1));
  } catch {
    return metaUrl === pathToFileURL(resolve(argv1)).href;
  }
}

if (isDirect(import.meta.url, process.argv[1])) {
  process.exitCode = runCli(process.argv.slice(2));
}

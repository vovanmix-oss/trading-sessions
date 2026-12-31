#!/usr/bin/env node
import { getCalendar, listSupportedExchanges } from './calendar.js';

export function runCli(argv: readonly string[]): number {
  const cmd = argv[0];
  if (!cmd || cmd === '-h' || cmd === '--help') {
    process.stdout.write(
      'Usage:\n  trading-sessions list\n  trading-sessions session <MIC> <YYYY-MM-DD>\n  trading-sessions range <MIC> <START> <END>\n  trading-sessions settle <MIC> <TRADE_DATE>\n',
    );
    return 0;
  }
  if (cmd === 'list') {
    process.stdout.write(JSON.stringify(listSupportedExchanges(), null, 2) + '\n');
    return 0;
  }
  if (cmd === 'session') {
    const cal = getCalendar(argv[1] ?? '');
    const date = argv[2] ?? '';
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
    const cal = getCalendar(argv[1] ?? '');
    const sessions = cal.sessionsInRange(argv[2] ?? '', argv[3] ?? '');
    process.stdout.write(JSON.stringify(sessions, null, 2) + '\n');
    return 0;
  }
  if (cmd === 'settle') {
    const cal = getCalendar(argv[1] ?? '');
    const tradeDate = argv[2] ?? '';
    process.stdout.write(JSON.stringify({ mic: cal.mic, tradeDate, settlementDate: cal.settlementDate(tradeDate) }) + '\n');
    return 0;
  }
  process.stderr.write(`Unknown subcommand: ${cmd}\n`);
  return 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = runCli(process.argv.slice(2));
}

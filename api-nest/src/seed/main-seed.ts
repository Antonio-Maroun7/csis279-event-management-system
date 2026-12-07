import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { SeedModule } from './seed.module.js';
import { SectionReport, SeedReport, SeedService } from './seed.service.js';
import { parseSeedOptions, SeedError } from './seed-options.js';

/**
 * One line of the report, e.g. "categories: 3 created, 4 already there, 0 skipped".
 * @param name the section
 * @param section what it did
 * @param dryRun true: "would be created"
 * @returns the line, followed by one indented line per skipped row
 */
export const formatSection = (
  name: string,
  section: SectionReport,
  dryRun: boolean,
): string => {
  const lines = [
    `${name.padEnd(14)} ${section.created} ${dryRun ? 'would be created' : 'created'}, ` +
      `${section.existing} already there, ${section.skipped.length} skipped`,
  ];
  for (const skip of section.skipped) {
    lines.push(`${''.padEnd(16)}- skipped "${skip.name}": ${skip.reason}`);
  }
  return lines.join('\n');
};

/**
 * @param report what the seed did
 * @returns the whole report, ready to print
 */
export const formatReport = (report: SeedReport): string => {
  const lines = [
    report.dryRun
      ? 'DRY RUN: nothing was saved (everything was rolled back)'
      : 'Seed finished',
    formatSection('categories:', report.categories, report.dryRun),
    formatSection('venues:', report.venues, report.dryRun),
    formatSection('events:', report.events, report.dryRun),
  ];
  if (report.registrations) {
    lines.push(
      formatSection('registrations:', report.registrations, report.dryRun),
      `${''.padEnd(15)}${report.registrations.checkIns} ticket(s) checked in`,
    );
  } else {
    lines.push(
      'registrations: none (add -- --with-registrations to create some)',
    );
  }
  lines.push(
    `users:         ${report.users.before} before, ${report.users.after} after (the seed never writes users)`,
    `user_roles:    ${report.userRoles.before} before, ${report.userRoles.after} after`,
    'Past / completed events are not seeded: the database refuses an event that starts in the past.',
  );
  return lines.join('\n');
};

/**
 * `npm run seed -- [--dry-run] [--with-registrations] [--organizer=<email>]`
 * Boots only the configuration and the database (no server), runs the
 * seed, prints the report and exits: 0 when it worked, 1 otherwise (the
 * failed section was rolled back).
 * @returns resolves when the process is about to exit
 */
async function main(): Promise<void> {
  let code = 0;
  const app = await NestFactory.createApplicationContext(SeedModule, {
    logger: ['error', 'warn'],
  });
  try {
    const options = parseSeedOptions(process.argv.slice(2), process.env);
    const report = await app.get(SeedService).run(options);
    console.log(formatReport(report));
  } catch (error) {
    code = 1;
    const parent = (error as { parent?: { message?: string } }).parent;
    console.error(
      error instanceof SeedError
        ? `Seed stopped: ${error.message}`
        : `Seed failed, the section was rolled back: ${parent?.message ?? (error as Error).message}`,
    );
  } finally {
    await app.close();
  }
  process.exit(code);
}

void main();

#!/usr/bin/env node
/**
 * Starts Vitest (npm test / test:watch / test:cov pass their arguments here).
 *
 * Why a launcher: on Windows a terminal opened as "c:\..." (lowercase drive
 * letter, e.g. VS Code's) makes Vitest load two copies of itself ("c:/" and
 * "C:/" are different module paths for Node), and every test file then fails
 * with "Cannot read properties of undefined (reading 'config')". Starting it
 * from the same folder spelled with an uppercase drive letter avoids that.
 * On other systems the folder is unchanged.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";

const upperDrive = (folder) => folder.replace(/^[a-z]:/, (drive) => drive.toUpperCase());

const project = upperDrive(path.resolve(import.meta.dirname, ".."));
const entry = path.join(project, "node_modules", "vitest", "vitest.mjs");

const result = spawnSync(process.execPath, [entry, ...process.argv.slice(2)], {
  cwd: project,
  stdio: "inherit",
});
process.exit(result.status ?? 1);

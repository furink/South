#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localCli = path.join(__dirname, 'nexus_cli.mjs');
const repoCli = path.resolve(__dirname, '..', 'scripts', 'nexus_cli.mjs');
const cliPath = fs.existsSync(localCli) ? localCli : repoCli;
const { executarCliNexus } = await import(pathToFileURL(cliPath).href);

process.exit(executarCliNexus(process.argv.slice(2)));

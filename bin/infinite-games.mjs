#!/usr/bin/env node
import {runCli} from '../src/cli.js';
try{await runCli();}catch(error){console.error(`Infinite Games: ${error.message}`);process.exitCode=1;}

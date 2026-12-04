#!/usr/bin/env node
import { runMetaCli } from "./meta-api.ts";

if (import.meta.main)
  runMetaCli("instagram").catch((error: unknown) => {
    console.error(
      error instanceof Error ? error.message : "Instagram publishing failed.",
    );
    process.exitCode = 1;
  });

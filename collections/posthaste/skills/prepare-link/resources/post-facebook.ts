#!/usr/bin/env node
import { runMetaCli } from "./meta-api.ts";

if (import.meta.main)
  runMetaCli("facebook").catch((error: unknown) => {
    console.error(
      error instanceof Error ? error.message : "Facebook publishing failed.",
    );
    process.exitCode = 1;
  });

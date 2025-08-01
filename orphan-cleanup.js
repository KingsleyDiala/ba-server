#!/usr/bin/env node

// This script triggers the orphaned S3 file cleanup job.
// Usage: pnpm run orphan-cleanup

import "./dist/src/services/files/orphanCleanupJob.js";

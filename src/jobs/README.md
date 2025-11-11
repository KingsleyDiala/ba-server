# Cron Jobs Documentation

This directory contains automated background jobs that run on scheduled intervals to maintain the application's health and performance.

## 🕒 Available Jobs

### Session Cleanup Job

**Purpose**: Automatically delete old sessions and refresh tokens to maintain database performance and comply with data retention policies.

**Schedule**: Every midnight (00:00 UTC)
**Retention Period**: 90 days (configurable)
**Cron Expression**: `0 0 * * *`

**What it does**:

- Deletes sessions older than 90 days that are revoked or expired
- Removes associated refresh tokens
- Logs cleanup operations for audit purposes
- Provides performance metrics

## 🔧 Configuration

### Environment Variables

```env
# Optional: Override default cleanup age (defaults to 90 days)
SESSION_CLEANUP_DAYS=90

# Optional: Override cleanup schedule (defaults to midnight)
SESSION_CLEANUP_SCHEDULE="0 0 * * *"
```

### Startup Integration

The cron jobs are automatically started when the server boots up in `src/server.ts`:

```typescript
// Start cron jobs after server is running
startAllJobs();
```

## 🔗 Admin API Endpoints

### Get Cron Job Status

```http
GET /api/v1/admin/cron-jobs/status
Authorization: Bearer <access_token>
```

### Get Session Statistics

```http
GET /api/v1/admin/sessions/stats
Authorization: Bearer <access_token>
```

### Manually Trigger Session Cleanup

```http
POST /api/v1/admin/sessions/cleanup/trigger
Authorization: Bearer <access_token>
```

### Test Session Cleanup (Dry Run)

```http
GET /api/v1/admin/sessions/cleanup/test?days=90
Authorization: Bearer <access_token>
```

### Get Detailed Session Information

```http
GET /api/v1/admin/sessions/detailed?limit=10&offset=0
Authorization: Bearer <access_token>
```

## 📊 Monitoring & Logging

### Console Logs

All cron job operations are logged to the console with timestamps:

```text
[2025-08-10T00:00:00.000Z] Starting session cleanup job...
[2025-08-10T00:00:01.234Z] Session cleanup completed:
  - Sessions deleted: 15
  - Duration: 1234ms
```

### Audit Logs

Cleanup operations are automatically logged to the `audit_logs` table:

- **Success**: `SESSION_CLEANUP_SUCCESS`
- **Failure**: `SESSION_CLEANUP_FAILED`

### Database Metrics

Monitor session distribution:

- **Active**: Not revoked and not expired
- **Revoked**: Manually logged out or revoked
- **Expired**: Past expiration date

## 🛠️ Manual Operations

### Programmatic Access

```typescript
import {
  triggerSessionCleanupManually,
  getSessionCleanupJobStatus,
} from "./jobs/session-cleanup.js";

// Manual cleanup
const result = await triggerSessionCleanupManually();

// Check status
const status = getSessionCleanupJobStatus();
```

### Emergency Cleanup

If you need to clean up sessions immediately:

```bash
# Using the admin API
curl -X POST http://localhost:8000/api/v1/admin/sessions/cleanup/trigger \
  -H "Authorization: Bearer YOUR_TOKEN"
```

## 📈 Performance Considerations

### Database Indexes

Ensure these indexes exist for optimal performance:

```sql
-- For session cleanup queries
CREATE INDEX idx_sessions_cleanup ON sessions(is_revoked, updated_at);
CREATE INDEX idx_sessions_expires ON sessions(expires_at);

-- For refresh token cleanup
CREATE INDEX idx_refresh_tokens_session ON refresh_tokens(session_id);
```

### Batch Size

The cleanup operations process all matching records in a single transaction. For very large datasets, consider:

1. Adding batch processing
2. Running during low-traffic hours
3. Monitoring query performance

## 🚨 Error Handling

### Graceful Degradation

- Cleanup failures don't affect main application
- Errors are logged but don't crash the server
- Failed cleanups are retried on next schedule

### Alerts & Monitoring

Consider setting up alerts for:

- Cleanup job failures
- Unusually high session counts
- Long cleanup durations
- Database performance issues

## 🔄 Adding New Jobs

To add a new cron job:

1. **Create job file**: `src/jobs/your-job.ts`
2. **Export functions**: `startYourJob()`, `stopYourJob()`
3. **Update index**: Add to `src/jobs/index.ts`
4. **Add to startup**: Include in `startAllJobs()`

### Job Template

```typescript
import cron from "node-cron";

const SCHEDULE = "0 2 * * *"; // 2 AM daily

export function startYourJob(): void {
  cron.schedule(
    SCHEDULE,
    async () => {
      try {
        console.log(`[${new Date().toISOString()}] Starting your job...`);
        // Your job logic here
        console.log(`[${new Date().toISOString()}] Your job completed`);
      } catch (error) {
        console.error(`[${new Date().toISOString()}] Your job failed:`, error);
      }
    },
    {
      scheduled: true,
      timezone: "UTC",
      name: "your-job",
    }
  );
}

export function stopYourJob(): void {
  const task = cron.getTasks().get("your-job");
  if (task) {
    task.stop();
  }
}
```

## 📝 Best Practices

1. **UTC Timezone**: Always use UTC for consistency
2. **Error Handling**: Wrap job logic in try-catch
3. **Logging**: Include timestamps and operation details
4. **Audit Trails**: Log important operations to database
5. **Graceful Shutdown**: Stop jobs on server shutdown
6. **Resource Limits**: Consider memory and CPU usage
7. **Testing**: Provide dry-run capabilities
8. **Monitoring**: Include health check endpoints

## 🔍 Troubleshooting

### Common Issues

**Job not running**:

- Check server logs for startup errors
- Verify cron expression syntax
- Ensure job is properly registered

**Performance issues**:

- Check database indexes
- Monitor cleanup duration
- Consider off-peak scheduling

**Memory usage**:

- Monitor large dataset processing
- Consider batch processing for large cleanups
- Check for memory leaks in job logic

### Debug Commands

```typescript
// Check if jobs are registered
console.log(cron.getTasks());

// Manual job execution
await executeSessionCleanup();

// Get job status
const status = getSessionCleanupJobStatus();
```

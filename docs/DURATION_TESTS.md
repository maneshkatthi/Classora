# Extended Supabase verification · 1 January 2027

**Release on hold.** The original leak below prompted migration 004. [Checklist](SUPABASE_CHECKLIST.md) remains at 13 of 23.

## Post-fix verification on 1 January 2027

The backend now reuses the first upload token. The private grant row is erased when the reservation leaves started status. Concurrent retries and a simulated last-minute retry passed against real loopback Storage. The full isolated suite passed 13 reported tests. The Admin deadline test now compares the stored deadline at login with the earlier of the actual provider expiry and one hour.

Two fresh wall-clock runs resumed interrupted transfers at byte 6,291,456, matched 6,591,471 bytes and passed the simulated quota recovery check. The first expired read returned 400. The minute-119 probe ran too late in both runs. The first deadline was 09:34:28 UTC and retry occurred at 12:26:48. The second deadline was 14:30:13 and retry occurred at 14:42:44. Both commands exited 1 because the expired reservation returned 409 instead of the expected pre-expiry 200. Each stack had zero saved grants and exactly two objects totaling 6,591,493 bytes afterward. Neither run reached the direct late Storage POST. Repeat on a continuously awake machine through minute 131 before closing this item. Both stacks were discarded.

## Historical findings before migration 004

## Late upload reproduction

The test ran against fresh local Supabase Auth, PostgreSQL and Storage on loopback. All files and accounts were synthetic. Times below are UTC. No database clocks or reservation timestamps were changed.

| Time | Observed result |
|---|---|
| 05:01:48 | Created two reservations. Original deadlines were around 07:01:48. |
| 07:00:48 | Same idempotency key returned the same reservation and deadline, but a new Storage grant valid until 09:00:48. A separate original grant still worked. |
| 07:01:58 | The original control grant returned HTTP 400. The app refused expired completion and re-reservation with HTTP 409. |
| 07:11:59 | A sweep marked the retried reservation removed. Two objects totaling 6,591,493 bytes remained. The later grant accepted 22 bytes. App completion returned 409. Another sweep left three objects totaling 6,591,515 bytes. The late key still existed with a removed database row. |

The pre-004 application could undercount private storage. No successful publication of the late file was observed. The original reservation code reused the original expiry, while the backend requested a new Storage signature. Cleanup eligibility still follows the original deadline plus ten minutes. Retain cleanup responsibility until the last issued permission and any in-progress transfer can no longer create an object. Verify deletion, cancellation, quota accounting and unrelated objects on retest.

## Other results

- A connection was deliberately closed partway through the second real TUS PATCH. HEAD returned 6,291,456. Resuming produced the original 6,591,471 bytes exactly. Zero completed objects were visible during the interruption. That count excludes any transient multipart data.
- Active, previous and cancelled objects totaled 6,591,515 bytes. Successful verification response bodies totaled the same amount including invalid content. A synthetic queued-byte record exercised the 900,000,000-byte application limit, rejection and recovery. This does not measure billed egress or hosted quotas.
- The original run had a second failed assertion when a relative timer fired early. A nominal 15-minute timer took only 13 minutes 51 seconds by UTC. Two independent signed-read probes supersede that result. The 600-second grant returned 200 at minus 3 seconds and 400 at plus 15 seconds. The UTC-guarded repeat returned 200 at minus 10 and 400 at plus 2. The retained tests now check wall time.
- The guarded repeat checked the active Admin at minute 59 and rejected it at 61. The idle CR was rejected at minute 31. The active CR remained authorized through 90 minutes. This does not test the full eight-hour deadline. The reported 11:46–11:50 outage, assuming IST, overlapped the Admin checks. Local requests continued. Internet loss did not sever loopback.
- Desktop Chrome verified same-profile visibility, separate-profile isolation, cancellation of clearing, explicit IndexedDB eviction and successful re-preparation. Chrome quota override did not reliably force a full disk. The existing simulated quota test passed. Actual pressure, automatic eviction and physical board behavior remain open.

## Repeat locally

Use a fresh unlinked CLI project with the four migrations, an empty private Docker daemon, a Unix socket matching the test guard under /var/tmp/classora-duration-<digits>/verify.sock and ports 54321 and 54322 bound only to 127.0.0.1. Run Node 24 from that staging directory with CLASSORA_DURATION=disposable and the absolute path to backend/tests/duration.mjs. Allow at least 131 minutes. After its start message, run session-duration.mjs and, after the replacement upload, read-duration.mjs in the same environment. The optional CLASSORA_REPEAT=wall-time session repeat expects exactly the first three synthetic users. The retry must reuse the original token and cleanup must leave no late object. The original run's stack, test volumes and temporary runtime were discarded.

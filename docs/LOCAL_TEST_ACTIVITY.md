# Classora local test activity

## Follow-up verification

All 48 reported results passed with zero failures or skips, including nested results. The backend and both portals passed TypeScript checks.

| Suite | Passed |
|---|---:|
| Backend, management and release regression | 30 |
| Windows Chrome classroom files and workflows | 2 |
| Production board simulation | 1 |
| Fresh local Supabase with Linux Chromium | 15 |

The five release results repeated on Linux are counted only once. The classroom browser suite deliberately injected a 503 and recovered at the expected offset. The board build retained its large-chunk warning.

After a WSL service failure and an approved Ubuntu restart, the earlier WSL temporary directory and its cached volumes were no longer present. Docker Desktop volumes were untouched. A separate classora-verify project used a private daemon, Node 24.24.0 and copied migrations verified against the repository. A temporary test adapter selected the new container name and Chromium for the board test. Assertions were unchanged. Docker verified 127.0.0.1 on ports 54321 and 54322 before fixture writes.

The integrated suite completed in 36.5 seconds. Auth and role isolation, session expiry, signed transfers, offline PDF viewing, cleanup retry and concurrent last-Admin protection passed. The disposable stack, its fixture volumes, network, runtime and adapter were removed. No test listeners remained. No deployment or live database access occurred. Physical Teachmint and faculty-file acceptance remain pending. The checklist stays at 13 of 23.

## Earlier activity

Updated 31 December 2026. This log covers local Classora testing and setup on this PC. Later actions and cleanup will be added here.

## Tests completed
Management and student production builds passed; the student build warned of chunks over 500 kB. Synthetic classroom-browser tests passed 2/2, local regression 30/30, and simulated board 1/1. A later backend run passed 22/22, management phase 3 passed 3/3, and board simulation 1/1. Backend and both portal typechecks passed. These used loopback and fixtures, not physical hardware.

Actual Teachmint hardware, faculty files, external Office rendering, real grant expiry/interruption, provider quota and hosted acceptance remain unverified. No deployment or live-data writes were made in this setup.

## Local Supabase attempts
An unlinked staging copy was created at the temporary Windows staging directory with only the local config and three migrations. Docker Desktop started the database twice, but published port 54322 on all interfaces rather than loopback, including after a dedicated loopback-default bridge was tried. Both starts were interrupted before fixture writes.

After interruption, no containers or listeners on 54321/54322 remained and the temporary bridge was removed. Images and volumes were retained. The Windows Firewall prompt was cancelled; no Windows firewall rule was added.

## Software and artifacts
Docker Desktop 4.103.0 was installed per-user with WSL 2 at the per-user installation directory. Its CLI is in resources\bin. The user accepted Docker's agreement; sign-in was skipped.

Supabase CLI 3.8.0 was run via npm; its Windows binary is cached under the Windows npm cache. Ubuntu WSL received iptables, nftables, libip4tc2 and libip6tc2 from Ubuntu; libnftables1 was upgraded. These are system packages, with tools under /usr/sbin.

Docker Engine 27.5.1 static archive was downloaded from Docker's official download.docker.com site and extracted to the isolated WSL test directory in Ubuntu WSL. It is a temporary test binary, not a system-wide Docker Engine install. Existing Ubuntu Node 18.19.1 and npm 9.2.0 were used.

The first WSL daemon launch failed because two bridge options were mutually exclusive. A retry uses a private Unix socket and data root under the isolated WSL test directory. The temporary classora0 bridge and a separate loopback-default classora1 network were created for this test. Only config.toml and three migrations were copied to the unlinked stage directory there. Supabase image downloads encountered registry rate limits and retried; the test was still in progress at this point.

## Optional removal guidance
Do not remove anything until testing has stopped and you have kept any results you need. This report is docs/LOCAL_TEST_ACTIVITY.md in the Classora repository.

- Docker Desktop: Settings > Apps > Installed apps > Docker Desktop > Uninstall. Back up Docker data first; uninstalling or resetting can affect other projects. The program is under the per-user installation directory.

- Desktop staging: after testing stops, delete the temporary Windows staging directory in File Explorer. Inspect Docker Desktop volumes and images and remove only test items no longer needed; deleting a volume deletes its data. The retained volume is supabase_db_classora-local. Do not prune all Docker data.

- Ubuntu temporary Engine: once the private daemon is stopped and cleanup verified, its archive, binaries, data root, socket and staged copy are under the isolated WSL test directory. That specific directory can be removed from Ubuntu as root; do not delete unrelated /tmp files.

- Supabase CLI caches: Windows uses the Windows npm cache; Ubuntu used the Linux npm cache. These are caches, not global CLI installs. Remove only the matching cache directory if no longer needed, not the entire cache.

- Ubuntu packages: iptables, nftables, libip4tc2 and libip6tc2 were added; libnftables1 was upgraded. These are shared system packages. Review dependencies and other workloads before removal. As root, apt-get -s remove iptables nftables libip4tc2 libip6tc2 only simulates removal. Proceed only if its proposed removals are acceptable; do not blindly downgrade libnftables1.

## WSL attempt and cleanup (18:21 UTC)

The private WSL Docker daemon used a Unix socket and a separate data root under the isolated WSL test directory. Supabase image pulling was interrupted before the database or other test containers started; the registry reported a rate limit. No synthetic fixtures or live data were written. The integration test remains unrun.

The private Docker network was removed, the daemon stopped, and the classora0 bridge deleted. The temporary Docker-only nftables tables were removed after inspection. Follow-up checks showed empty nft and legacy iptables rules, only lo and eth0, the original routes and IPv4 forwarding value of 1, no dockerd process, and no listeners on 54321 or 54322. Windows Firewall was not changed.

The WSL integration test needs Linux Node.js 24.2 or later; Ubuntu currently has Node.js 18. The temporary WSL data directory and downloaded images remain for a possible retry.

With approval, portable Linux Node.js 24.24.0 was downloaded from nodejs.org into the isolated WSL test directory, verified against the official SHA-256 manifest and extracted there. Ubuntu's system Node 18 was not replaced. Removing that temporary directory also removes this portable copy.

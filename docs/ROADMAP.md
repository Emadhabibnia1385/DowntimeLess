# Roadmap and feature map

What DowntimeLess takes from the three systems it merges, and where each idea lands.

| Idea | Source | DowntimeLess design |
| --- | --- | --- |
| Monitor types: ping, TCP, HTTP(s), keyword, DNS, push | Uptime Kuma | One `monitor` model. Every agent is also a **probe location**, so each check runs from several servers, not only from the master. |
| Push monitors / heartbeat | Uptime Kuma | The agent report is the heartbeat; a server with no report for 3 intervals is `offline`. |
| 20-second intervals, retries before alert, resend while down | Uptime Kuma | Per-monitor `interval_s`, `retries`, `resend_every`. |
| Status page, optional custom domain | Uptime Kuma | Public read-only page per group of servers, no secrets (phase 3). |
| Maintenance windows | Uptime Kuma | Silence alerts and block failover during a window. |
| Monitoring groups with an error threshold | cloudflare-telegram-bot | **Probe group**: "down only if at least N of M probes fail". This is the same rule the ops skill demands (two in-country probes must agree). |
| Failover: switch DNS to a healthy backup IP | cloudflare-telegram-bot | DNS **rule** per Cloudflare name: pool of IPs (relays), probe group, thresholds. Guards: never remove the last record, two probes agree, data-path test before re-adding, every change logged and sent to Telegram. Starts as "propose and ask in Telegram", auto mode is opt-in per rule. |
| Weighted load balancing (weighted random / round robin) | cloudflare-telegram-bot | Pool entries carry a weight; the rule keeps the heaviest healthy subset in DNS and rotates it. Respects per-relay quota and real-user MB/conn from the agent. |
| Per-rule alert recipients | cloudflare-telegram-bot | Each monitor/rule has its own Telegram chat or group list. |
| Alias for domains and records | cloudflare-telegram-bot | `alias` field on servers, monitors, DNS names. |
| Bulk change, move/copy record, backup/restore as JSON | cloudflare-telegram-bot | DNS tools page; backup/restore of the whole DowntimeLess config too. |
| Multiple DNS providers (Cloudflare, ArvanCloud) | cloudflare-telegram-bot | `dns_provider` interface; Cloudflare first, ArvanCloud second. |
| Hetzner Cloud: power, reboot, traffic and cost | cloudflare-telegram-bot | `cloud_provider` interface (Hetzner first): purchased traffic, remaining GB, alert days ahead. |
| Relay-to-exit data path measured in delivered bytes, real users per relay | vpnopsnyx | Agent jobs: `speedtest_*`, listener checks, `ss` counters like `realuse.sh`. |
| Safe upgrade/reboot | vpnopsnyx | Whitelisted jobs behind a per-server permission level and human approval. |

## Phases

1. **v0.1 (done)**: installer menu, Telegram login + password, servers, agent metrics, link matrix, dashboard, issues, API keys, offline alerts.
2. **Removed (migration 024)**: SSL certificate monitoring, per-pair traffic accounting and the PasarGuard panel connector were taken out together with their tables, logs and alert state. The server role `panel` stays as a plain classification.
3. **Topology (next)**: every exit-to-relay tunnel (kind, ports, direction), shown as a map with live state from the agents and the link matrix; the `/bgp` page is its first cut (done: relay-to-foreign edges from DNAT and tunnel configs, several addresses per foreign server, unassigned addresses, the followed Cloudflare account synced every 10 minutes with each domain drawn to the relays behind it, and owner-only add/remove of one line; next: tunnel kind and direction, numgen pool members).
4. **Traffic quota**: purchased-traffic ledger ("I bought 2 TB"), remaining GB, alerts N days ahead. Per-pair byte accounting and the traffic page are gone.
5. **Cloudflare**: tokens per account, DNS name inventory, add/remove/disable IPs, per-name health (two probes must agree, never remove the last record, data test before re-adding), failover and weighted load balancing, change log.
6. **Panels**: dropped for now; the PasarGuard section was removed and no other panel connector is planned.
7. **Monitors + status page**: HTTP/TCP/keyword/DNS monitors from several probe locations, maintenance windows, public status page.
8. **Speed jobs, upgrade/reboot jobs, ArvanCloud and Hetzner providers, AI operator.**

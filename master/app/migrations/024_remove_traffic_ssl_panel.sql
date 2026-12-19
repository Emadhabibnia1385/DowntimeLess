-- The traffic, SSL certificate and PasarGuard panel sections are gone: drop their tables and every row that only existed for them
-- (history, alert state, acknowledgements, routes, thresholds, queued jobs). Servers and the shared metrics stay as they are.

DROP TABLE IF EXISTS link_traffic;
DROP TABLE IF EXISTS link_prev;
DROP TABLE IF EXISTS node_usage;
DROP TABLE IF EXISTS domains;

DELETE FROM check_ignores WHERE kind IN ('node', 'inbound');

DELETE FROM jobs WHERE kind IN ('cert_renew', 'cert_delete');

DELETE FROM events
 WHERE kind = 'acct_toggled'
    OR (kind = 'job_created' AND (title GLOB '*: cert_renew' OR title GLOB '*: cert_delete'))
    OR (kind = 'job_done' AND (title GLOB 'cert_renew: *' OR title GLOB 'cert_delete: *'))
    OR (kind IN ('issue_opened', 'issue_closed') AND (
         title GLOB '*: ssl_*' OR title GLOB '*: node_down*' OR title GLOB '*: node_silent*' OR title GLOB '*: node_usage_drop*'
         OR title GLOB '*: inbound_without_group*' OR title GLOB '*: reseller_quota*' OR title GLOB '*: panel_version_changed*'
         OR title GLOB '*: panel_errors*'));

DELETE FROM incidents
 WHERE key GLOB 'ssl:*' OR code GLOB 'ssl_*' OR code GLOB 'node_down*' OR code GLOB 'node_silent*' OR code GLOB 'node_usage_drop*'
    OR code GLOB 'inbound_without_group*' OR code GLOB 'reseller_quota*' OR code GLOB 'panel_version_changed*' OR code GLOB 'panel_errors*';

DELETE FROM issue_acks
 WHERE key GLOB 'ssl:*' OR key GLOB 'server:*:node_down*' OR key GLOB 'server:*:node_silent*' OR key GLOB 'server:*:node_usage_drop*'
    OR key GLOB 'server:*:inbound_without_group*' OR key GLOB 'server:*:reseller_quota*' OR key GLOB 'server:*:panel_version_changed*'
    OR key GLOB 'server:*:panel_errors*';

DELETE FROM flapping
 WHERE key GLOB 'ssl:*' OR key GLOB 'server:*:node_down*' OR key GLOB 'server:*:node_silent*' OR key GLOB 'server:*:node_usage_drop*'
    OR key GLOB 'server:*:inbound_without_group*' OR key GLOB 'server:*:reseller_quota*' OR key GLOB 'server:*:panel_version_changed*'
    OR key GLOB 'server:*:panel_errors*';

DELETE FROM alert_state
 WHERE key GLOB 'ssl:*' OR key GLOB 'server:*:node_down*' OR key GLOB 'server:*:node_silent*' OR key GLOB 'server:*:node_usage_drop*'
    OR key GLOB 'server:*:inbound_without_group*' OR key GLOB 'server:*:reseller_quota*' OR key GLOB 'server:*:panel_version_changed*'
    OR key GLOB 'server:*:panel_errors*';

DELETE FROM rule_routes
 WHERE rule IN ('ssl', 'node_down', 'node_silent', 'node_usage_drop', 'inbound_without_group', 'reseller_quota', 'panel_version_changed', 'panel_errors');

DELETE FROM settings
 WHERE key IN ('ssl_warn_days', 'ssl_crit_days', 'node_down_min', 'node_unavailable', 'node_drop_pct', 'node_others_pct',
               'reseller_warn', 'reseller_crit', 'reseller_hours',
               'on_ssl', 'on_node_down', 'on_node_silent', 'on_node_usage_drop', 'on_inbound_without_group', 'on_reseller_quota',
               'on_panel_version_changed', 'on_panel_errors');

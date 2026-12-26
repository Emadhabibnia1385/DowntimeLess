-- Per-address connection quality on servers that serve failover records from several IPs. A short capture of new TCP
-- connections on the server, counted per client network (/16), shows an operator that drops packets toward one address
-- while the server's other addresses stay clean. `ipcheck_on` picks the servers that run the capture; off by default.
ALTER TABLE servers ADD COLUMN ipcheck_on INTEGER NOT NULL DEFAULT 0;

CREATE TABLE ip_samples (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  server_id INTEGER NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  ts INTEGER NOT NULL,  -- one round: every row of a capture shares it
  ip TEXT NOT NULL,  -- the server's address the clients connected to
  prefix TEXT NOT NULL,  -- the clients' /16, e.g. 5.125
  conns INTEGER NOT NULL,
  retried INTEGER NOT NULL,  -- connections whose first SYN was sent again: the first one, or its answer, was lost
  clients INTEGER NOT NULL  -- distinct client addresses behind those connections
);
CREATE INDEX ip_samples_server ON ip_samples (server_id, ts);
CREATE INDEX ip_samples_ts ON ip_samples (ts);

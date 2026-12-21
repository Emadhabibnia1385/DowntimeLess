// the master refuses the same; a note is shown in Telegram channels
export const SECRET_NOTE =
	/(vless|vmess|trojan|ss|ssr|hy2|hysteria2?|tuic|wireguard|wg):\/\/|password|passwd|token|secret|key\s*=|sub\/|[A-Za-z0-9+/_=-]{32,}/i;

/** «19444, 19447» as numbers; null when a part is not a port or there are more than ten. */
export function parsePorts(value: string): number[] | null {
	const parts = value.split(/[\s,،]+/).filter(Boolean);
	const ports: number[] = [];
	for (const part of parts) {
		if (!/^\d{1,5}$/.test(part)) return null;
		const port = Number(part);
		if (port < 1 || port > 65535) return null;
		if (!ports.includes(port)) ports.push(port);
	}
	return ports.length > 10 ? null : ports;
}

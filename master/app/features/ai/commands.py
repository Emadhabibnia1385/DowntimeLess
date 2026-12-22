"""What a shell command is, before it goes to a server: plainly read-only, a change, a change a person must click on, or never."""
import re
import shlex
from typing import List

SECRET_PATH = re.compile(r"/etc/(g?shadow|sudoers)|\.ssh\b|id_(rsa|ed25519|ecdsa)|ssh_host_\w*key(?!\.pub)|privkey|\.key\b|\.pem\b|automation\.key|agent\.json|master\.env|/environ\b", re.I)
_QUIET = re.compile(r"\s*(2>&1|[12&]?>\s*/dev/null)")
_PLAIN = {"cat", "head", "tail", "grep", "egrep", "fgrep", "zcat", "zgrep", "uniq", "wc", "cut", "tr", "ls", "stat", "df", "du", "free",
          "uptime", "uname", "ps", "ss", "nproc", "lsblk", "lscpu", "vmstat", "mpstat", "iostat", "dig", "nslookup", "host", "getent", "id", "whoami",
          "echo", "true", "ping", "tracepath", "traceroute", "readlink", "realpath", "md5sum", "sha256sum", "which", "column", "jq",
          "lsof", "netstat", "tac", "nl", "comm", "diff", "basename", "dirname", "pgrep", "lsmod", "sleep"}
_VERBS = {
    "systemctl": {"status", "show", "is-active", "is-enabled", "is-failed", "list-units", "list-unit-files", "list-timers", "cat"},
    "docker": {"ps", "images", "logs", "stats", "top", "port", "version", "info"},
    "nft": {"list"}, "ipset": {"list"}, "wg": {"show"}, "apt-cache": {"policy", "show"}, "apt": {"list"}, "conntrack": {"-S", "-C"},
    "timedatectl": {"status", "show"}, "resolvectl": {"status", "query"},
}
_BAD_ARG = {
    "sort": r"-[a-zA-Z]*o|--output|--compress", "date": r"[^+-]|-[a-zA-Z]*[sf]|--(set|file)", "uniq": r"[^-]", "find": r"-exec|-ok|-delete|-fprint|-fls", "sysctl": r"-[a-zA-Z]*[wpfr]|--(system|load|write|pattern)|.*=",
    "journalctl": r"--vacuum|--rotate|--flush|--sync|--relinquish|--setup|--cursor-file|--smart|--update", "iptables": r"-[a-zA-Z]*[ADIRFXZNPE]|--(append|delete|insert|replace|flush|new|policy|zero|rename)",
    "dpkg": r"-(?![lLsS]\b)|--(?!list|status)",
    "ethtool": r"-(?![SikcagT]\b)|--", "hostname": r".*", "ss": r"-[a-zA-Z]*[KDF]|--(kill|diag|filter)",
    "tail": r"-f|-F|--follow|--retry", "docker": r"-f|--follow", "crontab": r"(?!-l\b)",
}
_BAD_ARG["ip6tables"] = _BAD_ARG["iptables"]
_CURL_FLAG = re.compile(r"-[sSfLIivk46]+|--(silent|show-error|fail|location|head|include|insecure|compressed|ipv4|ipv6|noproxy=\*)")
_CURL_VALUE = ("-m", "--max-time", "--connect-timeout", "--resolve")
_IP_SHOW = {"a", "addr", "address", "l", "link", "r", "route", "ru", "rule", "n", "neigh", "tunnel"}
_GLOB_OK = re.compile(r"\.(toml|conf|service|timer|log|nft|ya?ml|sh|list|rules)$|^/(proc|sys)/")
_WIDE = re.compile(r"^/((etc|root|home|proc|var|var/lib|opt)(/(ssh|ssl|letsencrypt|letsencrypt/\w+))?)?/?$")
_OPTIONAL = {"sort", "date", "find", "sysctl", "journalctl", "iptables", "ip6tables", "curl", "dpkg", "ethtool", "hostname", "ip", "crontab"}

NEVER = re.compile(
    r"\brm\s+(-\S+\s+)*(/|~|\$HOME)?(/?(etc|usr|var|root|home|boot|lib\w*|s?bin|opt|srv|dev|proc|sys)?/?\*?)(\s|;|$)|\bmkfs|\bwipefs|\bfdisk\b|\bparted\b|\bsgdisk\b|"
    r"\bdd\b[^\n]*\bof=/dev/|>\s*/dev/(sd|vd|nvme)|authorized_keys|\.ssh\b|downtimeless|\b(chpasswd|passwd|usermod|useradd|adduser|userdel|visudo)\b|"
    r"\b(virsh|virt-\w+|qm|pct|virtualizor)\b|\b(reboot|shutdown|poweroff|halt|kexec)\b|\b(init|telinit)\s+[06]\b|"
    r"\bsystemctl\s+(-\S+\s+)*(stop|disable|mask)\s+(\S+\s+)*sshd?\b|sysrq|:\(\)\s*\{|\bchattr\b|\bhistory\s+-c\b", re.I)
ASK = re.compile(
    r"\brm\s+(-\S*[rR]\S*|--recursive)|\bflush\s+ruleset|\bnft\s+(-\S+\s+)*(delete|flush)\s+table|\bip6?tables\s+(-t\s+\S+\s+)?-[FXP]\b|"
    r"\b(dist-upgrade|full-upgrade|autoremove|purge|do-release-upgrade)\b|\b(DROP\s+(TABLE|DATABASE|USER)|TRUNCATE|DELETE\s+FROM)\b|"
    r"\bdocker\s+(rm|rmi|kill|stop|system\s+prune|volume|network\s+rm)\b|\bcompose\b[^\n]*\bdown\b|\|\s*(sudo\s+)?(ba|z|da)?sh\b|<\(\s*(curl|wget)|"
    r"\bsystemctl\s+(-\S+\s+)*(stop|disable|mask)\b|\bcrontab\s+-r\b|\b(netplan|ifdown|ifup)\b|\bip\s+(addr|route|link)\s+(del|flush)|sshd_config|\bbase64\s+(-d|-D|--decode)|\beval\b", re.I)


def _segments(text: str) -> List[str]:
    """Split on ; | && || and newlines outside quotes; [] when the text uses anything a reader has no need for."""
    out, cur, quote, i = [], "", "", 0
    while i < len(text):
        ch = text[i]
        if quote:
            if ch == "`" or text[i:i + 2] == "$(":
                if quote == '"':
                    return []
            cur += ch
            if ch == quote:
                quote = ""
        elif ch in "'\"":
            quote, cur = ch, cur + ch
        elif ch == "\\":
            return []
        elif ch in "`<>(){}" or text[i:i + 2] == "$(":
            return []
        elif ch == "&" and text[i:i + 2] != "&&":
            return []
        elif ch in ";|\n&":
            out.append(cur)
            cur = ""
            if text[i:i + 2] in ("&&", "||"):
                i += 1
        else:
            cur += ch
        i += 1
    return [] if quote else [s.strip() for s in out + [cur] if s.strip()]


def _curl(args: List[str]) -> bool:
    """Only a plain GET whose answer goes to the output."""
    i = 0
    while i < len(args):
        if args[i] in _CURL_VALUE:
            i += 1
        elif args[i] in ("-o", "--output"):
            if args[i + 1:i + 2] != ["/dev/null"]:
                return False
            i += 1
        elif args[i] in ("-w", "--write-out"):
            if args[i + 1:i + 2] == [] or args[i + 1].startswith("@") or "output{" in args[i + 1]:
                return False
            i += 1
        elif args[i].startswith("-") and not _CURL_FLAG.fullmatch(args[i]):
            return False
        elif not args[i].startswith("-") and not re.match(r"https?://|[\w.-]+(:\d+)?(/|$)", args[i]):
            return False
        i += 1
    return True


def _reads(words: List[str]) -> bool:
    if words and words[0] == "sudo":
        words = words[1:]
    if len(words) > 2 and words[0] == "timeout" and re.fullmatch(r"\d{1,3}s?", words[1]):
        words = words[2:]
    if not words:
        return False
    cmd, args = words[0], words[1:]
    if any(re.search(r"[*?\[]", a) and "/" in a and not _GLOB_OK.search(a) for a in args) and cmd not in ("awk", "grep", "egrep", "sed", "jq"):
        return False
    if cmd in ("grep", "egrep", "fgrep", "zgrep"):
        wide = any(re.match(r"-[a-zA-Z]*[rR]|--(dereference-)?recursive|--directories", a) for a in args)
        return not any((wide and _WIDE.match(a)) or (a.startswith("/") and re.search(r"[*?\[]", a) and not _GLOB_OK.search(a)) for a in args)
    if cmd == "curl":
        return _curl(args)
    if cmd == "ip":
        rest = [a for i, a in enumerate(args) if a not in ("-br", "-brief", "-4", "-6", "-s", "-d", "-o", "-c", "-j")]
        return bool(rest) and rest[0] in _IP_SHOW and (len(rest) == 1 or rest[1] in ("show", "list", "ls", "get"))
    if cmd in _BAD_ARG and any(re.match(_BAD_ARG[cmd], a) for a in args):
        return False
    if cmd == "sed":
        return len(args) >= 2 and args[0] == "-n" and re.fullmatch(r"\d+(,\d+)?p", args[1]) is not None
    if cmd == "awk":
        return not any(re.search(r"system|getline|[|>@]|^--|\bprintf?\b[^}]*>|^-[fiEl]", a) for a in args)
    if cmd in _VERBS:
        if cmd == "nft":
            args = [a for a in args if not re.fullmatch(r"-[ajnst]+", a)]
        if cmd == "systemctl":
            args = [a for a in args if a not in ("--no-pager", "-q", "-a", "--all")] or ["list-units"]
            if args[0] == "--failed":
                return len(args) == 1
        if cmd == "docker" and args[:1] == ["stats"] and "--no-stream" not in args or cmd == "ipset" and any(a.startswith("-f") for a in args):
            return False
        return args[:1] != [] and args[0] in _VERBS[cmd]
    if cmd == "crontab":
        return args == ["-l"]
    if cmd == "ping":
        return "-c" in args or any(a.startswith("-c") for a in args)
    return cmd in _PLAIN or cmd in _OPTIONAL


def reads_only(command: str) -> bool:
    """True only when every part is a known reader. Anything unknown counts as a change."""
    parts = _segments(_QUIET.sub(" ", command))
    if not parts:
        return False
    for part in parts:
        try:
            if not _reads(shlex.split(part)):
                return False
        except ValueError:
            return False
    return True


def touches_secrets(command: str) -> bool:
    return SECRET_PATH.search(command) is not None


_REDACT = [
    (re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----.*?(-----END [A-Z ]*PRIVATE KEY-----|\Z)", re.S), "[private key hidden]"),
    (re.compile(r"\b(vless|vmess|trojan|ssr?|hy2|hysteria2?|tuic|wireguard|anytls)://\S+", re.I), r"\1://[hidden]"),
    (re.compile(r"(https?://[^\s\"']*/sub/)[^\s\"']+", re.I), r"\1[hidden]"),
    (re.compile(r"\b\d{8,12}:[A-Za-z0-9_-]{30,}"), "[hidden]"),
    (re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_.-]+"), "[hidden]"),
    (re.compile(r"((?:[\w.-]*(?:token|passw(?:or)?d|secret|api[_-]?key|private[_-]?key|psk|preshared[_-]?key|credential)[\w.-]*|\bkey|\bauth)[\"']?\s*(?:[:=]|\s)\s*[\"']?)"
                r"(?!\[hidden)([^\s\"',;}]{6,})", re.I), r"\1[hidden]"),
    (re.compile(r"\$(?:1|2[aby]?|5|6|y|argon2\w*)\$[^\s:]{8,}"), "[hash hidden]"),
    (re.compile(r"(?<![A-Za-z0-9+/])(?![0-9a-f]{60,}\b)[A-Za-z0-9+/]{60,}={0,2}"), "[hidden]"),
    (re.compile(r"\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b", re.I), "[uuid hidden]"),
    (re.compile(r"(?<![A-Za-z0-9+/_-])[A-Za-z0-9+/]{43}=(?![A-Za-z0-9+/=])"), "[hidden]"),
]


def redact(text: str) -> str:
    """Takes credentials out of a server's output before it is stored or shown to the model. Best effort, on top of SECRET_PATH."""
    for pattern, put in _REDACT:
        text = pattern.sub(put, text)
    return text

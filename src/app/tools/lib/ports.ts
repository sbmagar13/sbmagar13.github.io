// Well known and registered ports, with search by number or name. The
// assignments follow the IANA Service Name and Transport Protocol Port
// Number Registry (RFC 6335); the notes are folklore, and say so.

export type Transport = 'tcp' | 'udp' | 'tcp and udp';

export interface Port {
  port: number;
  // inclusive end for a range entry
  end?: number;
  name: string;
  transport: Transport;
  // extra words a visitor might search for
  also?: string[];
  // one dry line, where one fits
  note?: string;
}

export const PORTS: Port[] = [
  { port: 7, name: 'Echo', transport: 'tcp and udp', note: 'Sends back whatever you send. A diagnostic in 1983, an amplifier ever since.' },
  { port: 20, name: 'FTP data', transport: 'tcp', also: ['file transfer'] },
  { port: 21, name: 'FTP control', transport: 'tcp', also: ['file transfer'], note: 'Two ports, because 1971 wanted it that way. Active mode and firewalls have hated each other since.' },
  { port: 22, name: 'SSH', transport: 'tcp', also: ['secure shell', 'sftp', 'scp'], note: 'Picked by Tatu Ylonen in 1995 because 21 and 23 were taken by FTP and Telnet.' },
  { port: 23, name: 'Telnet', transport: 'tcp', note: 'Passwords in plain text. Kept alive by switches nobody will admit to owning.' },
  { port: 25, name: 'SMTP', transport: 'tcp', also: ['mail', 'email'], note: 'Server to server mail. Most clouds block it outbound, for reasons spam explains.' },
  { port: 43, name: 'WHOIS', transport: 'tcp', note: 'Who owns this domain. Since 2018 the answer is mostly "redacted for privacy".' },
  { port: 53, name: 'DNS', transport: 'tcp and udp', also: ['domain name system', 'bind', 'coredns'], note: 'It is always DNS. When it is not DNS, check DNS anyway.' },
  { port: 67, name: 'DHCP server', transport: 'udp', also: ['bootp'] },
  { port: 68, name: 'DHCP client', transport: 'udp', also: ['bootp'], note: 'Two ports because the client has no address yet, so the server cannot simply reply to it.' },
  { port: 69, name: 'TFTP', transport: 'udp', also: ['pxe', 'trivial file transfer'], note: 'Trivial, as in no authentication. Still boots your PXE servers.' },
  { port: 79, name: 'Finger', transport: 'tcp', note: 'Who is logged in and what their .plan says. The Morris worm came in this way in 1988.' },
  { port: 80, name: 'HTTP', transport: 'tcp', also: ['web', 'nginx', 'apache'], note: 'The web, before the padlock.' },
  { port: 88, name: 'Kerberos', transport: 'tcp and udp', also: ['active directory', 'kdc'], note: 'Three headed dog. Allows five minutes of clock skew, and not a second more.' },
  { port: 110, name: 'POP3', transport: 'tcp', also: ['mail', 'email'], note: 'Download and delete. The protocol that made people back up their mail by accident.' },
  { port: 111, name: 'rpcbind (portmapper)', transport: 'tcp and udp', also: ['sunrpc', 'nfs'], note: 'Tells NFS clients which port to use. The indirection firewall admins like least.' },
  { port: 119, name: 'NNTP', transport: 'tcp', also: ['usenet', 'news'], note: 'Usenet. Yes, it still runs.' },
  { port: 123, name: 'NTP', transport: 'udp', also: ['time', 'chrony'], note: 'Time. Block this and everything downstream is slightly wrong, including your TLS.' },
  { port: 135, name: 'Microsoft RPC endpoint mapper', transport: 'tcp and udp', also: ['msrpc', 'dcom', 'windows'] },
  { port: 137, name: 'NetBIOS name service', transport: 'udp', also: ['windows', 'samba'] },
  { port: 138, name: 'NetBIOS datagram', transport: 'udp', also: ['windows', 'samba'] },
  { port: 139, name: 'NetBIOS session (SMB over NetBIOS)', transport: 'tcp', also: ['windows', 'samba'], note: 'The pre 445 way to share Windows files. Still chattering on every office LAN.' },
  { port: 143, name: 'IMAP', transport: 'tcp', also: ['mail', 'email'] },
  { port: 161, name: 'SNMP', transport: 'udp', also: ['monitoring'], note: 'Community string "public", read only, since forever.' },
  { port: 162, name: 'SNMP trap', transport: 'udp', also: ['monitoring'] },
  { port: 179, name: 'BGP', transport: 'tcp', also: ['routing', 'border gateway'], note: 'The protocol holding the internet together, by trust and a handshake.' },
  { port: 194, name: 'IRC', transport: 'tcp', also: ['chat'], note: 'The IANA port. Actual IRC lives on 6667, because of course it does.' },
  { port: 389, name: 'LDAP', transport: 'tcp and udp', also: ['directory', 'active directory'] },
  { port: 443, name: 'HTTPS', transport: 'tcp', also: ['web', 'tls', 'ssl', 'http/3', 'quic'], note: 'The one port every firewall allows, which is why everything now runs over it. HTTP/3 uses it over UDP too.' },
  { port: 445, name: 'SMB', transport: 'tcp', also: ['cifs', 'windows', 'samba', 'file sharing'], note: "SMB straight over TCP. WannaCry's front door in 2017. Not on the internet, ever." },
  { port: 465, name: 'SMTPS (submission over TLS)', transport: 'tcp', also: ['mail', 'email'], note: 'Deprecated in 1998, revived by RFC 8314 in 2018. Email is like that.' },
  { port: 500, name: 'IKE (IPsec)', transport: 'udp', also: ['vpn', 'isakmp'], note: 'IPsec key exchange. Pair it with 4500 for NAT traversal.' },
  { port: 514, name: 'syslog', transport: 'udp', also: ['logging', 'rsyslog'], note: 'UDP, fire and forget. Your logs may arrive. They may not. (TCP 514 is rsh, which you should not be running.)' },
  { port: 515, name: 'LPD', transport: 'tcp', also: ['printer', 'printing'], note: 'Line printer daemon. Printers were the original Internet of Things.' },
  { port: 520, name: 'RIP', transport: 'udp', also: ['routing'], note: 'Routing by rumour. Fifteen hops is the limit, sixteen is infinity.' },
  { port: 546, name: 'DHCPv6 client', transport: 'udp', also: ['ipv6'] },
  { port: 547, name: 'DHCPv6 server', transport: 'udp', also: ['ipv6'] },
  { port: 548, name: 'AFP', transport: 'tcp', also: ['apple filing', 'mac', 'time machine'], note: 'Apple Filing Protocol. macOS speaks SMB now, but Time Machine remembers.' },
  { port: 554, name: 'RTSP', transport: 'tcp and udp', also: ['streaming', 'camera', 'cctv'], note: 'Streaming control. Every IP camera, and the reason they end up on Shodan.' },
  { port: 587, name: 'SMTP submission', transport: 'tcp', also: ['mail', 'email'], note: 'Where your mail client should be sending. With authentication, please.' },
  { port: 631, name: 'IPP (CUPS)', transport: 'tcp and udp', also: ['printer', 'printing'], note: 'CUPS. The reason your laptop has a web server on it.' },
  { port: 636, name: 'LDAPS', transport: 'tcp', also: ['directory', 'active directory', 'tls'] },
  { port: 853, name: 'DNS over TLS', transport: 'tcp', also: ['dot', 'privacy'] },
  { port: 873, name: 'rsync', transport: 'tcp', also: ['backup', 'sync'] },
  { port: 989, name: 'FTPS data', transport: 'tcp', also: ['file transfer', 'tls'] },
  { port: 990, name: 'FTPS control', transport: 'tcp', also: ['file transfer', 'tls'], note: 'FTP with TLS bolted on. The firewall still cannot see the data port, and now neither can you.' },
  { port: 993, name: 'IMAPS', transport: 'tcp', also: ['mail', 'email', 'tls'] },
  { port: 995, name: 'POP3S', transport: 'tcp', also: ['mail', 'email', 'tls'] },
  { port: 1080, name: 'SOCKS proxy', transport: 'tcp', also: ['proxy', 'ssh -D'] },
  { port: 1194, name: 'OpenVPN', transport: 'tcp and udp', also: ['vpn'] },
  { port: 1433, name: 'Microsoft SQL Server', transport: 'tcp', also: ['mssql', 'database'], note: '1434 UDP is the browser service. Both were Slammer\'s way in, 2003, 376 bytes.' },
  { port: 1434, name: 'Microsoft SQL Server browser', transport: 'udp', also: ['mssql', 'database'] },
  { port: 1521, name: 'Oracle database listener', transport: 'tcp', also: ['database', 'tns'] },
  { port: 1701, name: 'L2TP', transport: 'udp', also: ['vpn'] },
  { port: 1723, name: 'PPTP', transport: 'tcp', also: ['vpn'], note: 'Broken since 2012. Still in the menu.' },
  { port: 1812, name: 'RADIUS authentication', transport: 'udp', also: ['aaa', 'wifi', '802.1x'], note: '1645 if your gear predates RFC 2865. Some of it does.' },
  { port: 1813, name: 'RADIUS accounting', transport: 'udp', also: ['aaa'] },
  { port: 1883, name: 'MQTT', transport: 'tcp', also: ['iot', 'mosquitto', 'pubsub'], note: '8883 with TLS. Every smart bulb you own is talking on one of them.' },
  { port: 1900, name: 'SSDP (UPnP discovery)', transport: 'udp', also: ['upnp', 'dlna'], note: 'UPnP. Your router opening ports on request, from anyone on the LAN.' },
  { port: 2049, name: 'NFS', transport: 'tcp and udp', also: ['network file system', 'storage'] },
  { port: 2181, name: 'ZooKeeper client', transport: 'tcp', also: ['kafka', 'coordination'], note: 'The thing Kafka is finally learning to live without.' },
  { port: 2222, name: 'Alternative SSH', transport: 'tcp', also: ['secure shell'], note: 'SSH for people who think the bots cannot count to 2222. They can.' },
  { port: 2375, name: 'Docker daemon, plain', transport: 'tcp', also: ['container', 'dockerd'], note: 'Unencrypted root on the host. If this is open to the internet, so is everything else.' },
  { port: 2376, name: 'Docker daemon, TLS', transport: 'tcp', also: ['container', 'dockerd'] },
  { port: 2379, name: 'etcd client', transport: 'tcp', also: ['kubernetes', 'k8s', 'key value'], note: "The Kubernetes cluster's memory. Back it up before you need to." },
  { port: 2380, name: 'etcd peer', transport: 'tcp', also: ['kubernetes', 'k8s'] },
  { port: 3000, name: 'Grafana, and dev servers', transport: 'tcp', also: ['rails', 'express', 'node', 'react', 'gitea'], note: 'Grafana, Rails, Express, Gitea, create-react-app. Something is already using it.' },
  { port: 3128, name: 'Squid proxy', transport: 'tcp', also: ['proxy', 'cache'] },
  { port: 3260, name: 'iSCSI', transport: 'tcp', also: ['storage', 'san'] },
  { port: 3306, name: 'MySQL and MariaDB', transport: 'tcp', also: ['database', 'mariadb'] },
  { port: 3389, name: 'RDP', transport: 'tcp and udp', also: ['remote desktop', 'windows'], note: 'Never on the internet. Never.' },
  { port: 3478, name: 'STUN and TURN', transport: 'tcp and udp', also: ['webrtc', 'nat'], note: 'How WebRTC finds out what your address looks like from outside.' },
  { port: 3690, name: 'Subversion (svnserve)', transport: 'tcp', also: ['svn', 'version control'] },
  { port: 4369, name: 'Erlang port mapper (epmd)', transport: 'tcp', also: ['rabbitmq', 'couchdb', 'elixir'], note: 'RabbitMQ and CouchDB nodes find each other here.' },
  { port: 4443, name: 'Alternative HTTPS', transport: 'tcp', also: ['web', 'tls'], note: 'Often a second HTTPS, or a websocket, or whatever the previous team needed.' },
  { port: 4500, name: 'IPsec NAT traversal', transport: 'udp', also: ['vpn', 'ike'] },
  { port: 4789, name: 'VXLAN', transport: 'udp', also: ['overlay', 'kubernetes', 'calico', 'cilium'], note: 'The IANA port for VXLAN. Flannel uses 8472 instead, to keep you on your toes.' },
  { port: 5000, name: 'Dev servers, Docker registry', transport: 'tcp', also: ['flask', 'airplay', 'registry'], note: 'Flask, the Docker registry, and since macOS Monterey, AirPlay. Guess who wins.' },
  { port: 5044, name: 'Logstash Beats input', transport: 'tcp', also: ['filebeat', 'elastic', 'logging'] },
  { port: 5060, name: 'SIP', transport: 'tcp and udp', also: ['voip', 'phone'], note: 'Phones. 5061 is the TLS version, which your PBX vendor will charge extra for.' },
  { port: 5061, name: 'SIP over TLS', transport: 'tcp', also: ['voip', 'phone'] },
  { port: 5353, name: 'mDNS', transport: 'udp', also: ['bonjour', 'avahi', 'zeroconf'], note: 'Bonjour, Avahi. Your printer announcing itself to the whole floor.' },
  { port: 5432, name: 'PostgreSQL', transport: 'tcp', also: ['postgres', 'database'] },
  { port: 5601, name: 'Kibana', transport: 'tcp', also: ['elastic', 'logging', 'dashboards'] },
  { port: 5671, name: 'AMQP over TLS', transport: 'tcp', also: ['rabbitmq', 'queue'] },
  { port: 5672, name: 'AMQP', transport: 'tcp', also: ['rabbitmq', 'queue', 'message broker'], note: 'RabbitMQ. The management UI is on 15672, where you go to look at the queue nobody is consuming.' },
  { port: 5900, name: 'VNC', transport: 'tcp', also: ['remote desktop', 'screen sharing'], note: 'Display :0. Display :1 is 5901, and so on up.' },
  { port: 5984, name: 'CouchDB', transport: 'tcp', also: ['database'] },
  { port: 5985, name: 'WinRM (HTTP)', transport: 'tcp', also: ['powershell', 'windows', 'ansible'], note: 'PowerShell remoting. 5986 is the HTTPS version Ansible wishes you used.' },
  { port: 5986, name: 'WinRM (HTTPS)', transport: 'tcp', also: ['powershell', 'windows', 'ansible'] },
  { port: 6000, name: 'X11', transport: 'tcp', also: ['x window', 'display'], note: 'Display :0; 6001 is :1. Forward it over SSH, never expose it.' },
  { port: 6379, name: 'Redis', transport: 'tcp', also: ['cache', 'key value', 'valkey'], note: 'The digits spell MERZ on a phone keypad, after an Italian showgirl, really.' },
  { port: 6443, name: 'Kubernetes API server', transport: 'tcp', also: ['k8s', 'kube-apiserver', 'kubectl'], note: 'kubectl talks here. So does everything else in the cluster.' },
  { port: 6514, name: 'syslog over TLS', transport: 'tcp', also: ['logging'] },
  { port: 6667, name: 'IRC (in practice)', transport: 'tcp', also: ['chat'], note: 'Where IRC actually lives, 194 notwithstanding. Open source was built here, before Slack ate the logs.' },
  { port: 7000, name: 'Cassandra inter node', transport: 'tcp', also: ['database', 'gossip'] },
  { port: 7001, name: 'Cassandra inter node, TLS', transport: 'tcp', also: ['database'] },
  { port: 8000, name: 'Alternative HTTP, dev servers', transport: 'tcp', also: ['django', 'python', 'web'], note: 'python -m http.server, Django, and a thousand tutorials.' },
  { port: 8080, name: 'Alternative HTTP', transport: 'tcp', also: ['web', 'tomcat', 'jenkins', 'proxy'], note: 'HTTP for people who cannot bind to 80. Tomcat, Jenkins, every proxy ever written.' },
  { port: 8081, name: 'Alternative HTTP', transport: 'tcp', also: ['web', 'nexus'], note: 'Whatever 8080 was taken by, this is the other one.' },
  { port: 8086, name: 'InfluxDB', transport: 'tcp', also: ['time series', 'database', 'metrics'] },
  { port: 8125, name: 'StatsD', transport: 'udp', also: ['metrics', 'datadog'] },
  { port: 8200, name: 'Vault', transport: 'tcp', also: ['hashicorp', 'secrets'], note: 'Sealed until someone types in three of the five keys.' },
  { port: 8333, name: 'Bitcoin', transport: 'tcp', also: ['crypto', 'p2p'] },
  { port: 8443, name: 'Alternative HTTPS', transport: 'tcp', also: ['web', 'tls', 'tomcat'] },
  { port: 8472, name: 'VXLAN (Flannel)', transport: 'udp', also: ['overlay', 'kubernetes', 'flannel'] },
  { port: 8500, name: 'Consul HTTP API', transport: 'tcp', also: ['hashicorp', 'service discovery'] },
  { port: 8883, name: 'MQTT over TLS', transport: 'tcp', also: ['iot', 'mosquitto'] },
  { port: 9000, name: 'MinIO, SonarQube, PHP-FPM, Portainer', transport: 'tcp', also: ['s3', 'php', 'clickhouse'], note: 'Everyone picked 9000. Start a project and you will too.' },
  { port: 9042, name: 'Cassandra CQL', transport: 'tcp', also: ['database'] },
  { port: 9050, name: 'Tor SOCKS proxy', transport: 'tcp', also: ['proxy', 'onion'] },
  { port: 9090, name: 'Prometheus', transport: 'tcp', also: ['metrics', 'monitoring', 'cockpit'], note: 'Also Cockpit, also Openfire. Prometheus won the mindshare.' },
  { port: 9092, name: 'Kafka', transport: 'tcp', also: ['streaming', 'message broker', 'broker'] },
  { port: 9093, name: 'Alertmanager', transport: 'tcp', also: ['prometheus', 'alerts', 'monitoring'] },
  { port: 9100, name: 'Prometheus node exporter', transport: 'tcp', also: ['metrics', 'monitoring', 'jetdirect'], note: 'Also the JetDirect printer port. Prometheus occasionally scrapes a printer by accident.' },
  { port: 9200, name: 'Elasticsearch HTTP', transport: 'tcp', also: ['elastic', 'opensearch', 'search'], note: 'Bound to everything with no auth for years. A database, briefly, for many people who did not want one.' },
  { port: 9300, name: 'Elasticsearch transport', transport: 'tcp', also: ['elastic', 'opensearch'] },
  { port: 9418, name: 'git protocol', transport: 'tcp', also: ['version control'], note: 'git://, unauthenticated and unencrypted. GitHub turned it off in 2022.' },
  { port: 10000, name: 'Webmin, NDMP', transport: 'tcp', also: ['backup', 'admin'] },
  { port: 10250, name: 'kubelet API', transport: 'tcp', also: ['kubernetes', 'k8s'], note: 'The kubelet. kubectl logs and exec go through here. Authenticated; authorisation is your problem.' },
  { port: 10255, name: 'kubelet read only API (disabled)', transport: 'tcp', also: ['kubernetes', 'k8s'], note: 'Read only and unauthenticated. Off by default in kubeadm clusters for years, still turning up in audits of old ones.' },
  { port: 11211, name: 'Memcached', transport: 'tcp and udp', also: ['cache'], note: 'The UDP side powered the 1.35 Tbit/s amplification attack on GitHub in 2018. Bind it to localhost.' },
  { port: 15672, name: 'RabbitMQ management', transport: 'tcp', also: ['queue', 'amqp'] },
  { port: 25565, name: 'Minecraft', transport: 'tcp', also: ['game'], note: 'The reason a generation learned what port forwarding is.' },
  { port: 25672, name: 'RabbitMQ inter node', transport: 'tcp', also: ['erlang', 'cluster'] },
  { port: 27015, name: 'Source engine (Steam) game server', transport: 'tcp and udp', also: ['game', 'counter-strike', 'valve'] },
  { port: 27017, name: 'MongoDB', transport: 'tcp', also: ['database', 'mongo'], note: 'Listened on every interface with no auth by default until 2017. Several ransom notes later, it does not.' },
  { port: 30000, end: 32767, name: 'Kubernetes NodePort range', transport: 'tcp and udp', also: ['k8s', 'service'], note: 'The default range a NodePort service is given. Memorable to nobody, which is why there is a tool.' },
  { port: 33434, name: 'traceroute probes', transport: 'udp', also: ['network'], note: 'Where Unix traceroute starts its probes, one port higher per hop. 33434 is 32768 + 666, which the author found funny.' },
  { port: 50070, name: 'Hadoop NameNode web UI (Hadoop 2)', transport: 'tcp', also: ['hdfs', 'big data'], note: 'Hadoop 3 moved it to 9870, which nobody memorised either.' },
  { port: 51820, name: 'WireGuard', transport: 'udp', also: ['vpn'], note: 'One UDP port and about four thousand lines of code. The VPN people stopped complaining about.' },
  { port: 61616, name: 'ActiveMQ OpenWire', transport: 'tcp', also: ['queue', 'message broker', 'jms'] },
];

export interface Range {
  name: string;
  from: number;
  to: number;
  description: string;
}

export const RANGES: Range[] = [
  {
    name: 'Well known',
    from: 0,
    to: 1023,
    description:
      'Also called system ports. On Unix only root, or a process with CAP_NET_BIND_SERVICE, can bind here, which is why web servers start as root and drop privileges, and why Docker containers can bind 80 (they are given the capability).',
  },
  {
    name: 'Registered',
    from: 1024,
    to: 49151,
    description:
      'Also called user ports. Anyone can bind them. IANA records an assignment on request, which is a registry, not a reservation: nothing stops two products from choosing the same number, and on 9000 several did.',
  },
  {
    name: 'Dynamic',
    from: 49152,
    to: 65535,
    description:
      'Also called private or ephemeral ports: the client end of a connection, handed out by the kernel. Linux actually uses 32768 to 60999 by default (net.ipv4.ip_local_port_range), so registered numbers turn up as source ports all the time.',
  },
];

export function rangeOf(port: number): Range {
  return RANGES.find((r) => port >= r.from && port <= r.to) ?? RANGES[RANGES.length - 1];
}

export const MAX_PORT = 65535;

export type Query = { kind: 'empty' } | { kind: 'number'; port: number } | { kind: 'text'; text: string } | { kind: 'error'; error: string };

export function parseQuery(text: string): Query {
  const t = text.trim();
  if (!t) return { kind: 'empty' };
  if (/^\d+$/.test(t)) {
    const n = Number(t);
    if (n > MAX_PORT) return { kind: 'error', error: `Ports are 16 bits, so they stop at ${MAX_PORT}. ${t} is past the end.` };
    return { kind: 'number', port: n };
  }
  if (/^\d+$/.test(t.replace(/^[-+]/, '')) || /^\d/.test(t)) {
    return { kind: 'error', error: `"${t}" is not a port number or a service name. Try 22, or ssh.` };
  }
  return { kind: 'text', text: t.toLowerCase() };
}

function matchesText(p: Port, q: string): boolean {
  if (p.name.toLowerCase().includes(q)) return true;
  if (p.also?.some((a) => a.includes(q))) return true;
  return false;
}

// Number: entries whose port (or range) contains it. Text: a case
// insensitive substring match on the name and the extra keywords; name
// matches first, then by port number.
export function searchPorts(query: Query): Port[] {
  if (query.kind === 'number') {
    return PORTS.filter((p) => p.port === query.port || (p.end !== undefined && query.port >= p.port && query.port <= p.end));
  }
  if (query.kind === 'text') {
    const q = query.text;
    const hits = PORTS.filter((p) => matchesText(p, q));
    return hits.sort((a, b) => {
      const an = a.name.toLowerCase().includes(q) ? 0 : 1;
      const bn = b.name.toLowerCase().includes(q) ? 0 : 1;
      return an - bn || a.port - b.port;
    });
  }
  return [];
}

// One dry line about the query, when there is something to say.
export function remark(query: Query, hits: Port[]): string | null {
  if (query.kind === 'number') {
    const n = query.port;
    if (n === 0) return 'Port 0. Asking the kernel to pick one for you: legal in bind(), never seen on the wire.';
    if (n === MAX_PORT) return 'The last port. There is nothing after it, like the end of a very long corridor.';
    if (hits.length === 0) {
      if (n >= 49152) return 'An ephemeral port. Whatever is on it was handed out by the kernel and will be gone by the time you look.';
      if (n >= 32768) return 'Nothing well known here, and on Linux this is inside the default ephemeral range, so it was probably the client end of something.';
      if (n < 1024) return 'Not in this table. Below 1024, so whatever bound it had root, or was handed the capability.';
      return 'Not in this table. Try ss -ltnp or lsof -i :' + n + ' on the host; it knows.';
    }
    return null;
  }
  if (query.kind === 'text' && hits.length === 0) {
    return 'Nothing here matches. Try the protocol (ssh, dns, amqp) or the product (redis, kafka, vault).';
  }
  return null;
}

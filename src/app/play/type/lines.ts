// The text of the typing test: real one liners and the kind of sentence a
// runbook should have had. Every line is under 70 characters and sticks to
// characters a phone keyboard reaches without a fight (no backticks, no
// tabs, no braces). Each line carries one sentence on what it does and why
// you would run it in an incident; that sentence is shown once the line is
// typed, so the test teaches as it goes.

export interface Line {
  text: string;
  // One accurate sentence: what the command does, and why now.
  does: string;
  // Where it belongs: the tool for a command, the theme for a sentence.
  tags: string[];
}

export const SHELL: Line[] = [
  // kubectl
  {
    text: 'kubectl rollout undo deployment/api -n prod',
    does: 'Reverts the deployment to its previous revision, the quickest way back when the deploy is the cause.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl rollout status deployment/api -n prod',
    does: 'Waits for the rollout to finish and says whether it did, so you know when the change has landed.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl rollout history deployment/api -n prod',
    does: 'Lists the deployment revisions, so you know which one you are about to go back to.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl rollout restart deployment/api -n prod',
    does: 'Replaces every pod in the deployment one rolling step at a time, the polite version of off and on again.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl get pods -n prod -o wide | grep -v Running',
    does: 'Lists the pods that are not Running, with the node each one is on.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl logs -f deploy/api -n prod --tail=200',
    does: 'Follows the log of one pod behind the deployment, starting with its last 200 lines.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl logs api-7d9f -n prod --previous',
    does: 'Prints the log of the container before it last restarted, which is where a crash loop left its last words.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl describe pod api-7d9f -n prod | tail -n 30',
    does: 'Prints the pod in detail and ends with its events, which name the reason it will not start.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl get events -n prod --sort-by=.lastTimestamp',
    does: 'Lists the events in the namespace oldest first, so the latest failure is at the bottom.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl top nodes --sort-by=memory',
    does: 'Shows CPU and memory use per node from the metrics server, sorted by memory.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl top pods -n prod --sort-by=cpu',
    does: 'Shows CPU and memory use per pod from the metrics server, sorted by CPU.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl cordon node-7',
    does: 'Marks the node unschedulable, so nothing new lands on it while you look.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl drain node-7 --ignore-daemonsets --delete-emptydir-data',
    does: 'Evicts the pods from the node so it can be rebooted or replaced, daemonsets excepted.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl uncordon node-7',
    does: 'Lets the node take new pods again once it is well.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl scale deploy/api -n prod --replicas=6',
    does: 'Sets the replica count by hand, faster than waiting for an autoscaler to agree with you.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl exec -it api-7d9f -n prod -- sh',
    does: 'Opens a shell inside the running container, to see what it sees.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl get hpa -n prod',
    does: 'Shows each autoscaler with its current and target metric and its replica range.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl get nodes -o wide',
    does: 'Lists the nodes with their status, version and addresses, the first look at a sick cluster.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl delete pod api-7d9f -n prod',
    does: 'Removes one pod and lets the deployment replace it, a reboot for a single replica.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl get cm app-config -n prod -o yaml',
    does: 'Prints the ConfigMap as YAML, to check the config the pods actually received.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl get endpoints api -n prod',
    does: 'Lists the pod addresses behind the service; an empty list means the selector matches nothing.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl port-forward svc/api 8080:80 -n prod',
    does: 'Forwards a local port to the service, to test it without going through the ingress.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl auth can-i delete pods -n prod',
    does: 'Asks whether your identity may do that, before you find out the hard way.',
    tags: ['kubectl'],
  },
  {
    text: 'kubectl get pdb -n prod',
    does: 'Lists the pod disruption budgets, which are what makes a drain hang.',
    tags: ['kubectl'],
  },

  // helm
  {
    text: 'helm rollback api 42 -n prod',
    does: 'Rolls the release back to revision 42, re-applying the manifests from that revision.',
    tags: ['helm'],
  },
  {
    text: 'helm history api -n prod',
    does: 'Lists the revisions of the release with status and chart version, so you can pick one to go back to.',
    tags: ['helm'],
  },
  {
    text: 'helm list -n prod',
    does: 'Lists the releases in the namespace with their revision, status and chart.',
    tags: ['helm'],
  },
  {
    text: 'helm get values api -n prod',
    does: 'Prints the values the release was installed with, which is where the wrong setting usually lives.',
    tags: ['helm'],
  },
  {
    text: 'helm status api -n prod',
    does: 'Shows the status of the release, when it was last deployed, and its notes.',
    tags: ['helm'],
  },
  {
    text: 'helm upgrade --install api ./chart -n prod -f prod.yaml',
    does: 'Installs or upgrades the release from the chart with that values file, in one step that is safe to repeat.',
    tags: ['helm'],
  },

  // terraform
  {
    text: 'terraform plan -out=tfplan',
    does: 'Writes the planned changes to a file, so apply does exactly what you reviewed and nothing else.',
    tags: ['terraform'],
  },
  {
    text: 'terraform apply tfplan',
    does: 'Applies the saved plan without asking again, since what it will do was already reviewed.',
    tags: ['terraform'],
  },
  {
    text: 'terraform state list | grep aws_db_instance',
    does: 'Lists the resources in state and keeps the RDS instances.',
    tags: ['terraform'],
  },
  {
    text: 'terraform state show aws_db_instance.main',
    does: 'Prints the attributes of one resource as recorded in state.',
    tags: ['terraform'],
  },
  {
    text: 'terraform plan -refresh-only',
    does: 'Shows how the real infrastructure has drifted from state, without proposing to change it.',
    tags: ['terraform'],
  },
  {
    text: 'terraform force-unlock 3f2a-91cd',
    does: 'Releases a stuck state lock by its id, once you are sure no other run is still going.',
    tags: ['terraform'],
  },
  {
    text: 'terraform apply -replace=aws_instance.web',
    does: 'Destroys and recreates that one resource, for when a reboot is not enough.',
    tags: ['terraform'],
  },
  {
    text: 'terraform output -raw db_endpoint',
    does: 'Prints one output value without quotes, ready for a script or a paste.',
    tags: ['terraform'],
  },
  {
    text: 'terraform validate',
    does: 'Checks the configuration for syntax and internal consistency without calling any provider.',
    tags: ['terraform'],
  },
  {
    text: 'terraform plan -target=module.dns',
    does: 'Plans only the resources in that module, a narrow plan for a narrow fix and a habit to drop afterwards.',
    tags: ['terraform'],
  },

  // aws cli
  {
    text: 'aws sts get-caller-identity',
    does: 'Prints the account and identity the CLI is acting as, the first check when a call is denied.',
    tags: ['aws'],
  },
  {
    text: 'aws ecs update-service --service api --force-new-deployment',
    does: 'Starts a new deployment of the service with the same task definition, replacing every task.',
    tags: ['aws'],
  },
  {
    text: 'aws ecs describe-services --cluster prod --services api',
    does: 'Shows the desired and running counts of the service, its deployments and its recent events.',
    tags: ['aws'],
  },
  {
    text: 'aws rds reboot-db-instance --db-instance-identifier prod-writer',
    does: 'Reboots the database instance; with --force-failover it switches to the standby instead.',
    tags: ['aws'],
  },
  {
    text: 'aws rds describe-db-instances --db-instance-identifier prod-writer',
    does: 'Prints the status, class, storage and endpoint of the instance.',
    tags: ['aws'],
  },
  {
    text: 'aws s3 ls s3://backups/prod/ --recursive | tail -n 5',
    does: 'Lists the last objects under the prefix, to confirm the backup actually ran.',
    tags: ['aws'],
  },
  {
    text: 'aws ec2 describe-instance-status --instance-ids i-0a1b2c3d',
    does: 'Shows the system and instance status checks, which fail before the host does.',
    tags: ['aws'],
  },
  {
    text: 'aws logs tail /ecs/api --since 10m --follow',
    does: 'Tails a CloudWatch log group from ten minutes ago and keeps following it.',
    tags: ['aws'],
  },
  {
    text: 'aws elbv2 describe-target-health --target-group-arn $TG',
    does: 'Shows which targets the load balancer thinks are healthy, and why the others are not.',
    tags: ['aws'],
  },
  {
    text: 'aws route53 list-resource-record-sets --hosted-zone-id Z1ABC',
    does: 'Prints every record in the zone as Route 53 has it right now.',
    tags: ['aws'],
  },
  {
    text: 'aws ssm start-session --target i-0a1b2c3d',
    does: 'Opens a shell on the instance through Systems Manager, with no SSH port open.',
    tags: ['aws'],
  },
  {
    text: 'aws ec2 reboot-instances --instance-ids i-0a1b2c3d',
    does: 'Reboots the instance from outside, for when it no longer answers from inside.',
    tags: ['aws'],
  },

  // docker
  {
    text: 'docker compose up -d --no-deps --force-recreate api',
    does: 'Recreates just the api container in the background, leaving its dependencies alone.',
    tags: ['docker'],
  },
  {
    text: 'docker compose ps',
    does: 'Lists the containers of the project with their state and ports.',
    tags: ['docker'],
  },
  {
    text: 'docker ps --filter status=exited',
    does: 'Lists the containers that have stopped, with their exit codes.',
    tags: ['docker'],
  },
  {
    text: 'docker logs --since 10m --tail 200 api',
    does: 'Prints up to 200 lines of the container log from the last ten minutes.',
    tags: ['docker'],
  },
  {
    text: 'docker stats --no-stream',
    does: 'Prints one snapshot of CPU, memory and network use per running container.',
    tags: ['docker'],
  },
  {
    text: 'docker system df',
    does: 'Shows how much disk the images, containers, volumes and build cache are using.',
    tags: ['docker'],
  },
  {
    text: 'docker image prune -a -f',
    does: 'Removes every image no container uses, without asking; a quick win when the disk is full.',
    tags: ['docker'],
  },
  {
    text: 'docker exec -it api sh',
    does: 'Opens a shell inside the running container.',
    tags: ['docker'],
  },
  {
    text: 'docker restart api',
    does: 'Stops and starts the container, a reboot for one process.',
    tags: ['docker'],
  },
  {
    text: 'docker events --since 10m',
    does: 'Prints the daemon events from the last ten minutes: starts, stops, and kills.',
    tags: ['docker'],
  },

  // git
  {
    text: 'git log --oneline -n 10 origin/main',
    does: 'Shows the last ten commits on the remote main branch, one line each, to see what shipped.',
    tags: ['git'],
  },
  {
    text: 'git revert --no-edit HEAD',
    does: 'Makes a new commit that undoes the last one, without opening an editor and without rewriting history.',
    tags: ['git'],
  },
  {
    text: 'git bisect start HEAD v2.3.0',
    does: 'Starts a binary search for the first bad commit, between a tag that worked and now.',
    tags: ['git'],
  },
  {
    text: 'git diff v2.3.0..HEAD --stat',
    does: 'Summarises which files changed between the tag and now, and by how much.',
    tags: ['git'],
  },
  {
    text: 'git blame -L 40,60 config/prod.yaml',
    does: 'Shows who last changed each of lines 40 to 60, and in which commit.',
    tags: ['git'],
  },
  {
    text: 'git stash',
    does: 'Puts your uncommitted changes aside so you can switch branch with a clean tree.',
    tags: ['git'],
  },
  {
    text: 'git fetch --all --prune',
    does: 'Updates the branches of every remote and forgets the ones deleted upstream.',
    tags: ['git'],
  },
  {
    text: 'git show --stat HEAD',
    does: 'Shows the message of the last commit and the files it touched.',
    tags: ['git'],
  },
  {
    text: "git log -S 'max_connections' --oneline",
    does: 'Finds the commits that added or removed that string, which is how you find who changed a setting.',
    tags: ['git'],
  },
  {
    text: 'git tag --contains 9f3e2a1',
    does: 'Lists the tags that include that commit, so you know which releases carry the bug.',
    tags: ['git'],
  },
  {
    text: 'git reflog -n 10',
    does: 'Shows where HEAD has been lately, the way back after a bad reset.',
    tags: ['git'],
  },

  // systemd and the journal
  {
    text: "journalctl -u nginx --since '10 min ago'",
    does: 'Prints the log of the nginx unit from the last ten minutes.',
    tags: ['journalctl'],
  },
  {
    text: 'journalctl -u api -f -n 100',
    does: 'Follows the log of the unit, starting with its last 100 lines.',
    tags: ['journalctl'],
  },
  {
    text: 'journalctl -p err -b',
    does: 'Shows every message at error priority or worse since this boot.',
    tags: ['journalctl'],
  },
  {
    text: 'journalctl --disk-usage',
    does: 'Prints how much disk the journal is using.',
    tags: ['journalctl'],
  },
  {
    text: 'sudo journalctl --vacuum-size=500M',
    does: 'Deletes archived journal files until what is left is under 500 MB.',
    tags: ['journalctl'],
  },
  {
    text: 'systemctl status nginx --no-pager',
    does: 'Shows whether the unit is running, its main process, and its last few log lines.',
    tags: ['systemd'],
  },
  {
    text: 'sudo systemctl restart nginx',
    does: 'Stops and starts the unit; the config is re-read and open connections are dropped.',
    tags: ['systemd'],
  },
  {
    text: 'sudo systemctl reload nginx',
    does: 'Asks the unit to re-read its config without dropping connections, if the service can.',
    tags: ['systemd'],
  },
  {
    text: 'systemctl list-units --failed',
    does: 'Lists the units that are in a failed state.',
    tags: ['systemd'],
  },
  {
    text: 'systemctl list-timers --all',
    does: 'Lists every timer with when it last ran and when it fires next, which is where a runaway job is found.',
    tags: ['systemd'],
  },
  {
    text: 'systemctl show api -p NRestarts',
    does: 'Prints how many times systemd has restarted the unit since it was started.',
    tags: ['systemd'],
  },
  {
    text: 'sudo systemctl daemon-reload',
    does: 'Re-reads the unit files after you edited one; systemd does not see the change until you do.',
    tags: ['systemd'],
  },
  {
    text: 'sudo nginx -t',
    does: 'Tests the nginx config and reports the first error, before a reload that would fail.',
    tags: ['nginx'],
  },
  {
    text: 'sudo crontab -l -u deploy',
    does: 'Prints the crontab of the deploy user.',
    tags: ['cron'],
  },

  // networking
  {
    text: 'ss -tulpn | grep 443',
    does: 'Lists the listening TCP and UDP sockets with their process, kept to port 443.',
    tags: ['network'],
  },
  {
    text: 'ss -s',
    does: 'Prints socket totals by state, a quick way to spot a pile of TIME-WAIT or CLOSE-WAIT.',
    tags: ['network'],
  },
  {
    text: 'dig +short api.example.com @1.1.1.1',
    does: 'Asks one named resolver for the record and prints only the answer.',
    tags: ['dns'],
  },
  {
    text: 'dig api.example.com A +noall +answer',
    does: 'Prints just the answer section for the A record, with the TTL left on it.',
    tags: ['dns'],
  },
  {
    text: 'dig NS example.com +short',
    does: 'Lists the authoritative name servers of the zone.',
    tags: ['dns'],
  },
  {
    text: 'dig @ns1.example.com api.example.com +short',
    does: 'Asks an authoritative server directly, bypassing every cache in between.',
    tags: ['dns'],
  },
  {
    text: 'dig -x 10.0.0.12 +short',
    does: 'Looks up the name for an IP address.',
    tags: ['dns'],
  },
  {
    text: 'dig api.example.com +trace',
    does: 'Follows the delegation from the root servers down, showing which server gave which answer.',
    tags: ['dns'],
  },
  {
    text: 'host api.example.com 8.8.8.8',
    does: 'Asks one named resolver for the records of the name.',
    tags: ['dns'],
  },
  {
    text: 'cat /etc/resolv.conf',
    does: 'Shows the resolvers this host is configured to ask.',
    tags: ['dns'],
  },
  {
    text: 'curl -sSI https://api.example.com/health | head -n 1',
    does: 'Makes a HEAD request and prints only the status line.',
    tags: ['curl'],
  },
  {
    text: 'curl -sv https://api.example.com/ -o /dev/null',
    does: 'Shows the TLS handshake and the request and response headers, and throws the body away.',
    tags: ['curl'],
  },
  {
    text: 'curl --resolve api.example.com:443:10.0.0.12 https://api.example.com/',
    does: 'Sends the request to that IP while keeping the hostname and the certificate check, to test one backend.',
    tags: ['curl'],
  },
  {
    text: 'curl -s -m 5 https://api.example.com/health',
    does: 'Fetches the health endpoint and gives up after five seconds, so a hang does not hang you.',
    tags: ['curl'],
  },
  {
    text: 'openssl x509 -in cert.pem -noout -enddate',
    does: 'Prints the expiry date of the certificate and nothing else.',
    tags: ['tls'],
  },
  {
    text: 'openssl x509 -in cert.pem -noout -dates -subject',
    does: 'Prints the validity window of the certificate and its subject.',
    tags: ['tls'],
  },
  {
    text: 'openssl s_client -connect api.example.com:443 </dev/null',
    does: 'Opens a TLS connection and prints the chain the server sends and the verify result.',
    tags: ['tls'],
  },
  {
    text: 'mtr -rwc 20 api.example.com',
    does: 'Sends twenty probes per hop and prints a report of loss and latency along the path.',
    tags: ['network'],
  },
  {
    text: 'traceroute -n api.example.com',
    does: 'Shows each hop on the way, as IP addresses, without reverse lookups.',
    tags: ['network'],
  },
  {
    text: 'sudo tcpdump -ni eth0 port 53 -c 20',
    does: 'Captures twenty DNS packets on eth0 without resolving names, then stops.',
    tags: ['network'],
  },
  {
    text: 'sudo tcpdump -ni any -c 50 host 10.0.0.12',
    does: 'Captures fifty packets to or from that host on any interface, then stops.',
    tags: ['network'],
  },
  {
    text: 'ip -br addr',
    does: 'Lists the interfaces with their state and addresses, one line each.',
    tags: ['network'],
  },
  {
    text: 'ip route get 10.0.0.12',
    does: 'Shows the route and source address the kernel would use to reach that host.',
    tags: ['network'],
  },
  {
    text: 'nc -zv db.internal 5432',
    does: 'Checks whether the port is open without sending any data.',
    tags: ['network'],
  },
  {
    text: 'ping -c 5 10.0.0.12',
    does: 'Sends five echo requests and reports loss and round trip times.',
    tags: ['network'],
  },

  // disk and the host
  {
    text: 'df -h / /var/lib/docker',
    does: 'Shows used and free space on the root and Docker filesystems in human units.',
    tags: ['disk'],
  },
  {
    text: 'df -i /',
    does: 'Shows inode use on root; a full disk with free bytes is usually out of inodes.',
    tags: ['disk'],
  },
  {
    text: 'du -xsh /var/log/* | sort -h | tail -n 10',
    does: 'Sizes everything under /var/log on this filesystem and prints the ten biggest.',
    tags: ['disk'],
  },
  {
    text: 'sudo du -xsh /var/lib/docker/* | sort -h',
    does: 'Sizes the Docker data directories, smallest to largest.',
    tags: ['disk'],
  },
  {
    text: 'sudo lsof +L1 | head',
    does: 'Lists deleted files still held open, whose space is not freed until the process lets go.',
    tags: ['disk'],
  },
  {
    text: 'sudo lsof -i :5432',
    does: 'Lists the processes with a socket on port 5432.',
    tags: ['host'],
  },
  {
    text: 'sudo lsof -p 4242 | wc -l',
    does: 'Counts the files process 4242 holds open, to compare with its limit.',
    tags: ['host'],
  },
  {
    text: "find /var/log -name '*.gz' -mtime +30 -delete",
    does: 'Deletes rotated logs older than thirty days.',
    tags: ['disk'],
  },
  {
    text: 'sudo truncate -s 0 /var/log/app/huge.log',
    does: 'Empties the file in place and keeps its inode, so the process writing it carries on.',
    tags: ['disk'],
  },
  {
    text: 'ls -lt /var/log | head',
    does: 'Lists the most recently changed files in /var/log first.',
    tags: ['disk'],
  },
  {
    text: 'iostat -xz 1 5',
    does: 'Prints extended disk statistics every second, five times, skipping idle devices.',
    tags: ['disk'],
  },
  {
    text: 'free -h',
    does: 'Shows memory and swap use in human units.',
    tags: ['host'],
  },
  {
    text: 'uptime',
    does: 'Prints how long the host has been up and its one, five and fifteen minute load averages.',
    tags: ['host'],
  },
  {
    text: 'top -b -n 1 | head -n 20',
    does: 'Prints one snapshot of top: the summary and the busiest processes.',
    tags: ['host'],
  },
  {
    text: 'ps aux --sort=-%mem | head -n 10',
    does: 'Lists the processes using the most memory, biggest first.',
    tags: ['host'],
  },
  {
    text: 'dmesg -T | tail -n 50',
    does: 'Prints the last fifty kernel messages with readable timestamps; the OOM killer writes here.',
    tags: ['host'],
  },
  {
    text: 'pgrep -af backup.sh',
    does: 'Lists the running processes whose command line mentions backup.sh, with their PIDs.',
    tags: ['host'],
  },
  {
    text: 'sudo kill -TERM 4242',
    does: 'Asks process 4242 to exit cleanly; KILL is for when it does not listen.',
    tags: ['host'],
  },
  {
    text: 'ulimit -n',
    does: 'Prints the open file limit of this shell, the number lsof -p is measured against.',
    tags: ['host'],
  },
  {
    text: 'vmstat 1 5',
    does: 'Prints memory, swap, IO and CPU figures every second, five times.',
    tags: ['host'],
  },
  {
    text: 'lsblk',
    does: 'Lists the block devices and where they are mounted.',
    tags: ['disk'],
  },
  {
    text: 'nproc',
    does: 'Prints the CPU count, to read a load average against.',
    tags: ['host'],
  },

  // postgres
  {
    text: 'psql -h db.internal -U app -d prod',
    does: 'Opens a session on the database; the backslash commands are typed at its prompt.',
    tags: ['postgres'],
  },
  {
    text: '\\conninfo',
    does: 'Prints which database, user, host and port this session is connected to.',
    tags: ['postgres'],
  },
  {
    text: '\\x auto',
    does: 'Switches to expanded output whenever a row is too wide for the screen.',
    tags: ['postgres'],
  },
  {
    text: '\\dt+',
    does: 'Lists the tables with their sizes.',
    tags: ['postgres'],
  },
  {
    text: '\\d+ orders',
    does: 'Describes the table in full: columns, indexes, constraints and storage settings.',
    tags: ['postgres'],
  },
  {
    text: '\\l+',
    does: 'Lists the databases with their sizes.',
    tags: ['postgres'],
  },
  {
    text: '\\du',
    does: 'Lists the roles and their attributes.',
    tags: ['postgres'],
  },
  {
    text: '\\timing on',
    does: 'Prints how long each query took, from now on.',
    tags: ['postgres'],
  },
  {
    text: '\\watch 2',
    does: 'Re-runs the last query every two seconds.',
    tags: ['postgres'],
  },
  {
    text: 'select pid, state, wait_event, left(query, 40) from pg_stat_activity;',
    does: 'Lists every connection with its state, what it is waiting on, and the start of its query.',
    tags: ['postgres'],
  },
  {
    text: 'select pg_cancel_backend(48213);',
    does: 'Cancels the current query of that backend but keeps its connection.',
    tags: ['postgres'],
  },
  {
    text: 'select pg_terminate_backend(48213);',
    does: 'Ends the connection of that backend, and whatever it was doing.',
    tags: ['postgres'],
  },
  {
    text: "select pg_size_pretty(pg_database_size('prod'));",
    does: 'Prints the size of the database on disk in readable units.',
    tags: ['postgres'],
  },
  {
    text: 'select now() - pg_last_xact_replay_timestamp() as lag;',
    does: 'On a replica, shows how far behind the primary it is.',
    tags: ['postgres'],
  },
  {
    text: 'show max_connections;',
    does: 'Prints the connection limit of the server, to compare with pg_stat_activity.',
    tags: ['postgres'],
  },
  {
    text: "select count(*) from pg_stat_activity where state = 'active';",
    does: 'Counts the queries running right now.',
    tags: ['postgres'],
  },
  {
    text: 'select * from pg_stat_replication;',
    does: 'On the primary, shows each replica and how far behind it is.',
    tags: ['postgres'],
  },
  {
    text: 'pg_dump -Fc prod > prod.dump',
    does: 'Writes a custom format dump that pg_restore can read table by table.',
    tags: ['postgres'],
  },
  {
    text: 'pg_isready -h db.internal -p 5432',
    does: 'Says whether the server accepts connections, and nothing more.',
    tags: ['postgres'],
  },

  // redis
  {
    text: 'redis-cli ping',
    does: 'Returns PONG if the server is up and answering.',
    tags: ['redis'],
  },
  {
    text: 'redis-cli info memory',
    does: 'Prints the memory section of INFO: used, peak, and the fragmentation ratio.',
    tags: ['redis'],
  },
  {
    text: 'redis-cli info keyspace',
    does: 'Shows key counts and expiries per database, enough to tell whether something flushed it.',
    tags: ['redis'],
  },
  {
    text: 'redis-cli info stats | grep evicted',
    does: 'Shows how many keys have been evicted, which climbs when maxmemory is hit.',
    tags: ['redis'],
  },
  {
    text: 'redis-cli info replication',
    does: 'Shows the role of this node and the state of each replica.',
    tags: ['redis'],
  },
  {
    text: "redis-cli --scan --pattern 'session:*' | head",
    does: 'Walks matching keys with SCAN, which does not block the server the way KEYS does.',
    tags: ['redis'],
  },
  {
    text: 'redis-cli slowlog get 10',
    does: 'Prints the ten slowest recent commands with their timings.',
    tags: ['redis'],
  },
  {
    text: 'redis-cli client list | wc -l',
    does: 'Counts the connected clients.',
    tags: ['redis'],
  },
  {
    text: 'redis-cli --latency',
    does: 'Measures the round trip to the server over and over, until you stop it.',
    tags: ['redis'],
  },
  {
    text: 'redis-cli dbsize',
    does: 'Prints the number of keys in the current database.',
    tags: ['redis'],
  },
  {
    text: 'redis-cli ttl catalog:v3',
    does: 'Shows how many seconds the key has left, or -2 when it is gone.',
    tags: ['redis'],
  },
  {
    text: 'redis-cli config get maxmemory',
    does: 'Prints the memory limit; 0 means none, and none means the host decides.',
    tags: ['redis'],
  },
  {
    text: 'redis-cli --bigkeys',
    does: 'Scans for the largest key of each type, in small steps that do not block the server for long.',
    tags: ['redis'],
  },
];

export const PROSE: Line[] = [
  {
    text: 'Check the error budget before you page anyone.',
    does: 'Paging is expensive; the budget says whether this is urgent or merely annoying.',
    tags: ['alerts'],
  },
  {
    text: 'Fail over the writer only after the replica lag is zero.',
    does: 'A replica that is behind becomes a primary that is missing writes.',
    tags: ['database'],
  },
  {
    text: 'Write down the time. You will not remember it later.',
    does: 'Timestamps are the spine of the postmortem and the first thing people argue about.',
    tags: ['postmortem'],
  },
  {
    text: 'Roll back first, understand second.',
    does: 'Users are waiting; the cause will still be there afterwards.',
    tags: ['rollback'],
  },
  {
    text: 'If the dashboard is green and the users are not, trust the users.',
    does: 'Dashboards measure what someone once thought to measure.',
    tags: ['observability'],
  },
  {
    text: 'Scale the readers before you touch the writer.',
    does: 'Read replicas are cheap and reversible; the writer is neither.',
    tags: ['database'],
  },
  {
    text: 'Cordon the node, drain it, then go and look at it.',
    does: 'Cordoned, it takes no new work; drained, it gives its work back; only then is it safe to poke.',
    tags: ['kubernetes'],
  },
  {
    text: 'Post in the incident channel before you start typing commands.',
    does: 'So that nobody else does the same thing at the same time.',
    tags: ['comms'],
  },
  {
    text: 'Never run a migration you cannot run backwards.',
    does: 'The down migration is the rollback plan; without it there is none.',
    tags: ['database'],
  },
  {
    text: 'Rotate the key, then find out who leaked it.',
    does: 'Blame can wait; a live credential cannot.',
    tags: ['security'],
  },
  {
    text: 'Snapshot the volume before you resize it.',
    does: 'Resizing usually works. Usually is not a backup.',
    tags: ['disk'],
  },
  {
    text: 'The alert that fires every night at 03:00 is a bug, not a fact.',
    does: 'Either the threshold is wrong or the job is; both are fixable, and neither is worth waking for.',
    tags: ['alerts'],
  },
  {
    text: 'Clear the cache last. It is the one thing you cannot undo.',
    does: 'A cold cache sends every request to the origin at once, which is a second incident.',
    tags: ['cache'],
  },
  {
    text: 'Check disk before you check anything clever.',
    does: 'Full disks produce the strangest symptoms and the simplest fixes.',
    tags: ['disk'],
  },
  {
    text: 'One change at a time, and say what you changed.',
    does: 'Two changes at once cannot be told apart, and neither can be reverted with confidence.',
    tags: ['change'],
  },
  {
    text: 'Hand over with a summary, not a scrollback.',
    does: 'The next person needs the state, not the history of how you got there.',
    tags: ['comms'],
  },
  {
    text: 'Declare the incident early. You can always close it as a false alarm.',
    does: 'A late declaration loses the timeline; an early one costs a message.',
    tags: ['comms'],
  },
  {
    text: 'Read the alert before you read the dashboard.',
    does: 'The alert says what crossed a line; the dashboard says everything, loudly.',
    tags: ['alerts'],
  },
  {
    text: 'Mute the alert, do not delete it.',
    does: 'You will want it back once the noise stops.',
    tags: ['alerts'],
  },
  {
    text: 'Check what changed in the last hour. It is almost always that.',
    does: 'Most outages follow a deploy, a config push or a certificate rotation.',
    tags: ['change'],
  },
  {
    text: 'The replica you have never failed over to is not a replica.',
    does: 'Failover is a procedure, and a procedure that has never run has never worked.',
    tags: ['database'],
  },
  {
    text: 'Restore the backup somewhere else first.',
    does: 'A restore test on the live host is a second outage waiting to happen.',
    tags: ['backups'],
  },
  {
    text: 'Compare the config the service loaded with the one in git.',
    does: 'The file on disk is what the process believes; git is what you believe.',
    tags: ['change'],
  },
  {
    text: 'Set a timer before you start a risky command.',
    does: 'If it is still running when the timer goes, something is wrong and you were about to forget.',
    tags: ['change'],
  },
  {
    text: 'Name a person to talk to the users. It is not the person typing.',
    does: 'Splitting the roles keeps both of them honest.',
    tags: ['comms'],
  },
  {
    text: 'Capacity you add in panic you will pay for in calm.',
    does: 'Scale up now, and write the reminder to scale down before you close the incident.',
    tags: ['capacity'],
  },
  {
    text: 'A retry storm looks like load. Count the clients, not the requests.',
    does: 'Many requests from few clients means retries, and the fix is backoff, not capacity.',
    tags: ['capacity'],
  },
  {
    text: 'Do not fix forward at 03:00 unless the fix is one line.',
    does: 'Tired people write bugs; rollbacks are already written.',
    tags: ['rollback'],
  },
  {
    text: 'A green health check means the process answers, not that it works.',
    does: 'Health endpoints rarely touch the database or the queue.',
    tags: ['observability'],
  },
  {
    text: 'If two people are on the keyboard, one of them should stop.',
    does: 'Concurrent fixes collide, and the collision is the hardest bug of the night.',
    tags: ['comms'],
  },
  {
    text: 'Certificates do not degrade. They fail at a second you can name.',
    does: 'Check the expiry dates, not the error rates.',
    tags: ['tls'],
  },
  {
    text: 'The queue is the buffer. Watch its depth, not the consumer CPU.',
    does: 'A growing backlog means the system is falling behind, whatever the CPU says.',
    tags: ['capacity'],
  },
  {
    text: 'Kill the job, then read its log.',
    does: 'A runaway job keeps doing damage while you read.',
    tags: ['cron'],
  },
  {
    text: 'Lower the TTL days before you change the record.',
    does: 'Resolvers cache for as long as you told them to last week.',
    tags: ['dns'],
  },
  {
    text: 'A stampede is a design flaw, not a traffic problem.',
    does: 'When a hot key expires everyone fetches at once; the fix is a lock or jitter, not a bigger database.',
    tags: ['cache'],
  },
  {
    text: 'Verify the fix from the outside, from where the users are.',
    does: 'A request from inside the network skips the DNS, the CDN and the load balancer, which is where it broke.',
    tags: ['comms'],
  },
  {
    text: 'Say what you are about to do, then do it.',
    does: 'The channel is your flight recorder.',
    tags: ['comms'],
  },
  {
    text: 'When the fix is working, stop changing things.',
    does: 'Every further change has to be explained in the postmortem.',
    tags: ['change'],
  },
  {
    text: 'Write the postmortem within a day.',
    does: 'Memory of a night shift halves by lunch.',
    tags: ['postmortem'],
  },
  {
    text: 'Blameless means the process failed, not that nobody did anything.',
    does: 'The report names the gap, not the person who fell into it.',
    tags: ['postmortem'],
  },
  {
    text: 'The first graph you look at should be the request rate.',
    does: 'Everything else depends on whether traffic changed.',
    tags: ['observability'],
  },
  {
    text: 'Check the clock on the host before you trust its logs.',
    does: 'Clock drift turns a clean timeline into a puzzle, and breaks TLS and tokens too.',
    tags: ['observability'],
  },
  {
    text: 'Read the command before you paste it. Every time.',
    does: 'The clipboard holds what you copied, not what you meant.',
    tags: ['change'],
  },
  {
    text: 'Alert on symptoms, page on impact.',
    does: 'A disk at 80% is a ticket; errors for users are a page.',
    tags: ['alerts'],
  },
  {
    text: 'Half the fix is telling people it is fixed.',
    does: 'Users retry, support closes tickets, and the on-call gets to sleep.',
    tags: ['comms'],
  },
  {
    text: 'Set the status page before the users set it for you.',
    does: 'An honest status page costs less than a hundred tickets.',
    tags: ['comms'],
  },
  {
    text: 'If you cannot say why the fix worked, it has not finished breaking.',
    does: 'The cause is still in there, waiting for the next deploy.',
    tags: ['postmortem'],
  },
];

export const LINES: Line[] = [...SHELL, ...PROSE];

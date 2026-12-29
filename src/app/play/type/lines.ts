// The text of the typing test: real one liners and the kind of sentence a
// runbook should have had. Every line is under 70 characters and sticks to
// characters a phone keyboard reaches without a fight (no backticks, no
// tabs, no braces).

export const SHELL: string[] = [
  'kubectl rollout undo deployment/api -n prod',
  'kubectl get pods -n prod -o wide | grep -v Running',
  'kubectl logs -f deploy/api -n prod --tail=200',
  'kubectl describe pod api-7d9f -n prod | tail -n 30',
  'kubectl top nodes --sort-by=memory',
  'watch -n 2 kubectl get hpa -n prod',
  'helm rollback api 42 -n prod',
  'terraform plan -out=tfplan',
  'terraform apply tfplan',
  'terraform state list | grep aws_db_instance',
  'aws ecs update-service --service api --force-new-deployment',
  'aws rds reboot-db-instance --db-instance-identifier prod-writer',
  'aws s3 ls s3://backups/prod/ --recursive | tail -n 5',
  "redis-cli --scan --pattern 'session:*' | head",
  "journalctl -u nginx --since '10 min ago'",
  'sudo tail -n 100 /var/log/nginx/error.log',
  "ssh bastion -t 'sudo systemctl restart nginx'",
  'curl -sSI https://api.example.com/health | head -n 1',
  'dig +short api.example.com @1.1.1.1',
  'docker compose up -d --no-deps --force-recreate api',
  'git log --oneline -n 10 origin/main',
  'git revert --no-edit HEAD',
  'ansible-playbook site.yml --limit web --check',
  'df -h / /var/lib/docker',
  'ss -tulpn | grep 443',
  'openssl x509 -in cert.pem -noout -enddate',
];

export const PROSE: string[] = [
  'Check the error budget before you page anyone.',
  'Fail over the writer only after the replica lag is zero.',
  'Write down the time. You will not remember it later.',
  'Roll back first, understand second.',
  'If the dashboard is green and the users are not, trust the users.',
  'Scale the readers before you touch the writer.',
  'Cordon the node, drain it, then go and look at it.',
  'Post in the incident channel before you start typing commands.',
  'Never run a migration you cannot run backwards.',
  'Rotate the key, then find out who leaked it.',
  'Snapshot the volume before you resize it.',
  'The alert that fires every night at 03:00 is a bug, not a fact.',
  'Clear the cache last. It is the one thing you cannot undo.',
  'Check disk before you check anything clever.',
  'One change at a time, and say what you changed.',
  'Hand over with a summary, not a scrollback.',
];

export const LINES: string[] = [...SHELL, ...PROSE];

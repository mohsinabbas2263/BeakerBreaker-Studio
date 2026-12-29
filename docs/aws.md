# The live server on AWS

One small EC2 server (`t3.small`, 2 GB) runs everything on one address: the portal, the API
and the admin panel. It is `docker-compose.yml` with `docker-compose.aws.yml` on top.
**State, 29 Dec 2026: running at <https://54-66-206-193.sslip.io> (Sydney, from the branch `release/aws-live`).**

1. EC2 → Elastic IPs → allocate one. The site's address is `https://<ip-with-hyphens>.sslip.io`.
2. Launch Ubuntu 24.04, `t3.small`, 30 GB gp3, ports 80 and 443 open to everyone, 22 closed
   except to EC2 Instance Connect. Paste `deploy/aws/first-boot.sh` into "User data" with the
   Elastic IP and the branch filled in.
3. Attach the Elastic IP. The first start takes a while: `sudo tail -f /var/log/beaker-setup.log`
   ends with `BEAKER-READY`.
4. In `/opt/beaker/deploy`: `sudo docker compose exec app php artisan school:onboard --team --print-link`
   makes the first administrator. No demo account is ever loaded.
5. Copy `BACKUP_PASSPHRASE` from `deploy/.env` to a safe place off the server.

Update: `cd /opt/beaker && sudo git pull && sudo bash deploy/aws/setup.sh`.

The free plan ends 29 June 2027 or when the credits run out, and the server stops with it.
Copy the backups off the server before then.

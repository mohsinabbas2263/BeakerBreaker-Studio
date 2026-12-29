#!/bin/bash
# EC2 "User data" for a new Ubuntu 24.04 server (docs/aws.md). Fill in the two values.
# Progress: sudo tail -f /var/log/beaker-setup.log
PUBLIC_IP="REPLACE_WITH_ELASTIC_IP"
BRANCH="REPLACE_WITH_BRANCH"
exec >>/var/log/beaker-setup.log 2>&1
set -eux
export DEBIAN_FRONTEND=noninteractive HOME=/root

# The build needs more than the server's 2 GB.
fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab

# Wait until the fixed address is attached: the change cuts every download under way.
for _ in $(seq 120); do
    T=$(curl -sX PUT http://169.254.169.254/latest/api/token -H 'X-aws-ec2-metadata-token-ttl-seconds: 60' || true)
    [ "$(curl -s -H "X-aws-ec2-metadata-token: $T" http://169.254.169.254/latest/meta-data/public-ipv4 || true)" = "$PUBLIC_IP" ] && break
    sleep 5
done
sleep 5

apt-get update && apt-get install -y ca-certificates curl git openssl unattended-upgrades docker.io docker-compose-v2 docker-buildx
systemctl enable --now docker
GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 -b "$BRANCH" https://github.com/mohsinabbas2263/BeakerBreaker-Studio.git /opt/beaker
bash /opt/beaker/deploy/aws/setup.sh --domain "$(echo "$PUBLIC_IP" | tr . -).sslip.io"

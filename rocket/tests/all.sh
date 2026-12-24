#!/bin/sh
# Runs every part of the checks side by side
cd "$(dirname "$0")"; for p in air fall power apollo freedom stages rockets; do node run.js $p > /tmp/rocket-$p.log 2>&1 & done; wait; cd /tmp; for p in air fall power apollo freedom stages rockets; do cat rocket-$p.log; done

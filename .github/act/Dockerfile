FROM docker.io/catthehacker/ubuntu:act-latest

# setup-node recognizes a cached version only after its completion marker exists.
RUN test "$(/opt/acttoolcache/node/24.19.0/x64/bin/node --version)" = "v24.19.0" \
    && test -f /opt/acttoolcache/node/24.19.0/x64/lib/node_modules/npm/bin/npm-cli.js \
    && test "$(/opt/acttoolcache/node/24.19.0/x64/bin/node /opt/acttoolcache/node/24.19.0/x64/lib/node_modules/npm/bin/npm-cli.js --version)" = "11.17.0" \
    && touch /opt/acttoolcache/node/24.19.0/x64.complete

ENV RUNNER_TOOL_CACHE=/opt/acttoolcache

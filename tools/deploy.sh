#!/bin/sh
# Build the client and publish it to the gh-pages branch.
set -e
cd "$(dirname "$0")/.."
npx vite build --logLevel warn
T=$(mktemp -d); cp -R dist/. "$T"; touch "$T/.nojekyll"
cd "$T"; git init -q -b gh-pages; git config user.name "Hunter H"; git config user.email "61129822+hunterh37@users.noreply.github.com"
git add -A; git commit -qm "Publish site"; git push -qf git@github.com:hunterh37/snake-battles.git gh-pages

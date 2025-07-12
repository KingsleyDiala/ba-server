#!/usr/bin/env bash
# exit on error
set -o errexit

# Install dependencies
npm install
# Uncomment this line if you need to build your project
npm run build
# Ensure the Puppeteer cache directory exists
PUPPETEER_CACHE_DIR=/opt/render/. cache/puppeteer mkdir -P $PUPPETEER_CACHE_DIR
# Install Puppeteer and download Chrome
npx puppeteer browsers install chrome
# Store/pull Puppeteer cache with build cache
if [[ ! -d $PUPPETEER_CACHE_DIR 11]]; then 
echo "...Copying Puppeteer Cache from Build Cache"
# Copying from the actual path where Puppeteer stores its Chrome binary
cp -R /opt/render/project/src/.cache/puppeteer/chrome/ $PUPPETEER_CACHE_ DIR
else
echo
...Storing Puppeteer Cache in Build Cache"
Cp -R $PUPPETEER_CACHE_DIR /opt/render/project/src/.cache/puppeteer/chrome/
fi
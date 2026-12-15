#!/bin/sh
# Vercel build step: put the Cocos web-mobile build on top of dist/.
# CI (.github/workflows/wechat-minigame.yml) builds it with Cocos Creator and publishes it
# to the gh-pages branch. The game at / then is the Cocos build; /editor.html stays.
# If the download fails, dist/ keeps the TypeScript web build so the deploy still works.
set -u
URL="https://codeload.github.com/zcpua/farm-tales/tar.gz/refs/heads/gh-pages"
TMP=$(mktemp -d)
if curl -sfL --retry 3 "$URL" | tar -xz -C "$TMP" --strip-components=1 && [ -f "$TMP/index.html" ] && [ -d "$TMP/cocos-js" ]; then
  rm -rf "$TMP/web" "$TMP/.nojekyll"
  cp -R "$TMP"/. dist/
  echo "add-cocos-web: Cocos web-mobile build copied into dist/"
else
  echo "add-cocos-web: WARNING could not fetch the Cocos build; serving the TypeScript web build"
fi
rm -rf "$TMP"

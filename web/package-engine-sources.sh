#!/usr/bin/env bash
set -euo pipefail

web_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
output=${1:-dist}
mkdir -p -- "$output"
staging=$(mktemp -d)
trap 'rm -rf -- "$staging"' EXIT

bundle="$staging/slideshow-engine-source"
mkdir -- "$bundle"
cp -- "$web_dir"/{ENGINE.md,engine-sources.txt} "$bundle/"
curl -fsSL --retry 3 --max-time 180 https://www.gnu.org/licenses/old-licenses/gpl-2.0.txt -o "$bundle/COPYING.GPLv2"
export bundle
xargs -r -n 2 -P 6 bash -c '
  set -e
  archive="${1//\//-}-$2.tar.gz"
  curl -fsSL --retry 3 --max-time 180 "https://codeload.github.com/$1/tar.gz/$2" -o "$bundle/$archive"
  tar -tzf "$bundle/$archive" >/dev/null
' _ < "$web_dir/engine-sources.txt"

tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner \
  -C "$staging" -cf - slideshow-engine-source | gzip -n > "$output/slideshow-engine-source.tar.gz"

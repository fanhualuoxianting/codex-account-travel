#!/bin/bash
set -euo pipefail
script_dir="$(cd "$(dirname "$0")" && pwd -P)"
app="$script_dir/Codex Account Travel.app"
entitlements="$script_dir/local-entitlements.plist"
if [ ! -d "$app/Contents/MacOS" ] || [ ! -f "$entitlements" ]; then
  echo '请先完整解压，再运行这个脚本。'; exit 1
fi
echo '正在为此目录中的账号随行做本机签名。不会读取账号凭据。'
echo '不会改变 macOS 的全局安全设置。'
while IFS= read -r -d '' target; do
  case "$(/usr/bin/file -b "$target")" in
    Mach-O*) /usr/bin/codesign --force --sign - --options 0x0 "$target" ;;
  esac
done < <(/usr/bin/find "$app/Contents/Frameworks" -depth -type f -print0)
while IFS= read -r -d '' target; do
  /usr/bin/codesign --force --sign - --options 0x0 --entitlements "$entitlements" "$target"
done < <(/usr/bin/find "$app/Contents/Frameworks" -depth -type d \( -name '*.app' -o -name '*.framework' \) -print0)
/usr/bin/codesign --force --sign - --options 0x0 --entitlements "$entitlements" "$app"
/usr/bin/codesign --verify --deep --strict "$app"
# Quarantine removal is limited to this locally built application bundle.
/usr/bin/xattr -dr com.apple.quarantine "$app" 2>/dev/null || true
echo '准备完成。可以把应用拖入“应用程序”，然后打开。'

#!/usr/bin/env bash
# Installs CopperPine Lodge for this user on Linux: a "lodge" command and an app menu
# entry. Run it from inside the downloaded copy:  bash scripts/install.sh
set -euo pipefail
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_DIR="$HOME/.local/share/copperpine-lodge"
BIN="$HOME/.local/bin"
MENU="$HOME/.local/share/applications"
ICONS="$HOME/.local/share/icons/hicolor/scalable/apps"

for tool in git node npm curl; do
  command -v "$tool" >/dev/null 2>&1 || { echo "Lodge needs $tool. On Arch or CachyOS: sudo pacman -S --needed git nodejs npm curl"; exit 1; }
done
node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>22||(a===22&&b>=12)||(a===20&&b>=19)?0:1)' \
  || { echo "Lodge needs Node 20.19 or newer. Update it with: sudo pacman -Syu nodejs"; exit 1; }

if [ "$SRC" != "$APP_DIR" ]; then
  echo "Please download Lodge into $APP_DIR first, then run this again from there."
  exit 1
fi

# Let git use the GitHub sign-in from gh for updates, if gh is set up.
if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then gh auth setup-git >/dev/null 2>&1 || true; fi

cd "$APP_DIR"
echo "Installing Lodge's parts..."
npm ci --no-audit --no-fund --loglevel=error
echo "Building Lodge..."
npx vite build --logLevel warn

mkdir -p "$BIN" "$MENU" "$ICONS"
ln -sf "$APP_DIR/scripts/lodge" "$BIN/lodge"
cp "$APP_DIR/public/icon.svg" "$ICONS/copperpine-lodge.svg"
# Tell the desktop its icons changed. A saved icon list from before Lodge hides the new icon.
THEME="$(dirname "$(dirname "$ICONS")")"
touch "$THEME" 2>/dev/null || true
if [ -f "$THEME/icon-theme.cache" ] && command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -q -f -t "$THEME" >/dev/null 2>&1 || true
fi

# The name Lodge's window goes by, so the taskbar can match it to the icon. On Wayland,
# Brave ignores --class and names the window after the address. Same browser order as scripts/lodge.
WM_CLASS=CopperPineLodge
if [ "${XDG_SESSION_TYPE:-}" = wayland ]; then
  for b in google-chrome-stable google-chrome chromium brave brave-browser; do
    if command -v "$b" >/dev/null 2>&1; then
      case "$b" in brave*) WM_CLASS=brave-127.0.0.1__-Default ;; esac
      break
    fi
  done
fi
cat > "$MENU/copperpine-lodge.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=CopperPine Lodge
Comment=Voice rooms and chat for up to 6, with an OBS add-on
Exec=$BIN/lodge
Icon=copperpine-lodge
Terminal=false
Categories=Network;Chat;AudioVideo;
StartupWMClass=$WM_CLASS
DESKTOP
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$MENU" >/dev/null 2>&1 || true

echo
echo "Lodge is installed. Open it from the app menu (CopperPine Lodge) or run: lodge"
case ":$PATH:" in *":$BIN:"*) ;; *) echo "(If 'lodge' isn't found, run: $BIN/lodge)";; esac
echo "It checks for a new version every 2 minutes while it runs."

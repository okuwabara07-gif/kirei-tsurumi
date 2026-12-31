#!/bin/zsh
# キレイ鶴見店：スタッフから届いたものを、この Mac の外付けSSDへ自動保存する設定。
# 使い方： curl -fsSL https://kirei-tsurumi.com/staff/mac.sh | zsh -s -- 接続コード
set -eu
CODE="${1:-}"
API="${KIREI_API:-https://fmpmgilgvvfezursmyic.supabase.co/functions/v1/kirei-staff-card}"
DISK="${KIREI_DISK:-/Volumes/Osamu}"
DIR="$HOME/Library/Application Support/KireiStaffSaver"
[[ "$CODE" =~ '^[A-Za-z0-9]+$' ]] || { echo "接続コードを付けて実行してください"; exit 1; }
mkdir -p "$DIR"; chmod 700 "$DIR"
TOKEN=$(openssl rand -hex 32)
curl -fsS -m 30 -X POST "$API" -H "content-type: application/json" -H "x-device-token: $TOKEN" -d "{\"action\":\"pair\",\"code\":\"$CODE\"}" >/dev/null || { echo "つなげませんでした。接続コードの期限を確認してください"; exit 1; }
(umask 077; print -r -- "$TOKEN" > "$DIR/token"; print -r -- "$API" > "$DIR/api"; print -r -- "$DISK" > "$DIR/disk")
cat > "$DIR/save.sh" <<'S'
#!/bin/zsh
# 10分ごとに動く。中身が一致したものだけ「保存済み」にするので、途中で止まっても次回やり直す
setopt pipefail
D="${0:A:h}"; T=$(<"$D/token"); API=$(<"$D/api"); DISK=$(<"$D/disk"); ROOT="$DISK/キレイ鶴見店_スタッフ"
call() { curl -fsS -m 120 -X POST "$API" -H "content-type: application/json" -H "x-device-token: $T" -d "$1" "${@:2}"; }
if [[ -z "${KIREI_TEST:-}" ]] && ! mount | grep -qF " on $DISK "; then call '{"action":"note","note":"no_disk"}' >/dev/null; echo "$(date '+%F %T') 外付けSSDがつながっていません"; exit 0; fi
mkdir -p "$ROOT" || { call '{"action":"note","note":"error"}' >/dev/null; exit 1; }
L=$(call '{"action":"list"}') || exit 1
n=0; ng=0
while IFS=$'\t' read -r key rel; do
  [[ -z "$key" ]] && continue
  [[ "$key" =~ '^[a-z]+:[0-9a-z:-]+$' && "$rel" != /* && "$rel" != *..* ]] || { ng=$((ng+1)); continue; }
  out="$ROOT/$rel"; tmp="$ROOT/.receiving"
  if mkdir -p "${out:h}" && call "{\"action\":\"get\",\"key\":\"$key\"}" -o "$tmp" </dev/null && h=$(shasum -a 256 "$tmp") && mv -f "$tmp" "$out" \
    && call "{\"action\":\"saved\",\"key\":\"$key\",\"sha256\":\"${h%% *}\"}" </dev/null >/dev/null; then n=$((n+1)); else ng=$((ng+1)); fi
done <<< "$L"
if ((ng)); then call '{"action":"note","note":"error"}' >/dev/null; else call '{"action":"note","note":""}' >/dev/null; fi
((n+ng)) && echo "$(date '+%F %T') 保存${n}件 失敗${ng}件"
exit 0
S
chmod 700 "$DIR/save.sh"
if [[ -z "${KIREI_TEST:-}" ]]; then
P="$HOME/Library/LaunchAgents/com.aokae.kirei-staff-saver.plist"; mkdir -p "${P:h}"
cat > "$P" <<X
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>com.aokae.kirei-staff-saver</string>
<key>ProgramArguments</key><array><string>/bin/zsh</string><string>$DIR/save.sh</string></array>
<key>StartInterval</key><integer>600</integer><key>RunAtLoad</key><true/>
<key>StandardOutPath</key><string>$DIR/log.txt</string><key>StandardErrorPath</key><string>$DIR/log.txt</string>
</dict></plist>
X
launchctl bootout "gui/$(id -u)/com.aokae.kirei-staff-saver" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$P"
fi
echo "設定しました。10分ごとに $DISK/キレイ鶴見店_スタッフ へ保存します"

#!/usr/bin/env bash
# =====================================================================
#  Mise a jour du serveur + du site MK8DX Times
#  - fenetre de sortie qui defile (facon nala), couleurs, sans emoji
#  - sauvegarde de la base, verification du site, retour arriere auto
#  Usage : ./update.sh            (interactif, avec l'interface)
#          ./update.sh > log      (sans terminal : sortie simple, ok pour cron)
# =====================================================================
set -uo pipefail

APP_DIR=/root/mk8dLeaderboard
SERVICE=mk8dxtimes
PORT=3000                       # le PORT de ton .env
BACKUP_DIR=/root/backups
KEEP_BACKUPS=14
LOG=/var/log/mk8dxtimes-update.log
WINDOW=10                       # nombre de lignes de la fenetre qui defile

# ---------- Couleurs (desactivees sans terminal) ----------
if [ -t 1 ] && [ "$(tput colors 2>/dev/null || echo 0)" -ge 8 ]; then
  TTY=1
  B=$(tput bold); D=$(tput dim 2>/dev/null || true); R=$(tput sgr0)
  RED=$(tput setaf 1); GRN=$(tput setaf 2); YEL=$(tput setaf 3)
  BLU=$(tput setaf 4); MAG=$(tput setaf 5); CYA=$(tput setaf 6); GRY=$(tput setaf 8 2>/dev/null || tput setaf 7)
else
  TTY=0; B=; D=; R=; RED=; GRN=; YEL=; BLU=; MAG=; CYA=; GRY=
fi

cols() { local c; c=$(tput cols 2>/dev/null || echo 80); [ "$c" -gt 120 ] && c=120; echo "$c"; }
line() { printf '%*s' "$(cols)" '' | tr ' ' "${1:--}"; }
log()  { printf '[%s] %s\n' "$(date '+%F %T')" "$*" >> "$LOG"; }

STEP=0; TOTAL=6; START=$(date +%s); WARNINGS=()

header() {
  local w; w=$(cols)
  echo
  echo "${B}${CYA}$(line =)${R}"
  printf "${B}${CYA}  %-*s${R}\n" $((w - 2)) "MK8DX TIMES  -  mise a jour du serveur et du site"
  printf "${GRY}  %s  |  %s  |  log : %s${R}\n" "$(hostname)" "$(date '+%d/%m/%Y %H:%M')" "$LOG"
  echo "${B}${CYA}$(line =)${R}"
}

section() {
  STEP=$((STEP + 1))
  echo
  echo "${B}${BLU}[$STEP/$TOTAL]${R} ${B}$1${R}"
  echo "${GRY}$(line -)${R}"
}

ok()   { echo "  ${GRN}${B}[ OK ]${R} $*"; log "OK   $*"; }
warn() { echo "  ${YEL}${B}[ !! ]${R} $*"; log "WARN $*"; WARNINGS+=("$*"); }
fail() { echo "  ${RED}${B}[FAIL]${R} $*"; log "FAIL $*"; }
info() { echo "  ${GRY}       $*${R}"; }

# ---------- Lance une commande avec une fenetre qui defile ----------
# run "Description" commande args...
# Toute la sortie va dans le log ; a l'ecran, seules les $WINDOW dernieres lignes
# s'affichent pendant l'execution, puis la fenetre se referme sur une ligne OK / FAIL.
run() {
  local title=$1; shift
  local out rcf; out=$(mktemp); rcf=$(mktemp)
  log "RUN  $title : $*"
  local t0; t0=$(date +%s)

  # la sortie part en direct dans le log (visible en live sur la page admin) et dans $out (fenetre a l'ecran)
  if [ "$TTY" = 0 ]; then
    { "$@"; echo $? > "$rcf"; } 2>&1 | tee -a "$LOG" > "$out"
    local rc; rc=$(cat "$rcf" 2>/dev/null); rc=${rc:-1}
    if [ "$rc" = 0 ]; then ok "$title ($(( $(date +%s) - t0 ))s)"; else fail "$title (code $rc)"; tail -n 20 "$out"; fi
    rm -f "$out" "$rcf"; return "$rc"
  fi

  { "$@"; echo $? > "$rcf"; } 2>&1 | tee -a "$LOG" > "$out" &
  local pid=$! frame=0 drawn=0 w; w=$(cols)
  local bw=16                # largeur du loader
  tput civis 2>/dev/null     # cache le curseur
  while kill -0 "$pid" 2>/dev/null; do
    # remonte au debut du bloc dessine au tour precedent et l'efface
    if [ $drawn -gt 0 ]; then printf '\033[%dA\r\033[J' "$drawn"; fi
    local el=$(( $(date +%s) - t0 ))
    # loader : un bloc de 4 cases qui va et vient dans la barre
    local pos=$(( frame % ((bw - 4) * 2) )); [ $pos -ge $((bw - 4)) ] && pos=$(( (bw - 4) * 2 - pos ))
    local bar; bar="$(printf '%*s' "$pos" '' | tr ' ' '-')####$(printf '%*s' $((bw - 4 - pos)) '' | tr ' ' '-')"
    printf '  %s[%s%s%s]%s %s %s%02d:%02d%s\n' "${CYA}${B}" "${R}${CYA}" "$bar" "${B}" "${R}" "$title" "${GRY}" $((el / 60)) $((el % 60)) "${R}"
    drawn=1
    # dernieres lignes de la sortie (les retours chariot des barres de progression deviennent des retours a la ligne)
    local lines; lines=$(tr '\r' '\n' < "$out" | sed 's/\x1b\[[0-9;]*[A-Za-z]//g' | grep -v '^[[:space:]]*$' | tail -n "$WINDOW")
    if [ -n "$lines" ]; then
      while IFS= read -r l; do
        printf '  %s| %s%s\n' "${GRY}" "${l:0:$((w - 6))}" "${R}"; drawn=$((drawn + 1))
      done <<< "$lines"
    fi
    frame=$((frame + 1))
    sleep 0.08
  done
  wait "$pid"
  local rc; rc=$(cat "$rcf" 2>/dev/null); rc=${rc:-1}
  if [ $drawn -gt 0 ]; then printf '\033[%dA\r\033[J' "$drawn"; fi
  tput cnorm 2>/dev/null
  local el=$(( $(date +%s) - t0 ))
  if [ "$rc" = 0 ]; then
    ok "$title ${GRY}(${el}s)${R}"
  else
    fail "$title ${GRY}(code $rc, ${el}s)${R}"
    echo "${RED}$(line -)${R}"
    tail -n 20 "$out" | sed "s/^/  ${RED}|${R} /"
    echo "${RED}$(line -)${R}"
  fi
  rm -f "$out" "$rcf"
  return "$rc"
}

abort() { echo; fail "$*"; log "Abandon apres $(( $(date +%s) - START ))s"; echo "  ${GRY}Details complets : $LOG${R}"; tput cnorm 2>/dev/null; exit 1; }
trap 'tput cnorm 2>/dev/null; echo; fail "Interrompu"; log "Abandon apres $(( $(date +%s) - START ))s"; exit 130' INT TERM

# =====================================================================
[ "$(id -u)" = 0 ] || { echo "${RED}A lancer en root (sudo $0)${R}"; exit 1; }
touch "$LOG" 2>/dev/null || LOG=/tmp/mk8dxtimes-update.log
# garde le log leger : au-dela de 5 Mo, on ne garde que les 2 derniers Mo
if [ "$(stat -c %s "$LOG" 2>/dev/null || echo 0)" -gt 5000000 ]; then
  tail -c 2000000 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
fi
# une seule mise a jour a la fois (cron, a la main ou depuis la page admin)
exec 9> /run/mk8dxtimes-update.lock
flock -n 9 || { echo "${YEL}Une mise a jour est deja en cours${R}"; exit 1; }
# cron (pas de terminal), a la main, ou depuis la page admin (UPDATE_MODE=admin) : affiche sur la page admin
if [ -n "${UPDATE_MODE:-}" ]; then MODE=$UPDATE_MODE; elif [ -t 0 ] || [ -t 1 ]; then MODE=manuel; else MODE=cron; fi
log "===== Mise a jour ($MODE) ====="
header

# ---------- 1. Paquets du serveur ----------
section "Paquets du serveur (correctifs de securite)"
export DEBIAN_FRONTEND=noninteractive
run "Liste des paquets"            apt-get update                             || abort "apt update a echoue"
UPG=$(apt-get -s full-upgrade 2>/dev/null | grep -c '^Inst ' || true)
if [ "$UPG" -gt 0 ]; then
  info "$UPG paquet(s) a mettre a jour"
  log "PKGS $(apt-get -s full-upgrade 2>/dev/null | awk '/^Inst /{print $2}' | tr '\n' ' ')"
  run "Mise a jour des paquets"    apt-get -y -o Dpkg::Options::=--force-confold full-upgrade || abort "apt full-upgrade a echoue"
else
  ok "Serveur deja a jour"
fi
run "Nettoyage"                    bash -c 'apt-get -y autoremove --purge && apt-get clean' || warn "Nettoyage incomplet"

# ---------- 2. Sauvegarde de la base ----------
section "Sauvegarde de la base"
cd "$APP_DIR" || abort "Dossier $APP_DIR introuvable"
mkdir -p "$BACKUP_DIR"
STAMP=$(date +%F_%H%M)
DB="$APP_DIR/data/leaderboard.db"
if [ -f "$DB" ]; then
  run "Copie de la base" node -e "require('better-sqlite3')('$DB').backup('$BACKUP_DIR/leaderboard_$STAMP.db')" || abort "Sauvegarde impossible : mise a jour annulee"
  info "$BACKUP_DIR/leaderboard_$STAMP.db ($(du -h "$BACKUP_DIR/leaderboard_$STAMP.db" | cut -f1))"
  ls -1t "$BACKUP_DIR"/leaderboard_*.db 2>/dev/null | tail -n +$((KEEP_BACKUPS + 1)) | xargs -r rm --
  info "$(ls -1 "$BACKUP_DIR"/leaderboard_*.db | wc -l) sauvegarde(s) gardee(s)"
else
  warn "Base introuvable ($DB) : pas de sauvegarde"
fi

# ---------- 3. Code du site ----------
section "Code du site"
OLD=$(git rev-parse HEAD)
run "Recuperation de GitHub" git fetch origin || abort "git fetch a echoue"
if [ "$OLD" = "$(git rev-parse origin/main)" ]; then
  ok "Site deja a jour (${OLD:0:7})"
  SITE_CHANGED=0
else
  echo "  ${B}Nouveautes :${R}"
  git log --format="    ${MAG}%h${R} %s" "$OLD..origin/main" | head -n 15
  git log --reverse --format="%h %s" "$OLD..origin/main" | while IFS= read -r c; do log "COMMIT $c"; done
  run "Passage a la nouvelle version" git reset --hard origin/main || abort "git reset a echoue"
  SITE_CHANGED=1
fi
NEW=$(git rev-parse HEAD)

# ---------- 4. Dependances ----------
section "Dependances du site"
if [ "$SITE_CHANGED" = 1 ] || [ ! -d node_modules ]; then
  run "Installation (npm ci)" npm ci --omit=dev --no-audit --no-fund --ignore-scripts || abort "npm ci a echoue"
else
  ok "Rien a installer"
fi

# ---------- 5. Redemarrage + verification ----------
section "Redemarrage et verification (local + HTTPS)"
run "Redemarrage de $SERVICE" systemctl restart "$SERVICE" || true
check_site() { for _ in $(seq 1 15); do sleep 2; curl -fs -o /dev/null "http://localhost:$PORT/" && return 0; done; return 1; }
if run "Le site repond sur le port $PORT" check_site; then
  ok "Version en ligne : ${B}${NEW:0:7}${R}"
else
  fail "Le site ne repond pas : retour a la version ${OLD:0:7}"
  git reset --hard "$OLD" >> "$LOG" 2>&1
  run "Reinstallation de l'ancienne version" npm ci --omit=dev --no-audit --no-fund --ignore-scripts
  systemctl restart "$SERVICE"
  journalctl -u "$SERVICE" -n 25 --no-pager
  abort "Mise a jour annulee, ancienne version remise"
fi

# Le site vu de l'exterieur : adresse publique en HTTPS (PUBLIC_URL du .env) et certificat
SITE_URL=$(grep -E '^PUBLIC_URL=' "$APP_DIR/.env" 2>/dev/null | head -n 1 | cut -d= -f2- | tr -d "\"'\r" | sed 's#/*$##')
if [ -z "$SITE_URL" ]; then
  warn "PUBLIC_URL absent du .env : verification HTTPS impossible"
elif [ "${SITE_URL#https://}" = "$SITE_URL" ]; then
  warn "PUBLIC_URL n'est pas en https ($SITE_URL)"
else
  check_https() { for _ in 1 2 3; do curl -fsS -o /dev/null --max-time 15 "$SITE_URL/" && return 0; sleep 3; done; return 1; }
  if run "Le site repond en HTTPS ($SITE_URL)" check_https; then
    HOST=${SITE_URL#https://}; HOST=${HOST%%/*}
    END=$(echo | openssl s_client -servername "$HOST" -connect "$HOST:443" 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2)
    if [ -n "$END" ]; then
      DAYS=$(( ($(date -d "$END" +%s) - $(date +%s)) / 86400 ))
      if [ "$DAYS" -ge 14 ]; then ok "Certificat HTTPS valide encore $DAYS jours"
      else warn "Certificat HTTPS : expire dans $DAYS jours (verifie le renouvellement : certbot renew --dry-run)"; fi
    else
      warn "Impossible de lire le certificat de $HOST"
    fi
  else
    warn "Le site tourne en local mais ne repond pas en HTTPS : verifie nginx/caddy et le certificat"
  fi
fi

# ---------- 6. Securite ----------
section "Securite"
AUDIT=$(npm audit --omit=dev 2>/dev/null | tail -n 1)
if npm audit --omit=dev --audit-level=high > /dev/null 2>&1; then
  ok "Aucune faille importante dans les dependances"
else
  warn "Failles dans les dependances : $AUDIT (details : npm audit)"
fi
systemctl is-active --quiet unattended-upgrades && ok "Correctifs de securite automatiques actifs" || warn "unattended-upgrades inactif"
command -v ufw > /dev/null && ufw status | grep -q "Status: active" && ok "Pare-feu actif" || warn "Pare-feu (ufw) inactif"
[ -f /var/run/reboot-required ] && warn "Redemarrage du serveur necessaire (nouveau noyau) : lance 'reboot'"

# ---------- Bilan ----------
TOT=$(( $(date +%s) - START ))
echo
echo "${B}${CYA}$(line =)${R}"
if [ ${#WARNINGS[@]} -eq 0 ]; then
  echo "  ${GRN}${B}TERMINE${R} en $((TOT / 60))m$((TOT % 60))s  -  tout est a jour"
else
  echo "  ${YEL}${B}TERMINE${R} en $((TOT / 60))m$((TOT % 60))s  -  ${#WARNINGS[@]} point(s) a regarder :"
  for w in "${WARNINGS[@]}"; do echo "    ${YEL}-${R} $w"; done
fi
echo "${B}${CYA}$(line =)${R}"
log "Termine en ${TOT}s, ${#WARNINGS[@]} avertissement(s)"

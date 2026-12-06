#!/bin/bash
# ============================================
# DEPLOIEMENT VPS AUTOMATIQUE - COINBASE BOT
# Usage: curl -sSL https://raw.githubusercontent.com/<TON_USER>/<TON_REPO>/main/deploy-vps.sh | bash
# Ou sur le VPS: bash deploy-vps.sh
# ============================================

set -e

REPO_URL="https://github.com/<TON_USER>/<TON_REPO>.git"  # ⚠️ MODIFIE CETTE LIGNE
BRANCH="main"
APP_DIR="/opt/trading-bot"
SERVICE_NAME="coinbase-bot"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log() { echo -e "${GREEN}[$(date '+%H:%M:%S')]${NC} $1"; }
warn() { echo -e "${YELLOW}[$(date '+%H:%M:%S')] WARNING:${NC} $1"; }
err() { echo -e "${RED}[$(date '+%H:%M:%S')] ERROR:${NC} $1"; exit 1; }

# Check root
[[ $EUID -eq 0 ]] || err "Lance en root: sudo bash deploy-vps.sh"

log "🚀 Déploiement Coinbase Bot sur VPS"

# 1. Install Docker + Docker Compose
log "📦 Installation Docker..."
apt-get update -qq
apt-get install -y -qq ca-certificates curl gnupg lsb-release git >/dev/null 2>&1

install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
chmod a+r /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" > /etc/apt/sources.list.d/docker.list
apt-get update -qq
apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-compose-plugin >/dev/null 2>&1

# 2. Clone repo
log "📥 Clone repository..."
rm -rf "$APP_DIR"
git clone --branch "$BRANCH" --depth 1 "$REPO_URL" "$APP_DIR"
cd "$APP_DIR/trading-bot"

# 3. Check .env exists
if [[ ! -f .env ]]; then
    warn "⚠️  Fichier .env manquant ! Création depuis .env.example..."
    cp .env.example .env 2>/dev/null || {
        cat > .env << 'EOF'
# COINBASE ADVANCED TRADE API
COINBASE_API_KEY=organizations/xxxx/apiKeys/xxxx
COINBASE_API_SECRET="-----BEGIN EC PRIVATE KEY-----\nxxxx\n-----END EC PRIVATE KEY-----\n"
COINBASE_PASSPHRASE=

# TRADING CONFIG
PAPER_TRADING=false
INITIAL_BALANCE=20
MAX_POSITIONS=2
RISK_PER_TRADE=3
TRAILING_STOP_PCT=1.5
TAKE_PROFIT_PERCENT=5.0
STOP_LOSS_PERCENT=2.5
RSI_OVERSOLD=25
RSI_OVERBOUGHT=75

# SYMBOLS (comma separated)
SYMBOLS=BTC/USDC,ADA/USDC,ALGO/USDC,ATOM/USDC,DOT/USDC,HBAR/USDC,NEAR/USDC,SOL/USDC,AVAX/USDC,POL/USDC
EOF
        warn "🔴 MODIFIE .env AVEC TES VRAIES CLÉS API AVANT DE LANCER !"
        warn "   nano $APP_DIR/trading-bot/.env"
    }
fi

# 4. Create logs dir
mkdir -p logs

# 5. Build & Start
log "🔨 Build Docker image..."
docker compose build --no-cache

log "🚀 Démarrage container..."
docker compose up -d

# 6. Setup auto-start on boot (systemd)
log "⚙️  Configuration auto-démarrage..."
cat > /etc/systemd/system/$SERVICE_NAME.service << EOF
[Unit]
Description=Coinbase Trading Bot
Requires=docker.service
After=docker.service network-online.target

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=$APP_DIR/trading-bot
ExecStart=/usr/bin/docker compose up -d
ExecStop=/usr/bin/docker compose down
TimeoutStartSec=0

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable $SERVICE_NAME >/dev/null 2>&1

# 7. Show status
sleep 5
log "✅ Déploiement terminé !"
echo
docker compose ps
echo
log "📊 Dashboard: http://$(curl -s ifconfig.me):3000"
log "📋 Logs: docker compose logs -f"
log "🔄 Restart: systemctl restart $SERVICE_NAME"
log "🛑 Stop: systemctl stop $SERVICE_NAME"
echo
warn "⚠️  N'OUBLIE PAS : Édite .env avec tes vraies clés API !"
warn "   nano $APP_DIR/trading-bot/.env"
warn "   Puis: systemctl restart $SERVICE_NAME"
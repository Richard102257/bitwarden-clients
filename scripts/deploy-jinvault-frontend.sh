#!/usr/bin/env bash

# Build and deploy the self-hosted JinVault web vault from macOS to the Linux
# VP server. The backend binary and all server credentials are intentionally
# outside the scope of this script.

set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd -- "$SCRIPT_DIR/.." && pwd)"

SSH_HOST="${JINVAULT_SSH_HOST:-vp}"
SSH_JUMP="${JINVAULT_SSH_JUMP:-yiqifa}"
REMOTE_DIR="${JINVAULT_WEB_DIR:-/opt/jinvault/web-vault}"
BUILD_DIR="${JINVAULT_BUILD_DIR:-dist/apps/web/oss-selfhost}"

usage() {
  cat <<'EOF'
Usage:
  scripts/deploy-jinvault-frontend.sh "commit message"

Environment overrides:
  JINVAULT_SSH_HOST   SSH alias for the Linux server (default: vp)
  JINVAULT_SSH_JUMP   SSH jump-host alias (default: yiqifa; empty disables -J)
  JINVAULT_WEB_DIR     Remote web-vault directory (default: /opt/jinvault/web-vault)
  JINVAULT_BUILD_DIR   Local build directory (default: dist/apps/web/oss-selfhost)

The script stages only apps/web, libs, bitwarden_license, and this deployment
script. It refuses to
stage common credential/environment files. Review the staged diff before using
this in a production repository.
EOF
}

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
  usage
  exit 0
fi

COMMIT_MESSAGE="${1:-}"

if [[ ! -f "$REPO_ROOT/.nvmrc" ]]; then
  echo "未找到 .nvmrc，无法确认 Node.js 版本。" >&2
  exit 1
fi

required_node_major="$(sed -E 's/^v//' "$REPO_ROOT/.nvmrc" | tr -d '[:space:]' | cut -d. -f1)"
actual_node_major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || true)"
if [[ -z "$actual_node_major" || "$actual_node_major" -lt "$required_node_major" ]]; then
  echo "当前 Node.js 版本过低：需要 v${required_node_major}+，当前为 $(node --version 2>/dev/null || echo 未安装)。" >&2
  echo "请先在 macOS 执行：nvm install && nvm use，或切换到 .nvmrc 指定版本。" >&2
  exit 1
fi

command -v git >/dev/null || { echo "未找到 git。" >&2; exit 1; }
command -v node >/dev/null || { echo "未找到 node。" >&2; exit 1; }
command -v rsync >/dev/null || { echo "未找到 rsync。" >&2; exit 1; }
command -v ssh >/dev/null || { echo "未找到 ssh。" >&2; exit 1; }

cd "$REPO_ROOT"

current_branch="$(git branch --show-current)"
if [[ "$current_branch" != "master" ]]; then
  echo "当前分支是 '$current_branch'，脚本只允许发布 master。" >&2
  exit 1
fi

if [[ -n "$(git diff --name-only --cached)" ]]; then
  echo "暂存区已有内容。请先清空暂存区或确认后再运行，避免脚本混入其他提交。" >&2
  git diff --cached --name-status
  exit 1
fi

echo "[1/5] 编译前端（macOS -> Linux 可直接部署的静态文件）..."
npx nx build web --configuration=oss-selfhost --skip-nx-cache

if [[ ! -f "$BUILD_DIR/index.html" ]]; then
  echo "构建完成但未找到 $BUILD_DIR/index.html。" >&2
  echo "如产物目录不同，请设置 JINVAULT_BUILD_DIR。" >&2
  exit 1
fi

changed_files="$(git status --short -- apps/web libs bitwarden_license scripts/deploy-jinvault-frontend.sh)"
if [[ -n "$changed_files" ]]; then
  if [[ -z "$COMMIT_MESSAGE" ]]; then
    echo "检测到未提交的前端改动，请将提交说明作为第一个参数传入：" >&2
    echo "  scripts/deploy-jinvault-frontend.sh \"feat(web): update search UI\"" >&2
    echo "$changed_files" >&2
    exit 1
  fi

  echo "[2/5] 暂存前端代码并检查敏感文件..."
  git add apps/web libs bitwarden_license scripts/deploy-jinvault-frontend.sh

  sensitive_files="$(git diff --cached --name-only | grep -E '(^|/)(\.env($|\.)|credentials?/|.*(password|secret|token|admin-token|smtp).*)' || true)"
  if [[ -n "$sensitive_files" ]]; then
    echo "暂存内容疑似包含凭据，已停止，不会推送：" >&2
    echo "$sensitive_files" >&2
    git reset --quiet
    exit 1
  fi

  git diff --cached --stat
  git commit -m "$COMMIT_MESSAGE"
else
  echo "[2/5] 没有检测到需要提交的前端代码改动。"
fi

echo "[3/5] 推送 master 到 origin..."
git push origin master

ssh_args=()
if [[ -n "$SSH_JUMP" ]]; then
  ssh_args+=("-J" "$SSH_JUMP")
fi

remote_dir_q="$(printf '%q' "$REMOTE_DIR")"
echo "[4/5] 检查服务器连接并上传前端到 $SSH_HOST:$REMOTE_DIR ..."
ssh "${ssh_args[@]}" "$SSH_HOST" "test -d /opt/jinvault || { echo '远端不存在 /opt/jinvault，请先确认部署目录。' >&2; exit 1; }"
remote_tmp="$(ssh "${ssh_args[@]}" "$SSH_HOST" 'mktemp -d /tmp/jinvault-web-vault.XXXXXX')"

cleanup_remote() {
  if [[ -n "${remote_tmp:-}" ]]; then
    ssh "${ssh_args[@]}" "$SSH_HOST" "rm -rf $(printf '%q' "$remote_tmp")" >/dev/null 2>&1 || true
  fi
}
trap cleanup_remote EXIT

rsync -az --delete "-e" "ssh ${ssh_args[*]}" "$BUILD_DIR/" "$SSH_HOST:$remote_tmp/"

timestamp="$(date +%Y%m%d%H%M%S)"
ssh "${ssh_args[@]}" "$SSH_HOST" \
  "set -eu
   remote_dir=$remote_dir_q
   remote_tmp=$(printf '%q' "$remote_tmp")
   timestamp=$(printf '%q' "$timestamp")
   had_old=0
   if sudo test -d \"\$remote_dir\"; then
     sudo mv \"\$remote_dir\" \"\$remote_dir.backup.\$timestamp\"
     had_old=1
   fi
   sudo install -d -m 0755 \"\$remote_dir\"
   sudo rsync -a --delete \"\$remote_tmp/\" \"\$remote_dir/\"
   if ! sudo nginx -t; then
     sudo mv \"\$remote_dir\" \"\$remote_dir.failed.\$timestamp\"
     if [ \"\$had_old\" -eq 1 ]; then
       sudo mv \"\$remote_dir.backup.\$timestamp\" \"\$remote_dir\"
     else
       sudo install -d -m 0755 \"\$remote_dir\"
     fi
     echo 'Nginx 配置检查失败，已恢复旧前端。' >&2
     exit 1
   fi
   sudo systemctl reload nginx
   echo \"旧前端备份：\$remote_dir.backup.\$timestamp\"
   echo '前端部署完成；后端未重启。'"

echo "[5/5] 完成。请在 macOS 浏览器使用 Command+Shift+R 强制刷新。"

#!/bin/sh
# 把门户发布到服务器。在本机构建，传上去装依赖、换新版本；起不来就自动退回上一版。
# 用法：ISLAND_SSH="ssh -i 密钥文件 用户@服务器" ./deploy/deploy.sh
set -eu
cd "$(dirname "$0")/.."
: "${ISLAND_SSH:?请先设置 ISLAND_SSH，例如 ssh -i 密钥文件 用户@服务器}"
DIR=/opt/smart-island
[ -z "$(git status --porcelain)" ] || { echo "还有没提交的改动，先提交再发布"; exit 1; }

npm run build
T=$(mktemp -d); trap 'rm -rf "${T:?}"' EXIT
git archive -o "$T/app.tar" HEAD
# .next 和同步出来的数独不在 git 里，补进去；缓存不用传
COPYFILE_DISABLE=1 tar --no-xattrs --exclude '.next/cache' --exclude '.next/dev' -rf "$T/app.tar" portal/.next portal/public/play calligraphy/.next
gzip "$T/app.tar"
# shellcheck disable=SC2086
$ISLAND_SSH "cat > $DIR/app.tar.gz" < "$T/app.tar.gz"
# shellcheck disable=SC2086
$ISLAND_SSH "DIR=$DIR VERSION=$(git rev-parse --short HEAD) sh -s" <<'REMOTE'
set -eu
cd "$DIR"
rm -rf "$DIR/app.new"; mkdir "$DIR/app.new"; tar -xzf app.tar.gz -C app.new; rm app.tar.gz
docker build -q -t "smart-island:$VERSION" --build-arg NPM_REGISTRY=https://mirrors.tencentyun.com/npm -f app.new/deploy/Dockerfile app.new
OLD=$(docker image inspect -f '{{.Id}}' smart-island:latest 2>/dev/null || true)
docker tag "smart-island:$VERSION" smart-island:latest
mkdir -p deploy storage; cp app.new/deploy/compose.yml deploy/compose.yml; rm -rf "$DIR/app.new"
if docker compose -f deploy/compose.yml up -d --wait --wait-timeout 90; then echo "已发布 $VERSION"; exit 0; fi
docker compose -f deploy/compose.yml logs --tail 40
if [ -n "$OLD" ]; then docker tag "$OLD" smart-island:latest; docker compose -f deploy/compose.yml up -d --wait; echo "新版本起不来，已退回上一版"; fi
exit 1
REMOTE

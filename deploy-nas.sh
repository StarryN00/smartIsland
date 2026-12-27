#!/bin/sh
# 把聪明岛发布到 NAS 的 Web Station 目录。改完代码后重新运行一次即可更新。
# 只上传网页文件，不碰 NAS 上的其他内容；孩子的进度存在浏览器里，不受影响。
set -eu
cd "$(dirname "$0")"
NAS="starryn@192.168.3.99"
DIR="/volume1/web/island"

# COPYFILE_DISABLE：不带上 Mac 的 ._ 隐藏文件
COPYFILE_DISABLE=1 tar --no-xattrs -cf - css core games audio shared |
  ssh -o BatchMode=yes "$NAS" "mkdir -p '$DIR' && tar -xf - -C '$DIR' && find '$DIR' -name '@eaDir' -prune -o -type d -exec chmod 755 {} + && find '$DIR' -name '@eaDir' -prune -o -type f -exec chmod 644 {} +"
# 首页最后上传，并给脚本和样式加上版本号，避免平板继续用旧缓存
V=$(date +%Y%m%d%H%M%S)
sed -E "s/(src|href)=\"([^\"]+\.(js|css))\"/\1=\"\2?v=$V\"/" index.html |
  ssh -o BatchMode=yes "$NAS" "cat > '$DIR/index.html' && chmod 644 '$DIR/index.html'"
echo "已发布：http://192.168.3.99/island/"

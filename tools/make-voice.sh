#!/bin/sh
# 给游戏台词录音（需要联网）。台词会发给微软在线语音服务，里面没有孩子的任何信息。
# 用法：./tools/make-voice.sh            默认「晓伊」
#       ./tools/make-voice.sh zh-CN-XiaoxiaoNeural   换成更温柔的「晓晓」
# 连击播报固定用「云健」，在 make_voice.py 里改
set -eu
cd "$(dirname "$0")"
exec uv run --no-project --with edge-tts python make_voice.py "$@"

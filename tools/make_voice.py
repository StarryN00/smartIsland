"""把 tools/list-lines.js 列出的台词合成语音，写入 audio/。已经录过的会跳过。"""
import asyncio, hashlib, json, pathlib, subprocess, sys
import edge_tts

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'audio'
VOICE = sys.argv[1] if len(sys.argv) > 1 else 'zh-CN-XiaoyiNeural'  # 晓伊：活泼的女声
RATE = '-8%'  # 比平时说话慢一点，孩子听得清
SHOUT = ('zh-CN-YunjianNeural', '+5%')  # 连击播报：云健，像赛事解说的男声


async def record(text, gate, voice, rate):
    # 文件名由声音和台词算出：换了声音或改了台词，浏览器不会误用旧缓存
    name = hashlib.sha1(f'{voice}|{rate}|{text}'.encode()).hexdigest()[:12] + '.mp3'
    path = OUT / name
    async with gate:
        for attempt in range(4):
            if path.exists():
                break
            tmp = path.with_suffix('.part')
            try:
                await asyncio.wait_for(edge_tts.Communicate(text, voice, rate=rate).save(str(tmp)), 30)
                tmp.rename(path)
            except Exception as e:
                tmp.unlink(missing_ok=True)
                if attempt == 3:
                    raise RuntimeError(f'录制失败：{text}（{e}）') from e
                await asyncio.sleep(2 * (attempt + 1))
    return text, name


async def main():
    data = json.loads(subprocess.check_output(['node', str(ROOT / 'tools/list-lines.js')]))
    OUT.mkdir(exist_ok=True)
    gate = asyncio.Semaphore(6)
    pack = dict(await asyncio.gather(
        *(record(t, gate, VOICE, RATE) for t in data['lines']),
        *(record(t, gate, *SHOUT) for t in data['shouts'])))
    body = json.dumps(pack, ensure_ascii=False, indent=0)
    (OUT / 'pack.js').write_text(
        '/* 由 tools/make-voice.sh 生成，不要手改。台词 → 录音文件 */\n'
        'window.Island = window.Island || {};\nwindow.Island.voicePack = ' + body + ';\n', encoding='utf-8')
    unused = [p for p in OUT.glob('*.mp3') if p.name not in set(pack.values())]
    for p in unused:
        p.unlink()
    size = sum(p.stat().st_size for p in OUT.glob('*.mp3')) / 1e6
    print(f'{VOICE}：共 {len(pack)} 句，{size:.1f} MB，清理旧录音 {len(unused)} 个')

asyncio.run(main())

// 每句台词都要有录音，录音文件都要在
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const { lines, shouts, pack } = require('../tools/list-lines.js')();

test('台词都录过音', () => {
  assert.ok(lines.length > 200);
  assert.equal(shouts.length, 5);
  const missing = [...lines, ...shouts].filter(l => !pack[l] || !fs.existsSync(path.join(__dirname, '../audio', pack[l])));
  assert.deepEqual(missing, [], '缺录音，请运行 tools/make-voice.sh');
});

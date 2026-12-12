// 실행: node tests/voice-slots.cjs (목소리 목록, 설정 창의 네 칸 저장·바꿔 끼우기)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync('lib/dolive.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
let saved = {};
const localStorage = { getItem: (k) => saved[k] ?? null, setItem: (k, v) => { saved[k] = v; } };
const context = { exports: {}, localStorage, require };
vm.runInNewContext(code, context);
const D = context.exports;
const plain = (x) => JSON.parse(JSON.stringify(x));
const FIRST = ['F2', 'F1', 'M1', 'demon'];

// 구글 목소리 30개 + 마왕. id·이름이 겹치지 않고, 서버 목소리는 모델 파일이 있는 셋만 쓴다
assert.equal(D.VOICES.length, 31);
assert.equal(new Set(D.VOICES.map((v) => v.id)).size, 31);
assert.equal(new Set(D.VOICES.map((v) => v.name)).size, 31);
assert.equal(new Set(D.VOICES.map((v) => v.cloud)).size, 30);
assert.equal(D.VOICES.filter((v) => v.woman).length, 14);
for (const v of D.VOICES) {
  assert.ok(v.trait && v.cloud, v.id);
  assert.ok((v.woman ? ['F1', 'F2'] : ['M1']).includes(v.base), v.id);
}
assert.deepEqual(plain(D.VOICES.slice(0, 4).map((v) => [v.id, v.name])), [['F2', '서연'], ['F1', '하은'], ['M1', '민준'], ['demon', '마왕']]);

// 예전에 저장한 설정(네 칸이 없음)도 고른 목소리 그대로 이어진다
saved = { 'dolive-tts': '{"mode":"always","voice":"demon"}' };
assert.deepEqual(plain(D.savedTts()), { mode: 'always', voice: 'demon', slots: FIRST });
for (const bad of [undefined, 'null', '깨진 글', '{"voice":"없음","slots":["F2"]}']) {
  saved = bad === undefined ? {} : { 'dolive-tts': bad };
  assert.deepEqual(plain(D.savedTts()), { mode: 'slash', voice: 'F2', slots: FIRST }, String(bad));
}

// 바꿔 끼우기: 새 목소리는 그 칸에 들어가고, 다른 칸에 있던 목소리면 자리를 바꾼다
assert.deepEqual(plain(D.swapSlot(FIRST, 1, 'Puck')), ['F2', 'Puck', 'M1', 'demon']);
assert.deepEqual(plain(D.swapSlot(FIRST, 0, 'demon')), ['demon', 'F1', 'M1', 'F2']);
assert.deepEqual(plain(D.swapSlot(FIRST, 2, 'M1')), FIRST);

// 저장했다 다시 읽어도 같다. 겹치거나 모르는 칸은 처음 넷으로, 고른 목소리는 늘 네 칸 안에 있다
D.saveTts({ mode: 'slash', voice: 'Puck', slots: ['F2', 'Puck', 'M1', 'demon'] });
assert.deepEqual(plain(D.savedTts()), { mode: 'slash', voice: 'Puck', slots: ['F2', 'Puck', 'M1', 'demon'] });
assert.deepEqual(plain(D.slotsOf(['F2', 'F2', 'M1', 'demon'], 'F2')), FIRST);
assert.deepEqual(plain(D.slotsOf(['F2', '없음', 'M1', 'demon'], 'M1')), FIRST);
assert.deepEqual(plain(D.slotsOf(FIRST, 'Zephyr')), ['Zephyr', 'F1', 'M1', 'demon']);

console.log('voice-slots: ok');

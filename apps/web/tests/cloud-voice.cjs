const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync('lib/cloudVoiceCore.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const context = { exports: {}, DataView, Float32Array, Uint8Array };
vm.runInNewContext(code, context);
const C = context.exports;
const at = (iso) => Date.parse(iso);

// 목소리마다 구글 목소리가 정해져 있고, 마왕은 민준과 같은 구글 목소리를 쓴다
{
  const source = fs.readFileSync('lib/dolive.ts', 'utf8');
  const cloudOf = (id) => source.match(new RegExp(`id: "${id}"[^}]*cloud: "(\\w+)"`))?.[1];
  assert.equal(cloudOf('F2'), 'Kore');
  assert.equal(cloudOf('F1'), 'Leda');
  assert.equal(cloudOf('M1'), 'Charon');
  assert.equal(cloudOf('demon'), cloudOf('M1'));
}

// 이모지는 빼고 보낸다. 글자가 두 자 이하면 구글로 보내지 않는다
assert.equal(C.cloudText('와 진짜 대박이다 😂👍'), '와 진짜 대박이다');
assert.equal(C.cloudText('  안녕   하세요  '), '안녕 하세요');
assert.equal(C.cloudText('😂👍'), '');
for (const short of ['', '네', '응.', 'ㅎㅎ', 'ㅋㅋ!', '넵', '!!!', '5']) assert.equal(C.tooShort(short), true, short);
for (const long of ['안녕하세요', 'ㅋㅋㅋ', 'OK 감사합니다', '3시 30분']) assert.equal(C.tooShort(long), false, long);

// 요청: 도쿄에서 쓰는 한국어 Chirp 3: HD 목소리, 방에 내보내는 것과 같은 샘플 수. 빠르기는 1이 아닐 때만 적는다
{
  const plain = C.cloudBody('안녕하세요', 'Kore', 44100, 1);
  assert.equal(plain.voice.name, 'ko-KR-Chirp3-HD-Kore');
  assert.equal(plain.voice.languageCode, 'ko-KR');
  assert.equal(plain.audioConfig.audioEncoding, 'LINEAR16');
  assert.equal(plain.audioConfig.sampleRateHertz, 44100);
  assert.equal('speakingRate' in plain.audioConfig, false);
  // 마왕: 말 빠르기 0.88 을 높낮이 0.72 로 나눈 값으로 빨리 읽힌 뒤 서버에서 늘인다
  assert.equal(C.cloudBody('안녕하세요', 'Charon', 44100, 0.88 / 0.72).audioConfig.speakingRate, 1.222);
}

// 기다리는 시간은 글이 길수록 늘고 6초를 넘지 않는다
assert.equal(C.cloudWait(0), 1500);
assert.equal(C.cloudWait(20), 1900);
assert.equal(C.cloudWait(1000), 6000);

// 한 달 글자 수: 달이 바뀌면 0부터, 상한을 넘기 전에 멈춘다
{
  const dec = at('2026-12-11T03:00:00Z');
  const jan = at('2027-01-01T00:00:00Z');
  assert.equal(C.monthKey(dec), '2026-12');
  let u = C.readUsage(undefined, dec);
  assert.deepEqual({ ...u }, { month: '2026-12', chars: 0 });
  u = C.addUsage(u, dec, 40);
  u = C.addUsage(u, dec, 60);
  assert.equal(u.chars, 100);
  assert.equal(C.addUsage(u, jan, 7).chars, 7);
  assert.equal(C.addUsage(u, jan, 7).month, '2027-01');
  assert.equal(C.overCap({ month: '2026-12', chars: C.CLOUD_CAP - 10 }, dec, 10), false);
  assert.equal(C.overCap({ month: '2026-12', chars: C.CLOUD_CAP - 10 }, dec, 11), true);
  assert.equal(C.overCap({ month: '2026-12', chars: C.CLOUD_CAP }, jan, 11), false);
  // 저장된 파일: 같은 달이면 이어 세고, 지난달 것이거나 깨졌으면 0부터
  assert.equal(C.readUsage('{"month":"2026-12","chars":1234}', dec).chars, 1234);
  assert.equal(C.readUsage('{"month":"2026-11","chars":1234}', dec).chars, 0);
  assert.equal(C.readUsage('{"month":"2026-12","chars":-5}', dec).chars, 0);
  assert.equal(C.readUsage('깨진 파일', dec).chars, 0);
  assert.ok(C.CLOUD_CAP < 1_000_000);
}

// 연달아 세 번 실패하면 1분 쉬고, 한 번 성공하면 처음부터 센다
{
  let b = { fails: 0, until: 0 };
  b = C.noteCloud(b, false, 1000);
  b = C.noteCloud(b, false, 2000);
  assert.equal(C.cloudResting(b, 2000), false);
  b = C.noteCloud(b, true, 3000);
  b = C.noteCloud(b, false, 4000);
  b = C.noteCloud(b, false, 5000);
  assert.equal(C.cloudResting(b, 5000), false);
  b = C.noteCloud(b, false, 6000);
  assert.equal(C.cloudResting(b, 6000), true);
  assert.equal(C.cloudResting(b, 6000 + C.BREAK_FOR - 1), true);
  assert.equal(C.cloudResting(b, 6000 + C.BREAK_FOR), false);
}

// 구글이 준 WAV 읽기: 머리말 뒤에 다른 조각이 끼어 있어도 data 를 찾는다. 샘플 수나 형식이 다르면 읽지 않는다
{
  const wav = (rate, samples, extra = 0) => {
    const data = Buffer.alloc(samples.length * 2);
    samples.forEach((s, i) => data.writeInt16LE(s, i * 2));
    const fmt = Buffer.alloc(24);
    fmt.write('fmt ', 0); fmt.writeUInt32LE(16, 4); fmt.writeUInt16LE(1, 8); fmt.writeUInt16LE(1, 10);
    fmt.writeUInt32LE(rate, 12); fmt.writeUInt32LE(rate * 2, 16); fmt.writeUInt16LE(2, 20); fmt.writeUInt16LE(16, 22);
    const list = extra ? Buffer.concat([Buffer.from('LIST'), Buffer.from([extra, 0, 0, 0]), Buffer.alloc(extra + (extra & 1))]) : Buffer.alloc(0);
    const head = Buffer.alloc(8); head.write('data', 0); head.writeUInt32LE(data.length, 4);
    const body = Buffer.concat([Buffer.from('WAVE'), fmt, list, head, data]);
    const riff = Buffer.alloc(8); riff.write('RIFF', 0); riff.writeUInt32LE(body.length, 4);
    return new Uint8Array(Buffer.concat([riff, body]));
  };
  const got = C.wavToFloat(wav(44100, [0, 16384, -32768]), 44100);
  assert.deepEqual([...got], [0, 0.5, -1]);
  assert.deepEqual([...C.wavToFloat(wav(44100, [0, 16384, -32768], 5), 44100)], [0, 0.5, -1]);
  assert.equal(C.wavToFloat(wav(24000, [0, 1]), 44100), undefined);
  assert.equal(C.wavToFloat(new Uint8Array(10), 44100), undefined);
  assert.equal(C.wavToFloat(new Uint8Array(Buffer.from('이건 소리 파일이 아닙니다. 그냥 긴 글입니다. 머리말이 없습니다.')), 44100), undefined);
}

// 말소리가 있는지: 무음이거나 딸깍 소리 하나뿐이면 없다고 본다 ("네" 를 보냈을 때 구글이 주는 무음)
{
  const rate = 1000;
  const quiet = new Float32Array(500).fill(0.01);
  assert.equal(C.hasSpeech(quiet, rate), false);
  const click = new Float32Array(500); click[200] = 0.9;
  assert.equal(C.hasSpeech(click, rate), false);
  const speech = new Float32Array(500); for (let i = 100; i < 400; i++) speech[i] = i % 2 ? 0.4 : -0.4;
  assert.equal(C.hasSpeech(speech, rate), true);
}

// 구글이 안 되면 서버 목소리로 읽는다: 구글 쪽은 실패를 던지지 않고 undefined 로 돌려주고, 읽는 쪽이 그때 Supertonic 을 부른다
{
  const cloud = fs.readFileSync('lib/cloudVoice.ts', 'utf8');
  assert.match(cloud, /process\.env\.GOOGLE_TTS_API_KEY/);
  assert.match(cloud, /if \(!key\) return undefined;/);
  assert.match(cloud, /asia-northeast1-texttospeech\.googleapis\.com/);
  assert.doesNotMatch(cloud, /console\.\w+\([^)]*\bkey\b/); // 키를 기록에 남기지 않는다
  const voice = fs.readFileSync('lib/voice.ts', 'utf8');
  assert.match(voice, /cloud \?\?\s*\(\s*await tts\.call\(/);
}

console.log('cloud-voice: ok');

// 구글 목소리(Google Cloud TTS, Chirp 3: HD) 쪽의 셈과 판단. 파일과 네트워크는 lib/cloudVoice.ts 가 맡는다.
// 여기는 순수 함수만 둔다 (tests/cloud-voice.cjs 가 그대로 불러 시험한다. lib/statusCore.ts 와 같은 방법)

// 한 달에 구글로 보낼 글자 수 상한. 무료 구간이 한 달 100만 자라 그 전에 멈추고 서버 목소리(Supertonic)로 읽는다.
// 넘겨도 방송은 그대로 되고 목소리만 예전 것으로 바뀐다
export const CLOUD_CAP = 900_000;

// 연달아 이만큼 실패하면 잠시 구글을 부르지 않는다 (구글이나 인터넷이 막혔을 때 줄마다 기다리지 않게)
export const BREAK_AFTER = 3;
export const BREAK_FOR = 60_000;

export type Usage = { month: string; chars: number };
export type Breaker = { fails: number; until: number };

// 달은 세계 표준시로 나눈다. 구글의 달 경계와 몇 시간 어긋날 수 있어 상한을 10만 자 낮게 잡았다
export const monthKey = (now: number) => new Date(now).toISOString().slice(0, 7);

export function readUsage(text: string | undefined, now: number): Usage {
  const empty = { month: monthKey(now), chars: 0 };
  if (!text) return empty;
  try {
    const u = JSON.parse(text) as Partial<Usage>;
    return u.month === empty.month && Number.isFinite(u.chars) && u.chars! >= 0 ? { month: empty.month, chars: Math.floor(u.chars!) } : empty;
  } catch {
    return empty;
  }
}

// 달이 바뀌었으면 0부터 다시 센다
export function addUsage(u: Usage, now: number, chars: number): Usage {
  const month = monthKey(now);
  return { month, chars: (u.month === month ? u.chars : 0) + chars };
}
export const overCap = (u: Usage, now: number, chars: number) => (u.month === monthKey(now) ? u.chars : 0) + chars > CLOUD_CAP;

export function noteCloud(b: Breaker, ok: boolean, now: number): Breaker {
  if (ok) return { fails: 0, until: 0 };
  const fails = b.fails + 1;
  return fails >= BREAK_AFTER ? { fails: 0, until: now + BREAK_FOR } : { fails, until: b.until };
}
export const cloudResting = (b: Breaker, now: number) => now < b.until;

// 구글에 보낼 글. 이모지는 뺀다 (그대로 두면 "기쁨의 눈물" 처럼 이름을 읽는다. 서버 목소리도 이모지를 빼고 읽는다. 범위는 lib/supertonic.js 와 같다)
const EMOJI = /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F700}-\u{1F77F}\u{1F780}-\u{1F7FF}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1F1E6}-\u{1F1FF}]+/gu;
export const cloudText = (text: string) => text.replace(EMOJI, "").replace(/\s+/g, " ").trim();

// 글자·숫자가 두 자 이하인 글("네", "응", "ㅎㅎ")은 구글이 소리 없이 돌려줄 때가 많아 처음부터 서버 목소리로 읽는다
// (2026-12-11 재 봄: "네" 는 네 번 중 세 번, "응" 은 세 번 모두 무음. 쉼표·말줄임표를 붙여도 들쭉날쭉했다)
export const tooShort = (text: string) => (text.match(/[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9]/g)?.length ?? 0) <= 2;

// 기다리는 시간. 짧은 줄은 0.5~1초면 오고 긴 줄일수록 더 걸린다 (120자 한 문장이 1.5초쯤). 넘으면 서버 목소리로 넘어간다
export const cloudWait = (chars: number) => Math.min(6000, 1500 + 20 * chars);

// 구글에 보내는 요청. speed 가 1 이면 빠르기를 아예 적지 않는다 (빠르기 조절은 구글 쪽에서 아직 정식 기능이 아니라 꼭 필요한 마왕만 쓴다)
export function cloudBody(text: string, voice: string, rate: number, speed: number) {
  return {
    input: { text },
    voice: { languageCode: "ko-KR", name: `ko-KR-Chirp3-HD-${voice}` },
    audioConfig: { audioEncoding: "LINEAR16", sampleRateHertz: rate, ...(Math.abs(speed - 1) < 0.005 ? {} : { speakingRate: Math.round(speed * 1000) / 1000 }) },
  };
}

// 구글이 준 WAV(16비트 한 채널)에서 소리만 꺼내 -1~1 로. 머리말 길이를 44로 믿지 않고 data 조각을 찾아 읽는다. 읽지 못하면 undefined
export function wavToFloat(bytes: Uint8Array, rate: number): Float32Array | undefined {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
  if (bytes.length < 44 || tag(0) !== "RIFF" || tag(8) !== "WAVE") return undefined;
  let at = 12;
  let fmtOk = false;
  while (at + 8 <= bytes.length) {
    const size = v.getUint32(at + 4, true);
    if (tag(at) === "fmt ") fmtOk = v.getUint16(at + 8, true) === 1 && v.getUint16(at + 10, true) === 1 && v.getUint32(at + 12, true) === rate && v.getUint16(at + 22, true) === 16;
    if (tag(at) === "data") {
      if (!fmtOk) return undefined;
      const n = Math.min(size, bytes.length - at - 8) >> 1;
      const out = new Float32Array(n);
      for (let i = 0; i < n; i++) out[i] = v.getInt16(at + 8 + i * 2, true) / 32768;
      return out;
    }
    at += 8 + size + (size & 1);
  }
  return undefined;
}

// 말소리가 들어 있는지. lib/voice.ts 가 앞뒤 무음을 자를 때 쓰는 크기(0.03)와 같은 기준으로, 0.1초 넘게 이어져야 말로 본다
export function hasSpeech(wav: Float32Array, rate: number) {
  let first = -1;
  let last = -1;
  for (let i = 0; i < wav.length; i++) {
    if (Math.abs(wav[i]) > 0.03) {
      if (first < 0) first = i;
      last = i;
    }
  }
  return first >= 0 && last - first > rate * 0.1;
}

import { readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { addUsage, cloudBody, cloudResting, cloudText, cloudWait, hasSpeech, noteCloud, overCap, readUsage, tooShort, wavToFloat, type Breaker, type Usage } from "@/lib/cloudVoiceCore";

// 구글 목소리: "/글" 을 Google Cloud Text-to-Speech(Chirp 3: HD, 도쿄)에 보내 소리를 받아 온다.
// 서버 CPU로 목소리를 만들면 그동안 통화 서버가 밀려 보는 사람 화면이 끊겨서(2026-12), 만드는 일을 구글에 맡겼다.
// 키(GOOGLE_TTS_API_KEY)가 없거나, 구글이 늦거나 실패하거나, 이번 달 상한을 넘으면 undefined 를 돌려주고
// lib/voice.ts 가 예전처럼 서버 목소리(Supertonic)로 읽는다. 그래서 구글이 막혀도 글 읽기는 멈추지 않는다.
// 글은 구글로 나간다 (구글은 글과 소리를 남기지 않는다고 밝힌다). 소리는 여기서도 어디에도 저장하지 않는다.
const URL = "https://asia-northeast1-texttospeech.googleapis.com/v1/text:synthesize"; // 서버가 도쿄에 있어 도쿄 주소로
// 이번 달 구글로 보낸 글자 수 (서버가 쓴다. 상한은 lib/cloudVoiceCore.ts 의 CLOUD_CAP). 지우면 0부터 다시 센다
const USAGE = path.join(process.cwd(), "..", "..", "server", "config", "tts-usage.json");

type State = { usage?: Usage; breaker: Breaker; saving?: ReturnType<typeof setTimeout>; warned: Set<string> };
// 개발 중 코드를 고쳐 다시 읽혀도 세던 숫자를 잃지 않게 globalThis 에 둔다 (lib/voice.ts 와 같은 방법)
const g = globalThis as unknown as { doliveCloudVoice?: State };
const state: State = (g.doliveCloudVoice ??= { breaker: { fails: 0, until: 0 }, warned: new Set() });

function warnOnce(key: string, message: string) {
  if (state.warned.has(key)) return;
  state.warned.add(key);
  console.warn(`[voice] ${message}`);
}

function usage(now: number) {
  if (!state.usage) {
    let text: string | undefined;
    try { text = readFileSync(USAGE, "utf8"); } catch {}
    state.usage = readUsage(text, now);
  }
  return state.usage;
}

// 글자 수는 5초에 한 번만 파일에 적는다 (줄마다 쓰지 않게. 그 사이 서버가 꺼지면 몇 줄 덜 세는 정도)
function count(now: number, chars: number) {
  state.usage = addUsage(usage(now), now, chars);
  state.saving ??= setTimeout(() => {
    state.saving = undefined;
    try {
      const tmp = `${USAGE}.${process.pid}.tmp`;
      writeFileSync(tmp, JSON.stringify(state.usage));
      renameSync(tmp, USAGE); // 쓰다가 꺼져도 반쯤 쓴 파일이 남지 않게
    } catch (e) {
      warnOnce("save", `구글 목소리 글자 수를 저장하지 못했습니다: ${(e as Error).message}`);
    }
  }, 5000);
  state.saving.unref?.();
}

// 글을 구글 목소리로 읽어 -1~1 소리로. rate: 받을 소리의 초당 샘플 수 (방에 내보내는 것과 같게), speed: 말 빠르기 (1 = 구글 기본)
// 구글로 읽지 못하면 undefined (부르는 쪽이 서버 목소리로 읽는다)
export async function cloudSynth(text: string, voice: string, rate: number, speed: number): Promise<Float32Array | undefined> {
  const key = process.env.GOOGLE_TTS_API_KEY?.trim();
  if (!key) return undefined;
  const say = cloudText(text);
  if (tooShort(say)) return undefined;
  const now = Date.now();
  if (cloudResting(state.breaker, now)) return undefined;
  if (overCap(usage(now), now, say.length)) {
    warnOnce(`cap:${usage(now).month}`, `이번 달 구글 목소리 상한에 닿아 서버 목소리로 읽습니다 (${usage(now).chars}자)`);
    return undefined;
  }
  count(now, say.length); // 보내는 순간 센다 (실패해도 구글이 셌을 수 있어 넉넉하게)
  try {
    const res = await fetch(URL, {
      method: "POST",
      headers: { "X-Goog-Api-Key": key, "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(cloudBody(say, voice, rate, speed)),
      cache: "no-store",
      signal: AbortSignal.timeout(cloudWait(say.length)),
    });
    if (!res.ok) throw new Error(`구글 응답 ${res.status}`);
    const { audioContent } = (await res.json()) as { audioContent?: string };
    const wav = audioContent ? wavToFloat(Buffer.from(audioContent, "base64"), rate) : undefined;
    if (!wav) throw new Error("구글이 준 소리를 읽지 못했습니다");
    state.breaker = noteCloud(state.breaker, true, Date.now());
    // 구글이 가끔 소리 없는 파일을 준다 (아주 짧은 글에서 많다). 구글 잘못은 아니라 실패로 세지 않고 이 줄만 서버 목소리로
    return hasSpeech(wav, rate) ? wav : undefined;
  } catch (e) {
    const was = state.breaker;
    state.breaker = noteCloud(was, false, Date.now());
    if (!cloudResting(was, Date.now()) && cloudResting(state.breaker, Date.now())) console.warn(`[voice] 구글 목소리가 연달아 실패해 잠시 서버 목소리로 읽습니다: ${(e as Error).message}`);
    return undefined;
  }
}

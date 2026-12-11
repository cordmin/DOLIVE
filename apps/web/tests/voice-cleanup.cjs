// 실행: node tests/voice-cleanup.cjs (음성 트랙·스레드 정리, 합성 직렬화, 미리듣기 캐시, 다음 글 선행 합성 확인)
const assert = require("node:assert/strict");
const { test, after } = require("node:test");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const rtc = require("@livekit/rtc-node");

after(async () => {
  await rtc.dispose().catch(() => {});
});

function transpile(file) {
  return ts.transpileModule(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
}

function loadVoice(opts = {}) {
  const doliveMod = { exports: {} };
  vm.runInNewContext(transpile("lib/dolive.ts"), { exports: doliveMod.exports, module: doliveMod, require });

  const messages = new Map([["room-a", []]]);
  let participants = opts.participants ?? [{ identity: "user#1" }];
  const calls = [];
  const cloudCalls = []; // 구글 목소리를 부른 기록. opts.cloud 가 없으면 구글이 안 되는 것으로 보고 서버 목소리로 읽는다
  const createdTracks = [];
  const createdSources = [];
  const createdRooms = [];
  const ttsNotes = [];
  const events = [];
  let activeSynth = 0;
  let maxActiveSynth = 0;
  let failNextPreview = opts.failFirstSynth ?? false;

  class MockRoom extends EventEmitter {
    constructor() {
      super();
      this.isConnected = false;
      this.disconnected = false;
      this.attributesHistory = [];
      this.localParticipant = {
        setAttributes: async (attrs) => {
          this.attributesHistory.push({ ...attrs });
        },
        publishTrack: async () => {
          if (opts.failPublish) throw new Error("publish failed");
          return { sid: "TR_voice" };
        },
        unpublishTrack: async (sid, stop) => {
          events.push(`unpublishTrack:${sid}:${stop}`);
        },
      };
      createdRooms.push(this);
    }
    async connect() {
      this.isConnected = true;
    }
    async disconnect() {
      if (!this.isConnected && this.disconnected) return;
      this.isConnected = false;
      if (this.disconnected) return;
      this.disconnected = true;
      events.push("room.disconnect");
      this.emit("disconnected");
    }
  }

  class MockAudioSource {
    constructor(rate, channels) {
      this.sampleRate = rate;
      this.numChannels = channels;
      this.closed = false;
      this.cleared = false;
      this.frames = 0;
      createdSources.push(this);
    }
    clearQueue() {
      this.cleared = true;
    }
    async captureFrame() {
      if (this.closed) throw new Error("AudioSource is closed");
      this.frames++;
      if (opts.frameDelayMs) await new Promise((r) => setTimeout(r, opts.frameDelayMs));
    }
    async waitForPlayout() {
      if (opts.playoutDelayMs) await new Promise((r) => setTimeout(r, opts.playoutDelayMs));
    }
    async close() {
      if (this.closed) return;
      this.closed = true;
      events.push("source.close");
    }
  }

  class MockLocalAudioTrack {
    constructor(name, source) {
      this.name = name;
      this.source = source;
      this.closed = false;
      this.closeCalls = [];
      createdTracks.push(this);
    }
    static createAudioTrack(name, source) {
      return new MockLocalAudioTrack(name, source);
    }
    async close(closeSource = true) {
      this.closeCalls.push(closeSource);
      if (!this.closed) {
        this.closed = true;
        events.push(`track.close:${closeSource}`);
      }
      if (closeSource && this.source) await this.source.close();
    }
  }

  class MockAudioFrame {
    constructor(data, sampleRate, numChannels, samplesPerChannel) {
      this.data = data;
      this.sampleRate = sampleRate;
      this.numChannels = numChannels;
      this.samplesPerChannel = samplesPerChannel;
    }
  }

  class MockTrackPublishOptions {}

  const mockTts = {
    sampleRate: 8000,
    async call(text, lang, style, steps, speed) {
      activeSynth++;
      maxActiveSynth = Math.max(maxActiveSynth, activeSynth);
      try {
        calls.push({ text, lang, steps, speed, at: Date.now() });
        if (opts.synthDelayMs) await new Promise((r) => setTimeout(r, opts.synthDelayMs));
        if (failNextPreview) {
          failNextPreview = false;
          throw new Error("synth error");
        }
        const wav = new Float32Array(2400);
        wav.fill(0.5, 400, 1600);
        return { wav };
      } finally {
        activeSynth--;
      }
    },
  };

  const sandbox = {
    exports: {},
    module: { exports: {} },
    globalThis: {},
    process: { ...process, env: { ...process.env, LIVEKIT_API_KEY: "k", LIVEKIT_API_SECRET: "s" } },
    Buffer,
    Int16Array,
    Float32Array,
    Uint8Array,
    Promise,
    Map,
    Set,
    Math,
    Date,
    setTimeout,
    clearTimeout,
    console,
    require: (name) => {
      if (name === "node:path") return path;
      if (name === "@livekit/rtc-node") {
        return {
          AudioFrame: MockAudioFrame,
          AudioSource: MockAudioSource,
          LocalAudioTrack: MockLocalAudioTrack,
          Room: MockRoom,
          RoomEvent: { Disconnected: "disconnected" },
          TrackPublishOptions: MockTrackPublishOptions,
          TrackSource: { SOURCE_MICROPHONE: 2 },
        };
      }
      if (name === "livekit-server-sdk") {
        return {
          AccessToken: class {
            addGrant() {}
            async toJwt() { return "jwt"; }
          },
        };
      }
      if (name === "@/lib/dolive") return doliveMod.exports;
      if (name === "@/lib/cloudVoice") {
        return {
          cloudSynth: async (text, voice, rate, speed) => {
            cloudCalls.push({ text, voice, rate, speed });
            return opts.cloud ? opts.cloud(text, voice, rate, speed) : undefined;
          },
        };
      }
      if (name === "@/lib/supertonic") {
        return {
          loadTextToSpeech: async () => mockTts,
          loadVoiceStyle: () => ({}),
        };
      }
      if (name === "@/lib/chat") {
        return {
          chatOf: (room) => messages.get(room) ?? [],
          store: { messages },
        };
      }
      if (name === "@/lib/server") {
        return {
          rooms: {
            listParticipants: async () => participants,
          },
        };
      }
      if (name === "@/lib/status") {
        return {
          noteTts: (ms, ok) => ttsNotes.push({ ms, ok }),
        };
      }
      return require(name);
    },
  };
  sandbox.globalThis = sandbox;
  sandbox.module.exports = sandbox.exports;
  vm.runInNewContext(transpile("lib/voice.ts"), sandbox, { filename: "lib/voice.ts" });

  return {
    voice: sandbox.module.exports,
    messages,
    setParticipants: (p) => { participants = p; },
    calls,
    cloudCalls,
    createdTracks,
    createdSources,
    createdRooms,
    ttsNotes,
    events,
    sandbox,
    getMaxActiveSynth: () => maxActiveSynth,
  };
}

test("실제 LocalAudioTrack.close(true)가 AudioSource 와 캡처 스레드를 닫는다", async () => {
  const source = new rtc.AudioSource(44100, 1);
  const track = rtc.LocalAudioTrack.createAudioTrack("voice-test", source);
  assert.equal(source.closed, false);
  await track.close(true);
  assert.equal(source.closed, true);
  if (fs.existsSync("/proc/self/task")) {
    await new Promise((r) => setTimeout(r, 80));
    const names = fs.readdirSync("/proc/self/task").map((tid) => {
      try { return fs.readFileSync(`/proc/self/task/${tid}/comm`, "utf8").trim(); } catch { return ""; }
    });
    assert.equal(names.some((n) => n.includes("AudioSourceCapt")), false);
  }
});

test("방 연결이 끊기면 LocalAudioTrack.close(true) 로 소리와 트랙을 함께 닫고 중복 호출에도 안전하다", async () => {
  const env = loadVoice();
  await env.voice.say("room-a", "안녕.", "F2");
  assert.equal(env.createdTracks.length, 1);
  assert.equal(env.createdSources.length, 1);
  assert.equal(env.createdSources[0].closed, false);

  await env.createdRooms[0].disconnect();
  env.createdRooms[0].emit("disconnected"); // 중복 발생
  await new Promise((r) => setImmediate(r));

  assert.equal(env.createdTracks[0].closed, true);
  assert.deepEqual(env.createdTracks[0].closeCalls, [true]);
  assert.equal(env.createdSources[0].closed, true);
});

test("publishTrack 실패 시에도 트랙과 방 연결을 함께 정리한다", async () => {
  const env = loadVoice({ failPublish: true });
  await assert.rejects(() => env.voice.say("room-a", "안녕.", "F2"), /publish failed/);
  assert.equal(env.createdTracks[0].closed, true);
  assert.deepEqual(env.createdTracks[0].closeCalls, [true]);
  assert.equal(env.createdSources[0].closed, true);
  assert.equal(env.createdRooms[0].disconnected, true);
});

test("say 와 replay 가 동시에 들어와도 ONNX 합성은 한 번에 하나씩만 실행된다", async () => {
  const env = loadVoice({ synthDelayMs: 20 });
  await Promise.all([
    env.voice.say("room-a", "첫째 문장. 둘째 문장.", "F2"),
    env.voice.replay("다시 듣기", "F1"),
    env.voice.replay("또 다시 듣기", "M1"),
  ]);
  assert.equal(env.getMaxActiveSynth(), 1);
  assert.equal(env.calls.length, 4);
});

test("preview 캐시는 같은 목소리를 한 번만 합성하고, 실패 뒤에는 다시 시도한다", async () => {
  const env = loadVoice({ failFirstSynth: true, synthDelayMs: 5 });
  await assert.rejects(() => env.voice.preview("F1"), /synth error/);
  const a = await env.voice.preview("F1");
  const b = await env.voice.preview("F1");
  assert.equal(env.calls.length, 2); // 실패 1회 + 성공 1회, 두 번째 성공은 캐시 적중
  assert.deepEqual(a, b);
  assert.equal(Buffer.from(a.slice(0, 4)).toString("ascii"), "RIFF");
});

test("앞 메시지 재생 중에 대기 중인 다음 메시지의 첫 문장을 미리 합성한다", async () => {
  const env = loadVoice({ synthDelayMs: 10, frameDelayMs: 12, playoutDelayMs: 60 });
  const p1 = env.voice.say("room-a", "첫 번째.", "F2");
  const p2 = env.voice.say("room-a", "두 번째.", "F2");

  // 첫 메시지가 재생되는 동안 두 번째 메시지도 합성이 이미 끝나야 한다
  await new Promise((r) => setTimeout(r, 45));
  assert.equal(env.calls.length, 2, "첫 번째 재생 완료 전 두 번째 문장이 이미 합성되어야 함");

  await Promise.all([p1, p2]);
  assert.equal(env.getMaxActiveSynth(), 1);
});

test("방이 닫히거나 빈 방이면 대기 중인 합성 작업을 건너뛴다", async () => {
  const env = loadVoice({ synthDelayMs: 30 });
  const p1 = env.voice.say("room-a", "첫 문장.", "F2");
  const p2 = env.voice.say("room-a", "건너뛸 문장.", "F2");
  env.messages.delete("room-a"); // 방 종료로 history 변경
  await Promise.all([p1, p2]);
  assert.equal(env.calls.some((c) => c.text.includes("건너뛸")), false);
});

test("leave() 가 unpublishTrack → track.close(true) → room.disconnect() 순서로 정리하고 중복 호출에도 안전하다", async () => {
  const env = loadVoice();
  await env.voice.say("room-a", "안녕.", "F2");
  assert.equal(env.sandbox.doliveVoice.leave, env.voice.leave);
  await env.voice.leave("room-a");
  await env.voice.leave("room-a"); // 중복 호출

  assert.deepEqual(env.events, [
    "unpublishTrack:TR_voice:true",
    "track.close:true",
    "source.close",
    "room.disconnect",
  ]);
  assert.equal(env.sandbox.doliveVoice.rooms.has("room-a"), false);
});

test("재생 중에 leave() 가 불려도 AudioSource is closed 에러 없이 멈춘다", async () => {
  const env = loadVoice({ frameDelayMs: 25, synthDelayMs: 5 });
  const speaking = env.voice.say("room-a", "길게 읽는 문장입니다.", "F2");
  await new Promise((r) => setTimeout(r, 1080)); // fresh=1000ms 대기 직후 첫 captureFrame 진행 중
  env.messages.delete("room-a");
  await env.voice.leave("room-a");
  await speaking; // throw 없이 정상 종료
  assert.equal(env.createdSources[0].closed, true);
  assert.equal(env.createdRooms[0].disconnected, true);
});

// 구글 목소리가 준 것처럼 쓸 소리 (가운데에 말소리가 있는 0.3초)
const cloudWav = (rate) => {
  const wav = new Float32Array(Math.round(rate * 0.3));
  wav.fill(0.4, Math.round(rate * 0.05), Math.round(rate * 0.25));
  return wav;
};

test("구글 목소리가 소리를 주면 서버 목소리(ONNX)는 돌리지 않고 그 소리를 방에 내보낸다", async () => {
  const env = loadVoice({ cloud: (text, voice, rate) => cloudWav(rate) });
  await env.voice.say("room-a", "첫째 문장. 둘째 문장.", "F2");
  assert.equal(env.calls.length, 0);
  assert.deepEqual(env.cloudCalls.map((c) => c.voice), ["Kore", "Kore"]);
  assert.equal(env.cloudCalls[0].rate, 8000); // 방에 내보내는 것과 같은 샘플 수로 받는다
  assert.equal(env.cloudCalls[0].speed, 1);
  assert.equal(env.ttsNotes.length, 2);
  assert.equal(env.ttsNotes.every((n) => n.ok), true);
  assert.equal(env.createdSources.length, 1);
});

test("구글 목소리가 안 되면 같은 문장을 서버 목소리로 읽는다", async () => {
  const env = loadVoice({ cloud: (text) => (text.startsWith("둘째") ? undefined : cloudWav(8000)) });
  await env.voice.say("room-a", "첫째 문장. 둘째 문장.", "F1");
  assert.deepEqual(env.cloudCalls.map((c) => c.voice), ["Leda", "Leda"]);
  assert.equal(env.calls.length, 1);
  assert.match(env.calls[0].text, /^둘째/);
});

test("마왕은 구글에서도 민준과 같은 목소리를 빨리 읽혀 받은 뒤 낮춘다", async () => {
  const env = loadVoice({ cloud: (text, voice, rate) => cloudWav(rate) });
  const wav = await env.voice.replay("마왕 목소리입니다.", "demon");
  assert.equal(env.calls.length, 0);
  assert.equal(env.cloudCalls[0].voice, "Charon");
  assert.ok(Math.abs(env.cloudCalls[0].speed - 0.88 / 0.72) < 1e-9);
  // 0.72배로 낮추면 소리가 그만큼 길어진다 (받은 0.3초 → 0.42초쯤, 앞 무음을 잘라 0.4초 안팎. 낮추지 않았다면 0.3초)
  const seconds = (wav.length - 44) / 2 / 8000;
  assert.ok(seconds > 0.38 && seconds < 0.42, `${seconds}`);
});

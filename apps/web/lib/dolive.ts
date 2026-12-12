// 기본 프로필 사진 "1" ~ "9" (입장 화면에 이 순서로 나온다). 사진은 assets/profile/<id>.webp, 모두 240x300. 1번 도름이의 출처는 assets/profile/CREDITS.md
// (10·11번 사진 파일은 남아 있지만 그 자리를 도름스 사진·내 사진 칸에 내줘서 고를 수 없다)
export const AVATARS = Array.from({ length: 9 }, (_, i) => String(i + 1));

// 내가 직접 고른 사진. 이 브라우저(localStorage "photo")에 남겨 두고, 입장할 때 서버 메모리에 올린다(api/token. 서버엔 파일로 저장 안 함)
export const CUSTOM = "custom";
// 도름스 프로필 사진. 사진 주소는 서버가 도름스에서 받아 입장권에 적는다(api/token)
export const DORMS = "dorms";

export const isAvatar = (id: unknown) => id === CUSTOM || id === DORMS || AVATARS.includes(id as string);

// 손가락으로 쓰는 작은 화면 (크기를 0으로 알려 주는 브라우저도 있어서 0은 제외)
export function isPhone() {
  const short = Math.min(screen.width, screen.height);
  return short > 0 && short <= 500 && matchMedia("(pointer: coarse)").matches;
}

// 방 안에서 그 사람 사진: 사진 번호, 또는 고른 사진 주소 (/api/chat/<id>). 비어 있으면 첫 사진
export const avatarOf = (a?: string) => a || AVATARS[0];

// 브라우저에 저장된 사진이 목록에 없으면(예전 캐릭터 등) 첫 사진으로
export const savedAvatar = () => {
  const id = sessionStorage.getItem("avatar");
  return isAvatar(id) ? id! : AVATARS[0];
};

// 채팅 한 줄. 서버가 기록해 두고(lib/chat.ts) 방 안 모두에게 CHAT_TOPIC 으로 보낸다.
// n: 서버가 받은 순서 (timestamp 도 서버 시계라 기기마다 시계가 달라도 순서가 섞이지 않는다. 같은 순간이면 n 으로 가른다), image: 사진 주소 (/api/chat/<id>)
export type ChatMsg = {
  id: string;
  n: number;
  timestamp: number;
  identity: string;
  name: string;
  avatar: string;
  message: string;
  image?: string;
  imageType?: string;
  mine?: boolean; // 기록을 받을 때만: 내(같은 도름스 계정)가 보낸 것 → 지우기 버튼 (api/chat GET)
  tts?: boolean; // "/글" 로 보낸 음성 글 (말풍선 앞 스피커를 누르면 /api/voice/<id> 로 다시 듣는다)
  voice?: string; // 읽은 목소리 (VOICES id). 다시 듣기도 같은 목소리로
  edited?: boolean; // 보낸 뒤 고친 글 (말풍선 옆에 "수정됨")
  donation?: { senderName: string; recipientName: string; amount: number }; // 실제 보내기가 성공한 뒤 서버가 올리는 가운데 알림
};

// 음성 목소리 (lib/voice.ts). 바탕은 Supertonic 3 의 무료 목소리 (models/supertonic/<base>.json). 여자 2, 남자 2.
// 마왕은 민준을 바꿔서 만든다: pitch = 높낮이(0.72 = 낮게, 말 빠르기는 그대로), speed = 말 빠르기(1 = 보통).
// (2026-10-04 다른 무료 목소리 8개와 꼬마 요정·햄찌·거인 등 캐릭터 목소리도 들어 봤는데 이 넷만 남김)
// cloud: 구글 목소리 이름 (Google Cloud TTS Chirp 3: HD 의 ko-KR 목소리, lib/cloudVoice.ts). 2026-12-11 부터 먼저 구글 목소리로 읽고,
// 구글이 안 되거나 아주 짧은 글이면 base 의 서버 목소리로 읽는다. 마왕은 구글에서도 민준과 같은 목소리를 낮춰서 만든다.
// (30개를 같은 문장으로 뽑아 비교: .review/tts-목소리-비교. 구글 예제에 자주 나오는 목소리 중에서 골랐다)
// 2026-12-12 구글 목소리 30개를 모두 고를 수 있게 했다. 앞의 넷은 처음부터 있던 이름이고, 나머지 27개는 id 를 구글 이름 그대로 쓴다.
// 새 목소리는 서버 목소리가 따로 없어서, 구글이 안 될 때는 같은 성별의 base 로 읽는다.
// trait: 설정 창에 이름과 같이 보여 주는 느낌말 (구글이 같은 이름의 음성에 붙인 영어 설명을 옮김)
export type VoiceDef = { id: string; name: string; trait: string; woman: boolean; base: string; cloud?: string; pitch?: number; speed?: number };
export const VOICES: VoiceDef[] = [
  { id: "F2", name: "서연", trait: "단단한", woman: true, base: "F2", cloud: "Kore" }, // 처음부터 쓰던 목소리
  { id: "F1", name: "하은", trait: "앳된", woman: true, base: "F1", cloud: "Leda" },
  { id: "M1", name: "민준", trait: "알려 주는", woman: false, base: "M1", cloud: "Charon" },
  { id: "demon", name: "마왕", trait: "낮게 깔린", woman: false, base: "M1", cloud: "Charon", pitch: 0.72, speed: 0.88 },
  { id: "Achernar", name: "가은", trait: "부드러운", woman: true, base: "F2", cloud: "Achernar" },
  { id: "Aoede", name: "나래", trait: "산뜻한", woman: true, base: "F1", cloud: "Aoede" },
  { id: "Autonoe", name: "다인", trait: "밝은", woman: true, base: "F2", cloud: "Autonoe" },
  { id: "Callirrhoe", name: "보미", trait: "느긋한", woman: true, base: "F1", cloud: "Callirrhoe" },
  { id: "Despina", name: "유진", trait: "매끄러운", woman: true, base: "F2", cloud: "Despina" },
  { id: "Erinome", name: "채원", trait: "맑은", woman: true, base: "F1", cloud: "Erinome" },
  { id: "Gacrux", name: "정희", trait: "원숙한", woman: true, base: "F2", cloud: "Gacrux" },
  { id: "Laomedeia", name: "지우", trait: "경쾌한", woman: true, base: "F1", cloud: "Laomedeia" },
  { id: "Pulcherrima", name: "세아", trait: "당찬", woman: true, base: "F2", cloud: "Pulcherrima" },
  { id: "Sulafat", name: "은정", trait: "따뜻한", woman: true, base: "F1", cloud: "Sulafat" },
  { id: "Vindemiatrix", name: "수빈", trait: "다정한", woman: true, base: "F2", cloud: "Vindemiatrix" },
  { id: "Zephyr", name: "예나", trait: "환한", woman: true, base: "F1", cloud: "Zephyr" },
  { id: "Achird", name: "도윤", trait: "친근한", woman: false, base: "M1", cloud: "Achird" },
  { id: "Algenib", name: "태식", trait: "걸걸한", woman: false, base: "M1", cloud: "Algenib" },
  { id: "Algieba", name: "재현", trait: "매끄러운", woman: false, base: "M1", cloud: "Algieba" },
  { id: "Alnilam", name: "건우", trait: "단단한", woman: false, base: "M1", cloud: "Alnilam" },
  { id: "Enceladus", name: "이안", trait: "숨결 섞인", woman: false, base: "M1", cloud: "Enceladus" },
  { id: "Fenrir", name: "강혁", trait: "들뜬", woman: false, base: "M1", cloud: "Fenrir" },
  { id: "Iapetus", name: "현수", trait: "또렷한", woman: false, base: "M1", cloud: "Iapetus" },
  { id: "Orus", name: "범석", trait: "굳센", woman: false, base: "M1", cloud: "Orus" },
  { id: "Puck", name: "동하", trait: "경쾌한", woman: false, base: "M1", cloud: "Puck" },
  { id: "Rasalgethi", name: "승모", trait: "설명하는", woman: false, base: "M1", cloud: "Rasalgethi" },
  { id: "Sadachbia", name: "우빈", trait: "생기 있는", woman: false, base: "M1", cloud: "Sadachbia" },
  { id: "Sadaltager", name: "석진", trait: "박식한", woman: false, base: "M1", cloud: "Sadaltager" },
  { id: "Schedar", name: "영재", trait: "고른", woman: false, base: "M1", cloud: "Schedar" },
  { id: "Umbriel", name: "시후", trait: "느긋한", woman: false, base: "M1", cloud: "Umbriel" },
  { id: "Zubenelgenubi", name: "규호", trait: "편안한", woman: false, base: "M1", cloud: "Zubenelgenubi" },
];
export const isVoice = (id: unknown) => VOICES.some((v) => v.id === id);
// 목소리 미리 듣기·글 다시 듣기는 한 번에 하나만: 듣던 소리가 있으면 멈추고 새로 튼다 (여러 번 눌러도 겹치지 않게)
let playing: HTMLAudioElement | undefined;
export function stopPlaying() {
  if (!playing) return;
  playing.pause();
  playing.removeAttribute("src");
  playing.load();
  playing = undefined;
}
export function playOnly(url: string) {
  stopPlaying();
  playing = new Audio(url);
  return playing.play();
}
// 내 음성 설정 (각자 위 줄 TTS 버튼으로 고른다). 이 브라우저(localStorage)에 남기고, 글을 보낼 때마다 같이 보내서 바로 적용된다.
// mode: "off" = 안 읽기("/글" 도 그냥 글), "always" = 내 글을 모두 읽기, "slash" = "/글" 만 읽기. voice: VOICES id
export const TTS_MODES = ["off", "always", "slash"] as const;
// slots: 설정 창의 네 칸에 넣어 둔 목소리. 칸마다 다른 목소리로 바꿔 끼울 수 있다 (room/tts.tsx)
export type TtsSettings = { mode: (typeof TTS_MODES)[number]; voice: string; slots: string[] };
const TTS_KEY = "dolive-tts";
const SLOTS = VOICES.slice(0, 4).map((v) => v.id);
// 저장된 네 칸. 모르는 목소리가 있거나 겹치거나 네 개가 아니면 처음 넷으로. 고른 목소리는 늘 네 칸 안에 있게 한다
export function slotsOf(saved: unknown, voice: string): string[] {
  const ok = Array.isArray(saved) && saved.length === SLOTS.length && saved.every(isVoice) && new Set(saved).size === saved.length;
  const slots: string[] = ok ? [...saved] : [...SLOTS];
  return slots.includes(voice) ? slots : [voice, ...slots.slice(1)];
}
// at 번째 칸에 id 를 넣는다. 이미 다른 칸에 있던 목소리면 두 칸이 서로 자리를 바꾼다 (같은 목소리가 두 칸에 있지 않게)
export function swapSlot(slots: string[], at: number, id: string): string[] {
  const from = slots.indexOf(id);
  return slots.map((s, i) => (i === at ? id : i === from ? slots[at] : s));
}
export function savedTts(): TtsSettings {
  let s: Partial<TtsSettings> = {};
  try {
    s = JSON.parse(localStorage.getItem(TTS_KEY) ?? "{}") ?? {};
  } catch {}
  const voice = isVoice(s.voice) ? s.voice! : VOICES[0].id;
  return { mode: TTS_MODES.includes(s.mode!) ? s.mode! : "slash", voice, slots: slotsOf(s.slots, voice) };
}
export function saveTts(s: TtsSettings) {
  try {
    localStorage.setItem(TTS_KEY, JSON.stringify(s));
  } catch {}
}
export const CHAT_TOPIC = "dolive-chat";
export const CHAT_MAX = 2000; // 글자 수
export const TTS_MAX = 200; // "/" 로 읽어 주는 글은 이 글자 수까지 (30초쯤)
// "/글" 을 읽어 주는 서버 참여자 (lib/voice.ts). 사람 이름표엔 늘 # 이 있어서 겹치지 않는다
export const VOICE_BOT = "dolive-voice";
// 읽는 동안 "1". 화면공유 소리(배경음악)를 말이 나오기 전에 미리 줄이는 데 쓴다 (app/room/share.tsx)
export const VOICE_ON = "on";

// 채팅 사진: 보여 줘도 안전한 종류만 (SVG 같은 건 새 탭에서 열 때 이 사이트 안에서 코드가 돌 수 있어서 뺀다)
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
export const IMAGE_MAX = 10 * 1024 * 1024;

// 서버의 도름스 확인에 막혔을 때(응답의 reason). 로그인이 필요하면 입장 화면으로 (도름스로 바로 보내면 도름스에 로그인돼 있는
// 브라우저는 묻지 않고 다시 로그인돼서 로그아웃이 풀린다. 로그인은 입장 화면 [로그인]으로만).
// 허용이 끊겼거나 도름스 연결이 안 되면 안내 화면([다시 시도] 버튼이 있다, app/dorms-denied)으로 간다. 도름스 때문이 아니면 false
export function leaveForDorms(reason: unknown) {
  if (reason === "authentication_required") location.href = "/";
  else if (reason === "access_denied" || reason === "temporarily_unavailable") location.href = `/dorms-denied?reason=${reason}&next=/room`;
  else return false;
  return true;
}

// 방송은 모두 합쳐(마스터가 만든 방 포함) 이 개수까지만. 더 많으면 서버 PC가 감당하기 어렵다 (api/rooms 가 막고, 입장 화면은 안내 창)
export const MAX_ROOMS = 10;

// 카메라(얼굴) 설정. 위치는 저장하지 않고 항상 왼쪽 아래로 시작한다. 나머지는 이 브라우저에 남긴다.
// pos: 화면공유 시 얼굴 위치 (네 구석, row = 겹치지 않고 공유 화면 아래 얼굴 줄. 얼굴 줄은 네모만), shape: 구석에 띄울 모양,
// mirror: 좌우 반전 (모두에게 거울처럼 보임), device: PC 에서 고른 캠, facing: 휴대폰 전면(user)·후면(environment).
// pos·shape·mirror 는 카메라를 켤 때 서버가 참여자 표시(camPos·camShape·camMirror)로 적어서 모두 같게 본다 (api/cam)
export const CAM_POS = ["br", "bl", "tr", "tl", "row"];
export const CAM_SHAPE = ["rect", "circle"];
export const CAM_SIZES = [2, 3, 4];
// 예전에 저장한 1·5단계는 남아 있는 가장 가까운 크기로 옮긴다.
export const camSize = (size: unknown) => typeof size === "number" && Number.isInteger(size) && size >= 1 && size <= 5 ? Math.max(2, Math.min(4, size)) : 3;
// 3단계가 기존 크기. 공유 화면 너비에 대한 백분율이라 전체화면에서도 같은 비율이다.
export const camWidth = (size: unknown, circle: boolean) => (circle ? 16 : 22) + (camSize(size) - 3) * (circle ? 3 : 4);
// blur: 배경 블러 처리. PC 에서만 쓴다 (app/room/camera.tsx)
export type CamSettings = { pos: string; shape: string; mirror: boolean; device?: string; facing: "user" | "environment"; blur: boolean; size: number };
const CAM_KEY = "dolive-cam";
export function savedCam(): CamSettings {
  let s: Partial<CamSettings> = {};
  try {
    s = JSON.parse(localStorage.getItem(CAM_KEY) ?? "{}");
  } catch {}
  return {
    pos: "bl",
    shape: s.shape === "circle" ? "circle" : "rect",
    mirror: s.mirror !== false,
    device: typeof s.device === "string" ? s.device : undefined,
    facing: s.facing === "environment" ? "environment" : "user",
    blur: s.blur === true,
    size: camSize(s.size),
  };
}
export function saveCam(s: CamSettings) {
  try {
    localStorage.setItem(CAM_KEY, JSON.stringify({ ...s, pos: undefined }));
  } catch {}
}

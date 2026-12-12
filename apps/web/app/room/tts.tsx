import { useEffect, useRef, useState } from "react";
import { Knob } from "@/components/Knob";
import { TTS_MODES, VOICES, playOnly, stopPlaying, saveTts, savedTts, swapSlot, type TtsSettings } from "@/lib/dolive";

const TILE = "tts-choice relative flex min-h-[38px] items-center justify-center gap-1 rounded-[10px] border border-transparent bg-transparent px-1 text-[#99969a] transition hover:text-[#e4e0da] peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-[#d1b77f] peer-focus-visible:outline-offset-2";
// 끄기: 안 읽음, 항상: 내 채팅을 모두 읽음, /입력: "/" 로 시작하는 글만 읽음
const MODE_TEXT: Record<TtsSettings["mode"], string> = { off: "끄기", always: "항상", slash: "/입력" };

const voiceOf = (id: string) => VOICES.find((v) => v.id === id) ?? VOICES[0];
const listen = (id: string) => playOnly(`/api/tts?listen=${id}&sample=hello`).catch((e) => e.name !== "AbortError" && alert("미리 듣기를 하지 못했어요."));

// 위 줄 마이크 스위치 왼쪽의 TTS 버튼. 누르면 내 음성 설정 창 (입력 방식, 목소리 네 칸). 관리자도 똑같다.
// 칸 아래 "바꾸기"를 누르면 그 칸에 다른 목소리를 넣는다. 사용자가 고른 시안 10번 (2026-12-12)
// 이 브라우저에만 기억하고, 글을 보낼 때마다 같이 보내서(messages.ts) 저장하자마자 다음 글부터 적용된다
export function TtsButton() {
  const box = useRef<HTMLDialogElement>(null);
  const [now, setNow] = useState<TtsSettings | null>(null);
  const [swapping, setSwapping] = useState<number | null>(null); // 목소리를 바꿔 끼우는 중인 칸
  const [mode, setMode] = useState<TtsSettings["mode"]>("off");
  useEffect(() => setMode(savedTts().mode), []);
  useEffect(() => () => stopPlaying(), []);

  function open() {
    setNow(savedTts());
    setSwapping(null);
    box.current?.showModal();
  }
  function put(at: number, id: string) {
    setNow((s) => s && { ...s, voice: id, slots: swapSlot(s.slots, at, id) });
    setSwapping(null);
    void listen(id);
    // 누른 목록이 사라지므로 초점을 그 칸으로 옮긴다 (키보드·화면 낭독기)
    requestAnimationFrame(() => box.current?.querySelector<HTMLInputElement>(`input[name="voice"][value="${id}"]`)?.focus());
  }
  const voiceRow = (id: string, i: number) => (
    <label key={i} className="relative block cursor-pointer">
      <input type="radio" name="voice" value={id} checked={now?.voice === id} onChange={() => setNow((s) => s && { ...s, voice: id })} onClick={() => void listen(id)} className="peer sr-only" />
      <span className={`${TILE} ${swapping === i ? "outline-2 -outline-offset-2 outline-dashed outline-[#d1b77f]" : ""}`}><span className="dolive-button-cap">{voiceOf(id).name}
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="size-3.5 opacity-65">
          <path d="M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
        </svg>
      </span></span>
    </label>
  );

  return (
    <>
      <Knob
        compactMobile
        label="TTS"
        aria-label="TTS 설정"
        led={mode !== "off" ? "green" : "red"}
        onClick={open}
        icon={
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="size-[17px]">
            <path d="M3 5h9M7.5 5v14M16 9a5 5 0 0 1 0 6M19 6a9 9 0 0 1 0 12" />
            {mode === "off" && <path className="md:hidden phone-land:block!" d="M20 4 4 20" stroke="#ffffff" strokeWidth="2.2" />}
          </svg>
        }
      />
      {/* 깊은 홈 안에서 흑연색 선택판이 움직인다. */}
      <dialog
        ref={box}
        onClose={() => { stopPlaying(); setNow(null); }}
        className="m-auto max-h-[92dvh] w-[370px] max-w-[calc(100%-2rem)] overflow-y-auto rounded-[18px] border border-[#3d3b3a] bg-[#252526] p-7 text-[13px] text-[#d6d3cd] backdrop:bg-black/60"
      >
        {now && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveTts(now);
              setMode(now.mode);
              box.current?.close();
            }}
          >
            <p className="mb-6 text-center text-base font-semibold">TTS 설정</p>

            <p className="mb-3 text-[13px] font-medium text-[#9f9b95]">TTS 입력 방식</p>
            <div className="tts-rail relative grid grid-cols-3 rounded-[13px] bg-[#19191b] p-1 shadow-[inset_0_2px_5px_#0006]">
              <span aria-hidden="true" className="tts-slider" style={{ width: "calc((100% - 8px) / 3)", transform: `translateX(${TTS_MODES.indexOf(now.mode) * 100}%)` }} />
              {TTS_MODES.map((m) => (
                <label key={m} className="relative cursor-pointer">
                  <input type="radio" name="mode" value={m} checked={now.mode === m} onChange={() => setNow((s) => s && { ...s, mode: m })} className="peer sr-only" />
                  <span className={TILE}><span className="dolive-button-cap">{MODE_TEXT[m]}</span></span>
                </label>
              ))}
            </div>

            <p className="mt-7 mb-3 flex justify-between gap-3 text-[13px] font-medium text-[#9f9b95]">
              TTS 음성 종류
              <span className="font-semibold text-[#e0c895]">{voiceOf(now.voice).name} · {voiceOf(now.voice).trait}</span>
            </p>
            <div className="tts-rail relative grid grid-cols-4 rounded-[13px] bg-[#19191b] p-1">
              <span aria-hidden="true" className="tts-slider" style={{ width: "calc((100% - 8px) / 4)", transform: `translateX(${now.slots.indexOf(now.voice) * 100}%)` }} />
              {now.slots.map(voiceRow)}
            </div>
            <div className="grid grid-cols-4 px-1 pt-1.5">
              {now.slots.map((id, i) => (
                <button key={i} type="button" aria-expanded={swapping === i} aria-controls="tts-swap" aria-label={`${voiceOf(id).name} 칸 바꾸기`} onClick={() => setSwapping(swapping === i ? null : i)} className={`flex min-h-9 items-center justify-center gap-1 rounded-lg transition hover:text-[#e0c895] focus-visible:outline-2 focus-visible:outline-[#d1b77f] pointer-coarse:min-h-11 ${swapping === i ? "text-[#e0c895]" : "text-[#aaa69f]"}`}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="size-[13px]">
                    <path d="M16 3l4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16" />
                  </svg>
                  바꾸기
                </button>
              ))}
            </div>
            {/* 바꿔 끼울 목소리. 이미 다른 칸에 있는 것은 흐리게 보이고, 고르면 두 칸이 자리를 바꾼다 */}
            {swapping !== null && (
              <div id="tts-swap" className="tts-rail mt-2 rounded-[13px] bg-[#19191b] px-2 pt-3 pb-2">
                <p className="px-1.5 pb-2 text-[#c9b27e]">{voiceOf(now.slots[swapping]).name} 칸에 넣을 목소리를 골라 주세요.</p>
                <div className="grid max-h-[216px] pointer-coarse:max-h-[206px] grid-cols-4 gap-0.5 overflow-y-auto">
                  {VOICES.filter((v) => v.id !== now.slots[swapping]).map((v) => (
                    <button key={v.id} type="button" onClick={() => put(swapping, v.id)} className={`tts-choice min-h-[38px] rounded-[9px] hover:bg-white/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#d1b77f] ${now.slots.includes(v.id) ? "text-[#95918a]!" : "text-[#c9c5be]!"}`}>{v.name}</button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-10 flex flex-row-reverse gap-[29px]">
              <button type="button" onClick={() => box.current?.close()} className="dolive-button dolive-danger h-[37px] flex-1 rounded-full border border-[#535154] text-[#b5b0aa] transition hover:bg-white/5 hover:text-zinc-100 active:bg-white/10"><span className="dolive-button-cap">
                닫기
              </span></button>
              <button className="dolive-button dolive-primary h-[37px] flex-1 rounded-full bg-linear-to-b from-[#d6bd8d] to-[#b79b68] font-semibold text-[#29231c] shadow-[inset_0_1px_0_#fff5] transition hover:brightness-110 active:brightness-95"><span className="dolive-button-cap text-white">저장</span></button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}

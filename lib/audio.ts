export type Source = { kind: "mic" } | { kind: "tab" } | { kind: "clip"; url: string };
export type Tap = { stop: () => void };

// Every source ends in the same worklet, so a sample call takes exactly the path a real one does.
export async function openAudio(src: Source, onPcm: (pcm: Float32Array) => void, onEnd: () => void): Promise<Tap> {
  const ctx = new AudioContext();
  let stream: MediaStream | null = null;
  let clip: AudioBufferSourceNode | null = null;
  let over = false;
  const stop = () => {
    if (over) return;
    over = true;
    if (clip) { clip.onended = null; try { clip.stop(); } catch { /* not started */ } }
    stream?.getTracks().forEach((t) => t.stop());
    void ctx.close();
  };
  try {
    await ctx.audioWorklet.addModule("/engine/tap.js");
    const tap = new AudioWorkletNode(ctx, "tap");
    tap.port.onmessage = (e) => { if (!over) onPcm(e.data); };
    if (src.kind === "clip") {
      const r = await fetch(src.url);
      if (!r.ok) throw new Error("That recording did not load");
      clip = ctx.createBufferSource();
      try { clip.buffer = await ctx.decodeAudioData(await r.arrayBuffer()); } catch { throw new Error("This file is not audio the browser can play"); }
      clip.connect(ctx.destination);
      clip.connect(tap);
      clip.onended = () => setTimeout(() => { if (!over) onEnd(); }, 700);
    } else {
      stream = src.kind === "mic"
        ? await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
        : await navigator.mediaDevices.getDisplayMedia({ audio: true, video: true });
      const [track] = stream.getAudioTracks();
      if (!track) throw new Error("No tab audio was shared. Turn on the audio switch in the share window");
      track.onended = () => { if (!over) onEnd(); };
      ctx.createMediaStreamSource(new MediaStream([track])).connect(tap);
    }
    // A worklet only runs while it is connected to the output. This branch is silent.
    const mute = ctx.createGain();
    mute.gain.value = 0;
    tap.connect(mute).connect(ctx.destination);
    await ctx.resume();
    clip?.start();
    return { stop };
  } catch (e) {
    stop();
    if (e instanceof DOMException && e.name === "NotAllowedError") throw new Error(src.kind === "mic" ? "Microphone access was blocked" : "Tab sharing was cancelled");
    throw e;
  }
}

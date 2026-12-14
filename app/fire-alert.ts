let audio: AudioContext | undefined;

export function soundFireAlert() {
  try {
    const context = audio ??= new AudioContext();
    void context.resume().then(() => {
      const start = context.currentTime + .015;
      for (const [index, frequency] of [660, 860, 660].entries()) {
        const at = start + index * .145;
        const tone = context.createOscillator();
        const level = context.createGain();
        tone.type = 'triangle';
        tone.frequency.value = frequency;
        level.gain.setValueAtTime(.001, at);
        level.gain.exponentialRampToValueAtTime(.12, at + .025);
        level.gain.exponentialRampToValueAtTime(.001, at + .12);
        tone.connect(level).connect(context.destination);
        tone.start(at);
        tone.stop(at + .125);
        tone.onended = () => { tone.disconnect(); level.disconnect(); };
      }
    }).catch(() => { /* The visual alert remains available when audio is blocked. */ });
  } catch { /* Audio is optional on unsupported devices. */ }
}

// Moonskai Apex: Alpine Pass — Web Audio V10 + Twin-Turbo + Drift Screech Synthesizer
export function createRacingAudio() {
  let ctx = null, master = null;
  let oscMain = null, oscSub = null, oscTurbo = null;
  let gainEngine = null, gainTurbo = null, gainScreech = null, filterEngine = null;
  let muted = false, started = false;

  function start() {
    if (started) {
      if (ctx && ctx.state === 'suspended') ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);

      filterEngine = ctx.createBiquadFilter();
      filterEngine.type = 'lowpass';
      filterEngine.frequency.value = 420;
      filterEngine.Q.value = 2.4;

      gainEngine = ctx.createGain();
      gainEngine.gain.value = 0.16;
      filterEngine.connect(gainEngine);
      gainEngine.connect(master);

      oscMain = ctx.createOscillator();
      oscMain.type = 'sawtooth';
      oscMain.frequency.value = 68;
      oscMain.connect(filterEngine);
      oscMain.start();

      oscSub = ctx.createOscillator();
      oscSub.type = 'triangle';
      oscSub.frequency.value = 34;
      oscSub.connect(filterEngine);
      oscSub.start();

      // Twin-turbo spool whine
      oscTurbo = ctx.createOscillator();
      oscTurbo.type = 'sine';
      oscTurbo.frequency.value = 900;
      gainTurbo = ctx.createGain();
      gainTurbo.gain.value = 0.0;
      oscTurbo.connect(gainTurbo);
      gainTurbo.connect(master);
      oscTurbo.start();

      // Tire drift screech noise band
      const buf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;
      const screechFilter = ctx.createBiquadFilter();
      screechFilter.type = 'bandpass';
      screechFilter.frequency.value = 1850;
      screechFilter.Q.value = 6.5;
      gainScreech = ctx.createGain();
      gainScreech.gain.value = 0.0;
      noise.connect(screechFilter);
      screechFilter.connect(gainScreech);
      gainScreech.connect(master);
      noise.start();

      started = true;
    } catch (_) {}
  }

  function update(rpmNorm, throttle, nitro, driftAmount) {
    if (!started || muted || !ctx) return;
    const t = ctx.currentTime;
    const baseHz = 56 + rpmNorm * 195 + (nitro ? 38 : 0);
    oscMain.frequency.setTargetAtTime(baseHz, t, 0.04);
    oscSub.frequency.setTargetAtTime(baseHz * 0.5, t, 0.04);
    filterEngine.frequency.setTargetAtTime(280 + rpmNorm * 1650 + throttle * 450 + (nitro ? 600 : 0), t, 0.05);
    gainEngine.gain.setTargetAtTime(0.11 + throttle * 0.14 + (nitro ? 0.08 : 0), t, 0.05);
    oscTurbo.frequency.setTargetAtTime(850 + rpmNorm * 2400 + (nitro ? 950 : 0), t, 0.06);
    gainTurbo.gain.setTargetAtTime(Math.max(0, (rpmNorm - 0.35) * 0.045 + (nitro ? 0.05 : 0)), t, 0.06);
    gainScreech.gain.setTargetAtTime(Math.min(0.14, driftAmount * 0.15), t, 0.05);
  }

  function popExhaust() {
    if (!started || muted || !ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(36, t + 0.11);
    g.gain.setValueAtTime(0.26, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + 0.13);
  }

  function setMuted(v) {
    muted = v;
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.22, ctx.currentTime, 0.03);
  }

  return { start, update, popExhaust, setMuted, isMuted: () => muted };
}

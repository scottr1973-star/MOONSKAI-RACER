// MOONSKAI RACER v2.2 — High-RPM Exotic V10/V12 Screamer + Twin-Turbo + Dual-Pop Exhaust Synth
export function createRacingAudio() {
  let ctx = null, master = null;
  let oscMain = null, oscHarm = null, oscSub = null, oscScream = null, oscTurbo = null;
  let gainEngine = null, gainScream = null, gainTurbo = null, gainScreech = null, gainIntake = null;
  let filterLow = null, filterRes = null, filterScream = null, filterIntake = null;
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
      master.gain.value = 0.18;
      master.connect(ctx.destination);

      filterLow = ctx.createBiquadFilter();
      filterLow.type = 'lowpass';
      filterLow.frequency.value = 340;
      filterLow.Q.value = 1.05;

      filterRes = ctx.createBiquadFilter();
      filterRes.type = 'peaking';
      filterRes.frequency.value = 260;
      filterRes.Q.value = 1.6;
      filterRes.gain.value = 4.5;

      gainEngine = ctx.createGain();
      gainEngine.gain.value = 0.14;
      filterLow.connect(filterRes);
      filterRes.connect(gainEngine);
      gainEngine.connect(master);

      oscMain = ctx.createOscillator();
      oscMain.type = 'sawtooth';
      oscMain.frequency.value = 62;
      const gMain = ctx.createGain();
      gMain.gain.value = 0.46;
      oscMain.connect(gMain);
      gMain.connect(filterLow);
      oscMain.start();

      oscHarm = ctx.createOscillator();
      oscHarm.type = 'sawtooth';
      oscHarm.frequency.value = 93;
      const gHarm = ctx.createGain();
      gHarm.gain.value = 0.30;
      oscHarm.connect(gHarm);
      gHarm.connect(filterLow);
      oscHarm.start();

      oscSub = ctx.createOscillator();
      oscSub.type = 'triangle';
      oscSub.frequency.value = 31;
      const gSub = ctx.createGain();
      gSub.gain.value = 0.85;
      oscSub.connect(gSub);
      gSub.connect(filterLow);
      oscSub.start();

      // High-RPM Exotic V10/V12 Screamer Harmonic (Carrera GT / 458 / LaFerrari redline wail)
      oscScream = ctx.createOscillator();
      oscScream.type = 'triangle';
      oscScream.frequency.value = 360;
      filterScream = ctx.createBiquadFilter();
      filterScream.type = 'bandpass';
      filterScream.frequency.value = 1650;
      filterScream.Q.value = 2.2;
      gainScream = ctx.createGain();
      gainScream.gain.value = 0.0;
      oscScream.connect(filterScream);
      filterScream.connect(gainScream);
      gainScream.connect(master);
      oscScream.start();

      oscTurbo = ctx.createOscillator();
      oscTurbo.type = 'sine';
      oscTurbo.frequency.value = 920;
      gainTurbo = ctx.createGain();
      gainTurbo.gain.value = 0.0;
      oscTurbo.connect(gainTurbo);
      gainTurbo.connect(master);
      oscTurbo.start();

      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

      const intakeNoise = ctx.createBufferSource();
      intakeNoise.buffer = buf;
      intakeNoise.loop = true;
      filterIntake = ctx.createBiquadFilter();
      filterIntake.type = 'bandpass';
      filterIntake.frequency.value = 680;
      filterIntake.Q.value = 1.4;
      gainIntake = ctx.createGain();
      gainIntake.gain.value = 0.0;
      intakeNoise.connect(filterIntake);
      filterIntake.connect(gainIntake);
      gainIntake.connect(master);
      intakeNoise.start();

      const screechNoise = ctx.createBufferSource();
      screechNoise.buffer = buf;
      screechNoise.loop = true;
      const screechFilter = ctx.createBiquadFilter();
      screechFilter.type = 'bandpass';
      screechFilter.frequency.value = 1780;
      screechFilter.Q.value = 5.5;
      gainScreech = ctx.createGain();
      gainScreech.gain.value = 0.0;
      screechNoise.connect(screechFilter);
      screechFilter.connect(gainScreech);
      gainScreech.connect(master);
      screechNoise.start();

      started = true;
    } catch (_) {}
  }

  function update(rpmNorm, throttle, nitro, driftAmount) {
    if (!started || muted || !ctx) return;
    const t = ctx.currentTime;
    const r = Math.max(0, Math.min(1, rpmNorm));
    const baseHz = 48 + r * 176 + (nitro ? 32 : 0);
    oscMain.frequency.setTargetAtTime(baseHz, t, 0.05);
    oscHarm.frequency.setTargetAtTime(baseHz * 1.504, t, 0.05);
    oscSub.frequency.setTargetAtTime(baseHz * 0.5, t, 0.05);

    // Exotic V10 upper-octave scream above 55% RPM
    oscScream.frequency.setTargetAtTime(baseHz * 3.01, t, 0.045);
    filterScream.frequency.setTargetAtTime(1150 + r * 2100 + (nitro ? 550 : 0), t, 0.05);
    const screamLvl = Math.max(0, (r - 0.52) / 0.48) * (0.045 + throttle * 0.075 + (nitro ? 0.04 : 0));
    gainScream.gain.setTargetAtTime(screamLvl, t, 0.055);

    filterLow.frequency.setTargetAtTime(220 + r * 1240 + throttle * 380 + (nitro ? 540 : 0), t, 0.06);
    filterRes.frequency.setTargetAtTime(190 + r * 440, t, 0.065);
    gainEngine.gain.setTargetAtTime(0.09 + throttle * 0.13 + (nitro ? 0.06 : 0), t, 0.06);

    filterIntake.frequency.setTargetAtTime(520 + r * 1480 + (nitro ? 720 : 0), t, 0.065);
    gainIntake.gain.setTargetAtTime(throttle * (0.025 + r * 0.045) + (nitro ? 0.055 : 0), t, 0.065);

    oscTurbo.frequency.setTargetAtTime(860 + r * 2200 + (nitro ? 880 : 0), t, 0.07);
    gainTurbo.gain.setTargetAtTime(Math.max(0, (r - 0.38) * 0.03 + (nitro ? 0.04 : 0)), t, 0.07);

    gainScreech.gain.setTargetAtTime(Math.min(0.11, driftAmount * 0.12), t, 0.055);
  }

  function popExhaust() {
    if (!started || muted || !ctx) return;
    const t = ctx.currentTime;
    // Crisp twin-burst exhaust crackle on gear shift / lift-off
    for (const delay of [0, 0.055]) {
      const o = ctx.createOscillator();
      const f = ctx.createBiquadFilter();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(delay === 0 ? 150 : 122, t + delay);
      o.frequency.exponentialRampToValueAtTime(34, t + delay + 0.09);
      f.type = 'lowpass';
      f.frequency.setValueAtTime(480, t + delay);
      g.gain.setValueAtTime(delay === 0 ? 0.22 : 0.14, t + delay);
      g.gain.exponentialRampToValueAtTime(0.001, t + delay + 0.10);
      o.connect(f); f.connect(g); g.connect(master);
      o.start(t + delay); o.stop(t + delay + 0.11);
    }
  }

  function setMuted(v) {
    muted = v;
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.18, ctx.currentTime, 0.03);
  }

  return { start, update, popExhaust, setMuted, isMuted: () => muted };
}

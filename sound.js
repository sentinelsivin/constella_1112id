/* Звук без файлов: тихий космический эмбиент на карте, звон при поимке, шорох перелёта. И вибрация. */
window.Sound = (() => {
  let ac = null, master = null, pad = null, on = false;
  try { on = localStorage.getItem('sound') === '1'; } catch {}

  function ctx() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
      master = ac.createGain(); master.gain.value = .8; master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    return ac;
  }
  // эмбиент: три медленно дышащих тона и шум через фильтр
  function startPad() {
    const a = ctx(); if (!a || pad) return;
    const out = a.createGain(); out.gain.value = 0; out.connect(master);
    out.gain.linearRampToValueAtTime(.05, a.currentTime + 3);
    const nodes = [];
    [110, 164.81, 220.5, 329.6].forEach((f, i) => {
      const o = a.createOscillator(), g = a.createGain(), lfo = a.createOscillator(), lg = a.createGain();
      o.type = i % 2 ? 'sine' : 'triangle'; o.frequency.value = f; o.detune.value = (i - 1.5) * 6;
      g.gain.value = .22;
      lfo.frequency.value = .05 + i * .03; lg.gain.value = .18;
      lfo.connect(lg); lg.connect(g.gain);
      o.connect(g); g.connect(out); o.start(); lfo.start();
      nodes.push(o, lfo);
    });
    const len = a.sampleRate * 2, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const n = a.createBufferSource(); n.buffer = buf; n.loop = true;
    const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = .6;
    const ng = a.createGain(); ng.gain.value = .08;
    n.connect(bp); bp.connect(ng); ng.connect(out); n.start(); nodes.push(n);
    pad = { out, nodes };
  }
  function stopPad() {
    if (!pad) return;
    const { out, nodes } = pad; pad = null;
    out.gain.cancelScheduledValues(ac.currentTime);
    out.gain.linearRampToValueAtTime(0, ac.currentTime + 1.2);
    setTimeout(() => nodes.forEach((n) => { try { n.stop(); } catch {} }), 1400);
  }
  function bell(freqs, dur = 1.6, vol = .12) {
    const a = on && ctx(); if (!a) return;
    freqs.forEach((f, i) => {
      const t = a.currentTime + i * .09, o = a.createOscillator(), g = a.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .1);
    });
  }
  function whoosh() {
    const a = on && ctx(); if (!a) return;
    const len = a.sampleRate * .7, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / len);
    const s = a.createBufferSource(); s.buffer = buf;
    const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(300, a.currentTime); f.frequency.linearRampToValueAtTime(1600, a.currentTime + .35); f.frequency.linearRampToValueAtTime(400, a.currentTime + .7);
    const g = a.createGain(); g.gain.value = .07;
    s.connect(f); f.connect(g); g.connect(master); s.start();
  }
  const buzz = (p) => { try { if (on && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(p); } catch {} };

  return {
    get on() { return on; },
    toggle() { on = !on; try { localStorage.setItem('sound', on ? '1' : '0'); } catch {} on ? startPad() : stopPad(); return on; },
    map(active) { if (on && active) startPad(); else stopPad(); },
    catch() { bell([880, 1318.5, 1760]); buzz([18, 40, 28]); },
    complete() { bell([523.25, 659.25, 783.99, 1046.5, 1318.5], 2.4, .1); buzz([30, 60, 30, 60, 80]); },
    comet() { bell([1568, 2093, 2637], 2, .08); buzz([10, 30, 10, 30, 10]); },
    fly: whoosh,
    tap() { buzz(8); },
  };
})();

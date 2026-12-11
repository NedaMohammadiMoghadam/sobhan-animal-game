/* بازی صدای حیوانات سبحان کوچولو
 * همه چیز سمت مرورگر اجرا می‌شود: صداهای واقعی حیوانات با Web Audio پخش می‌شوند
 * و موسیقی و افکت‌ها به صورت زنده ساخته می‌شوند (بدون فایل اضافه). */
(() => {
  'use strict';

  // ---------------------------------------------------------------- data
  const ANIMALS = {
    cat:      { e: '🐱', n: 'گربه',    c: '#ffc8dd', dur: 2.4, src: 'Meow of a pleading cat.oga' },
    dog:      { e: '🐶', n: 'سگ',      c: '#ffe5a8', dur: 2.4, src: 'Barking of a dog.ogg' },
    cow:      { e: '🐮', n: 'گاو',     c: '#d8f3dc', dur: 3.0, src: 'Mudchute cow 1.ogg' },
    rooster:  { e: '🐓', n: 'خروس',    c: '#ffd6a5', dur: 3.2, src: 'Rooster crowing.oga' },
    sheep:    { e: '🐑', n: 'گوسفند',  c: '#edf2f4', dur: 2.6, src: 'Mudchute sheep 1.ogg' },
    duck:     { e: '🦆', n: 'اردک',    c: '#caf0f8', dur: 2.6, src: 'Anas platyrhynchos - Mallard - XC62258.ogg' },
    horse:    { e: '🐴', n: 'اسب',     c: '#f1dca7', dur: 3.0, src: 'Mares-Prefer-the-Voices-of-Highly-Fertile-Stallions-pone.0118468.s001.oga' },
    hen:      { e: '🐔', n: 'مرغ',     c: '#fff3b0', dur: 3.0, src: 'Hen announcing shes lain an egg.ogg' },
    frog:     { e: '🐸', n: 'قورباغه', c: '#b7e4c7', dur: 2.4, src: 'Single Frog Croak.oga' },
    elephant: { e: '🐘', n: 'فیل',     c: '#dee2ff', dur: 2.6, src: 'Elephant voice - trumpeting.ogg' },
    lion:     { e: '🦁', n: 'شیر',     c: '#ffd166', dur: 3.0, src: 'Lion raring-sound1TamilNadu178.ogg' },
    wolf:     { e: '🐺', n: 'گرگ',     c: '#cfd8dc', dur: 3.8, src: 'Wolf howls.ogg' },
    owl:      { e: '🦉', n: 'جغد',     c: '#e6ccb2', dur: 3.0, src: 'Strix aluco male.oga' },
  };
  const FARM = ['cat', 'dog', 'cow', 'rooster', 'sheep', 'duck', 'horse', 'hen'];
  const ALL = Object.keys(ANIMALS);

  const LEVELS = [
    { icon: '🏡', c: '#ffd6a5', type: 'explore', pool: ['cat', 'dog', 'cow', 'rooster', 'sheep', 'duck'] },
    { icon: '👂', c: '#caf0f8', type: 'quiz', choices: 2, rounds: 5, pool: FARM },
    { icon: '🃏', c: '#ffc8dd', type: 'memory', pairs: 4, pool: FARM },
    { icon: '🎯', c: '#d8f3dc', type: 'quiz', choices: 3, rounds: 5, pool: ALL },
    { icon: '🌑', c: '#dee2ff', type: 'shadow', choices: 3, rounds: 5, pool: ALL },
    { icon: '🎹', c: '#fff3b0', type: 'simon', pool: ['cat', 'dog', 'cow', 'duck'], lengths: [2, 2, 3, 3] },
    { icon: '🎤', c: '#e6ccb2', type: 'band', pool: ['lion', 'elephant', 'frog', 'dog', 'cat', 'rooster'] },
  ];

  const PRAISE = ['آفرین!', 'عالیه!', 'هورا!', 'باریکلا!', 'ایول!'];
  const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
  const fa = (n) => String(n).replace(/\d/g, (d) => FA_DIGITS[d]);

  // ---------------------------------------------------------------- helpers
  const $ = (s, el = document) => el.querySelector(s);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = (a) => a[(Math.random() * a.length) | 0];
  const h = (tag, attrs = {}, html = '') => { const el = document.createElement(tag); Object.assign(el, attrs); if (html) el.innerHTML = html; return el; };

  // ---------------------------------------------------------------- progress
  const KEY = 'sobhan-animal-game-v1';
  let progress = { unlocked: 0, done: [] };
  try { progress = Object.assign(progress, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (_) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch (_) {} };

  // ---------------------------------------------------------------- audio engine
  let ctx, master, sfxBus, musicBus;
  const buffers = {}, starts = {}, gains = {}, loading = {};
  const embeddedAudio = $('#embeddedAudio');
  const recordings = embeddedAudio ? JSON.parse(embeddedAudio.textContent) : null;
  let voice = null; // current animal sound

  function initAudio() {
    if (ctx) { if (ctx.state !== 'running') ctx.resume(); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(master);
    // load the first levels' animals first, the rest after
    [...LEVELS[0].pool, ...ALL].forEach(loadSound);
  }

  function loadSound(id) {
    if (loading[id]) return loading[id];
    const audioBytes = recordings
      ? Promise.resolve().then(() => Uint8Array.from(atob(recordings[id]), (byte) => byte.charCodeAt(0)).buffer)
      : fetch(`sounds/${id}.mp3`).then((response) => response.arrayBuffer());
    loading[id] = audioBytes
      .then((ab) => new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej)))
      .then((buf) => {
        buffers[id] = buf;
        // find where the real sound begins (skip leading silence) and normalise loudness
        const d = buf.getChannelData(0);
        let peak = 0;
        for (let i = 0; i < d.length; i += 4) { const v = Math.abs(d[i]); if (v > peak) peak = v; }
        const th = peak * 0.18;
        let s = 0;
        for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > th) { s = i; break; }
        starts[id] = Math.max(0, s / buf.sampleRate - 0.04);
        gains[id] = Math.min(5, 0.95 / (peak || 1));
      })
      .catch(() => { loading[id] = null; });
    return loading[id];
  }

  function stopAnimal() {
    if (!voice) return;
    const { src, g } = voice; voice = null;
    try {
      const t = ctx.currentTime;
      g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.08);
      src.stop(t + 0.1);
    } catch (_) {}
  }

  /** Plays a real animal recording; resolves when it has finished. */
  async function playAnimal(id, len) {
    initAudio();
    await loadSound(id);
    const buf = buffers[id];
    if (!buf) return;
    stopAnimal();
    const t = ctx.currentTime + 0.02;
    const L = Math.min(len || ANIMALS[id].dur, buf.duration - starts[id]);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const g = ctx.createGain();
    const v = gains[id];
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.03);
    g.gain.setValueAtTime(v, Math.max(t + 0.04, t + L - 0.3));
    g.gain.linearRampToValueAtTime(0, t + L);
    src.connect(g).connect(sfxBus);
    src.start(t, starts[id], L + 0.05);
    const me = { src, g }; voice = me;
    duckMusic(L);
    await wait(L * 1000);
    if (voice === me) voice = null;
  }

  function tone(freq, when = 0, dur = 0.5, { type = 'sine', vol = 0.3, bus } = {}) {
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = freq * 4; // marimba-ish overtone
    const g = ctx.createGain(), g2 = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g2.gain.setValueAtTime(vol * 0.25, t); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g).connect(bus || sfxBus); o2.connect(g2).connect(bus || sfxBus);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + 0.2);
  }

  const N = (semi) => 261.63 * Math.pow(2, semi / 12); // semitones from C4
  const sfx = {
    pop: () => tone(N(19), 0, 0.15, { vol: 0.2, type: 'triangle' }),
    right: () => [0, 4, 7, 12].forEach((s, i) => tone(N(12 + s), i * 0.09, 0.4, { vol: 0.25, type: 'triangle' })),
    wrong: () => { tone(N(4), 0, 0.25, { vol: 0.18, type: 'triangle' }); tone(N(0), 0.16, 0.35, { vol: 0.18, type: 'triangle' }); },
    fanfare: () => [[0, 0], [4, 0.15], [7, 0.3], [12, 0.45], [7, 0.62], [12, 0.78], [16, 0.95], [19, 1.1]]
      .forEach(([s, w]) => { tone(N(12 + s), w, 0.6, { vol: 0.22, type: 'triangle' }); tone(N(s), w, 0.6, { vol: 0.12 }); }),
  };

  // ---------------------------------------------------------------- background music (generated)
  let musicOn = true, musicPlaying = false, musicTimer = null, nextNote = 0, step = 0;
  const BPM = 112, STEP = 60 / BPM / 2; // eighth notes
  // cheerful pentatonic tune: two phrases, 32 steps; null = rest
  const MELODY = [12, null, 16, null, 19, 16, 21, null, 19, null, 16, 14, 12, null, null, null,
                  14, null, 16, 19, 21, null, 24, 21, 19, null, 16, null, 14, 16, 12, null];
  const BASS = [0, 7, 9, 5];

  function musicTick() {
    while (nextNote < ctx.currentTime + 0.15) {
      const when = nextNote - ctx.currentTime;
      const m = MELODY[step % 32];
      if (m !== null) tone(N(m), when, 0.35, { vol: 0.16, type: 'triangle', bus: musicBus });
      if (step % 4 === 0) {
        const b = BASS[Math.floor(step / 8) % 4];
        tone(N(b - 12), when, 0.5, { vol: 0.28, bus: musicBus });
      }
      if (step % 2 === 1) tone(N(31), when, 0.05, { vol: 0.03, type: 'square', bus: musicBus }); // tick
      nextNote += STEP; step++;
    }
  }
  function startMusic() {
    if (!ctx || !musicOn || musicPlaying) return;
    musicPlaying = true; nextNote = ctx.currentTime + 0.1;
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setTargetAtTime(0.55, ctx.currentTime, 0.3);
    musicTimer = setInterval(musicTick, 50);
  }
  function stopMusic() {
    if (!musicPlaying) return;
    musicPlaying = false; clearInterval(musicTimer);
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
  }
  function duckMusic(sec) {
    if (!musicPlaying) return;
    const t = ctx.currentTime;
    musicBus.gain.cancelScheduledValues(t);
    musicBus.gain.setTargetAtTime(0.18, t, 0.05);
    musicBus.gain.setTargetAtTime(0.55, t + sec, 0.3);
  }
  document.querySelectorAll('.music-toggle').forEach((b) => b.addEventListener('click', () => {
    musicOn = !musicOn;
    document.querySelectorAll('.music-toggle').forEach((x) => x.classList.toggle('off', !musicOn));
    if (musicOn && wantsMusic) startMusic(); else stopMusic();
  }));
  let wantsMusic = false;
  const setMusic = (on) => { wantsMusic = on; on ? startMusic() : stopMusic(); };

  // Optional Persian speech if the device has a Persian voice
  function say(text) {
    try {
      const v = speechSynthesis.getVoices().find((x) => /^fa/i.test(x.lang));
      if (!v) return;
      const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = 0.95; u.pitch = 1.2;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (_) {}
  }

  // ---------------------------------------------------------------- effects
  const fx = $('#fx');
  function confetti(n = 60) {
    const colors = ['#ff6b9a', '#ffd23f', '#2ec4b6', '#8e6cf0', '#ff9f1c', '#7bc96f'];
    for (let i = 0; i < n; i++) {
      const c = h('i', { className: 'confetti' });
      c.style.left = Math.random() * 100 + 'vw';
      c.style.background = pick(colors);
      c.style.animationDuration = 1.8 + Math.random() * 1.8 + 's';
      c.style.animationDelay = Math.random() * 0.4 + 's';
      fx.appendChild(c); setTimeout(() => c.remove(), 4200);
    }
  }
  function burst(el, chars = ['⭐', '✨', '🎵']) {
    const r = el.getBoundingClientRect();
    for (let i = 0; i < 8; i++) {
      const s = h('span', { className: 'burst', textContent: pick(chars) });
      const a = (i / 8) * Math.PI * 2;
      s.style.left = r.left + r.width / 2 - 20 + 'px'; s.style.top = r.top + r.height / 2 - 20 + 'px';
      s.style.setProperty('--dx', Math.cos(a) * 18 + 'vmin'); s.style.setProperty('--dy', Math.sin(a) * 18 + 'vmin');
      fx.appendChild(s); setTimeout(() => s.remove(), 950);
    }
  }
  function praise() {
    const word = pick(PRAISE);
    const p = h('div', { className: 'praise', textContent: word });
    document.body.appendChild(p); setTimeout(() => p.remove(), 1250);
    say(word.replace('!', ''));
  }

  // ---------------------------------------------------------------- screens
  let token = 0; // invalidates async flows when leaving a level
  function show(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  }
  document.querySelectorAll('[data-go="start"]').forEach((b) => b.addEventListener('click', () => { token++; stopAnimal(); setMusic(false); show('start'); }));

  $('#startBtn').addEventListener('click', () => {
    initAudio(); sfx.right();
    openMap();
  });

  function openMap() {
    token++; stopAnimal();
    const wrap = $('#levels'); wrap.innerHTML = '';
    LEVELS.forEach((lv, i) => {
      const locked = i > progress.unlocked;
      const b = h('button', { className: 'level' + (locked ? ' locked' : '') + (i === progress.unlocked && !progress.done.includes(i) ? ' current' : '') });
      b.style.setProperty('--c', lv.c);
      b.setAttribute('aria-label', 'مرحله ' + fa(i + 1));
      b.innerHTML = `<span>${lv.icon}</span><span class="num">${fa(i + 1)}</span>${progress.done.includes(i) ? '<span class="lstars">⭐⭐⭐</span>' : ''}`;
      b.addEventListener('click', () => {
        if (locked) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); sfx.wrong(); return; }
        sfx.pop(); startLevel(i);
      });
      wrap.appendChild(b);
    });
    show('map'); setMusic(true);
  }

  $('#backToMap').addEventListener('click', openMap);

  let curLevel = 0;
  function startLevel(i) {
    curLevel = i; token++;
    const lv = LEVELS[i];
    lv.pool.forEach(loadSound);
    show('game');
    const stage = $('#stage'); stage.innerHTML = '';
    setDots(0, 0);
    const my = token;
    setMusic(lv.type === 'band' || lv.type === 'explore');
    ({ explore, quiz, memory, shadow: quiz, simon, band })[lv.type](lv, stage, my);
  }

  function setDots(total, done) {
    const d = $('#dots'); d.innerHTML = '';
    for (let i = 0; i < total; i++) d.appendChild(h('i', { className: i < done ? 'on' : '' }));
  }

  async function levelWon() {
    const i = curLevel;
    if (!progress.done.includes(i)) progress.done.push(i);
    progress.unlocked = Math.max(progress.unlocked, Math.min(i + 1, LEVELS.length - 1));
    save();
    token++; stopAnimal(); setMusic(false);
    await wait(250);
    const last = i === LEVELS.length - 1;
    $('#winTitle').textContent = last ? 'قهرمان شدی سبحان! 🏆' : 'آفرین سبحان!';
    $('#winNext').style.display = last ? 'none' : '';
    show('win'); sfx.fanfare(); confetti(last ? 140 : 80);
    say(last ? 'آفرین سبحان، تو قهرمان شدی' : 'آفرین سبحان');
  }
  $('#winMap').addEventListener('click', () => { sfx.pop(); openMap(); });
  $('#winNext').addEventListener('click', () => { sfx.pop(); startLevel(Math.min(curLevel + 1, LEVELS.length - 1)); });

  function animalCard(id, extra = '') {
    const a = ANIMALS[id];
    const b = h('button', { className: 'card ' + extra });
    b.style.setProperty('--c', a.c);
    b.setAttribute('aria-label', a.n);
    b.innerHTML = `<span class="emo">${a.e}</span>`;
    b.dataset.id = id;
    return b;
  }

  function addHand(target, stage) {
    const hand = h('div', { className: 'hand', textContent: '👆' });
    stage.appendChild(hand);
    const place = () => {
      const r = target.getBoundingClientRect(), s = stage.getBoundingClientRect();
      hand.style.left = r.left - s.left + r.width * 0.45 + 'px';
      hand.style.top = r.top - s.top + r.height * 0.6 + 'px';
    };
    requestAnimationFrame(place);
    return hand;
  }

  // ---------------------------------------------------------------- level 1: explore the farm
  function explore(lv, stage, my) {
    const grid = h('div', { className: 'grid' });
    const heard = new Set();
    setDots(lv.pool.length, 0);
    lv.pool.forEach((id) => {
      const c = animalCard(id); c.style.setProperty('--size', '25vmin');
      c.addEventListener('click', async () => {
        if (hand) { hand.remove(); hand = null; }
        grid.querySelectorAll('.sing').forEach((x) => x.classList.remove('sing'));
        c.classList.add('sing'); burst(c, ['🎵', '🎶', '✨']);
        if (!heard.has(id)) { heard.add(id); c.classList.add('heard'); setDots(lv.pool.length, heard.size); }
        await playAnimal(id);
        c.classList.remove('sing');
        if (my === token && heard.size === lv.pool.length) { praise(); await wait(900); if (my === token) levelWon(); }
      });
      grid.appendChild(c);
    });
    stage.appendChild(grid);
    let hand = addHand(grid.firstChild, stage);
  }

  // ---------------------------------------------------------------- levels 2, 4, 5: who made that sound?
  async function quiz(lv, stage, my) {
    const isShadow = lv.type === 'shadow';
    const order = shuffle(lv.pool).slice(0, lv.rounds);
    setDots(lv.rounds, 0);
    for (let r = 0; r < lv.rounds; r++) {
      if (my !== token) return;
      const target = order[r];
      const options = shuffle([target, ...shuffle(lv.pool.filter((x) => x !== target)).slice(0, lv.choices - 1)]);
      stage.innerHTML = '';
      const speaker = h('button', { className: 'speaker', textContent: '🔊' });
      speaker.setAttribute('aria-label', 'دوباره گوش کن');
      const grid = h('div', { className: 'grid' });
      stage.append(speaker, grid);
      const size = lv.choices === 2 ? '30vmin' : '26vmin';
      let resolve; const answered = new Promise((res) => (resolve = res));
      let wrongs = 0, done = false;
      const playTarget = async () => {
        speaker.classList.add('playing');
        await playAnimal(target);
        speaker.classList.remove('playing');
      };
      speaker.addEventListener('click', playTarget);
      options.forEach((id) => {
        const c = animalCard(id, isShadow ? 'silhouette' : '');
        c.style.setProperty('--size', size);
        c.addEventListener('click', async () => {
          if (done) return;
          if (id === target) {
            done = true; stopAnimal(); speaker.classList.remove('playing');
            c.classList.remove('hint'); c.classList.add('right', 'revealed', 'sing');
            grid.querySelectorAll('.card').forEach((x) => x !== c && x.classList.add('dim'));
            sfx.right(); burst(c); praise(); setDots(lv.rounds, r + 1);
            await wait(400); await playAnimal(target, 1.6);
            resolve();
          } else {
            wrongs++; sfx.wrong();
            c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake', 'dim');
            if (isShadow) c.classList.add('revealed');
            // after a mistake, gently wiggle the right animal so the child is never stuck
            grid.querySelector(`[data-id="${target}"]`).classList.add('hint');
            await wait(500); if (!done) playTarget();
          }
        });
        grid.appendChild(c);
      });
      await wait(r === 0 ? 700 : 350);
      if (my !== token) return;
      playTarget();
      await answered;
      await wait(500);
    }
    if (my === token) levelWon();
  }

  // ---------------------------------------------------------------- level 3: memory pairs with sounds
  function memory(lv, stage, my) {
    const ids = shuffle(lv.pool).slice(0, lv.pairs);
    const deck = shuffle([...ids, ...ids]);
    const grid = h('div', { className: 'grid' });
    grid.style.maxWidth = '110vmin';
    let open = [], matched = 0, busy = false;
    setDots(lv.pairs, 0);
    deck.forEach((id) => {
      const a = ANIMALS[id];
      const c = h('button', { className: 'card mcard' });
      c.style.setProperty('--c', a.c);
      c.innerHTML = `<div class="inner"><div class="face back">🎵</div><div class="face front"><span class="emo">${a.e}</span></div></div>`;
      c.dataset.id = id;
      c.addEventListener('click', async () => {
        if (busy || c.classList.contains('flipped')) return;
        c.classList.add('flipped'); sfx.pop();
        playAnimal(id, 1.6);
        open.push(c);
        if (open.length < 2) return;
        busy = true;
        const [x, y] = open; open = [];
        await wait(900);
        if (my !== token) return;
        if (x.dataset.id === y.dataset.id) {
          x.classList.add('done'); y.classList.add('done');
          sfx.right(); burst(y); matched++; setDots(lv.pairs, matched);
          if (matched === lv.pairs) { praise(); await wait(1100); if (my === token) levelWon(); return; }
          praise();
        } else {
          sfx.wrong(); await wait(300);
          x.classList.remove('flipped'); y.classList.remove('flipped');
        }
        busy = false;
      });
      grid.appendChild(c);
    });
    stage.appendChild(grid);
  }

  // ---------------------------------------------------------------- level 6: musical copy-me
  const SIMON_NOTES = [0, 4, 7, 12]; // C E G C
  async function simon(lv, stage, my) {
    const turn = h('div', { className: 'turn', textContent: '👂' });
    const grid = h('div', { className: 'grid' });
    grid.style.maxWidth = '90vmin';
    stage.append(turn, grid);
    const pads = lv.pool.map((id, i) => {
      const c = animalCard(id); c.style.setProperty('--size', '27vmin'); c.dataset.i = i;
      grid.appendChild(c); return c;
    });
    const flash = async (i, len = 0.9) => {
      const c = pads[i];
      c.classList.add('lit', 'sing');
      tone(N(12 + SIMON_NOTES[i]), 0, 0.6, { vol: 0.22, type: 'triangle' });
      await playAnimal(lv.pool[i], len);
      c.classList.remove('lit', 'sing');
    };
    let input = null; // function receiving pad index while it's the child's turn
    pads.forEach((c, i) => c.addEventListener('click', () => { if (input) input(i); }));
    setDots(lv.lengths.length, 0);
    await wait(700);
    for (let r = 0; r < lv.lengths.length; r++) {
      const seq = Array.from({ length: lv.lengths[r] }, () => (Math.random() * pads.length) | 0);
      for (let k = 1; k < seq.length; k++) if (seq[k] === seq[k - 1] && Math.random() < 0.7) seq[k] = (seq[k] + 1) % pads.length;
      let ok = false;
      while (!ok) {
        if (my !== token) return;
        // listen
        turn.textContent = '👂'; turn.classList.remove('bounce');
        await wait(500);
        for (const i of seq) { if (my !== token) return; await flash(i); await wait(250); }
        // your turn
        turn.textContent = '👆'; turn.classList.add('bounce');
        ok = await new Promise((res) => {
          let pos = 0, locked = false;
          input = async (i) => {
            if (locked) return;
            if (i === seq[pos]) {
              pos++;
              if (pos === seq.length) { locked = true; input = null; await flash(i, 0.7); res(true); }
              else { locked = true; await flash(i, 0.7); locked = false; }
            } else {
              locked = true; input = null; stopAnimal(); sfx.wrong();
              pads[i].classList.remove('shake'); void pads[i].offsetWidth; pads[i].classList.add('shake');
              await wait(900); res(false);
            }
          };
        });
        input = null;
      }
      if (my !== token) return;
      turn.textContent = '⭐'; sfx.right(); praise(); setDots(lv.lengths.length, r + 1);
      await wait(1300);
    }
    if (my === token) levelWon();
  }

  // ---------------------------------------------------------------- level 7: animal concert
  const XYLO = [
    [0, '#ff5d73'], [2, '#ff9f1c'], [4, '#ffd23f'], [5, '#7bc96f'], [7, '#2ec4b6'], [9, '#4ea8de'], [11, '#8e6cf0'], [12, '#ff6bd6'],
  ];
  function band(lv, stage, my) {
    let taps = 0, trophyShown = false;
    const GOAL = 14;
    setDots(7, 0);
    const animals = h('div', { className: 'band-animals' });
    lv.pool.forEach((id) => {
      const c = animalCard(id);
      c.addEventListener('click', () => {
        c.classList.add('sing'); burst(c, ['🎵', '🎶']);
        playAnimal(id, 1.8).then(() => c.classList.remove('sing'));
        count();
      });
      animals.appendChild(c);
    });
    const xylo = h('div', { className: 'xylo' });
    XYLO.forEach(([s, col], i) => {
      const b = h('button');
      b.style.setProperty('--c', col);
      b.style.height = 26 - i * 1.8 + 'vmin';
      b.setAttribute('aria-label', 'نت');
      const hit = (e) => {
        e.preventDefault();
        tone(N(12 + s), 0, 0.9, { vol: 0.3, type: 'triangle' });
        b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 120);
        count();
      };
      b.addEventListener('pointerdown', hit);
      xylo.appendChild(b);
    });
    stage.append(animals, xylo);
    function count() {
      taps++;
      setDots(7, Math.min(7, Math.floor((taps / GOAL) * 7)));
      if (taps >= GOAL && !trophyShown && my === token) {
        trophyShown = true; sfx.right(); confetti(40);
        const t = h('button', { className: 'trophy', textContent: '🏆' });
        t.setAttribute('aria-label', 'جایزه');
        t.addEventListener('click', levelWon);
        stage.appendChild(t);
      }
    }
  }

  // ---------------------------------------------------------------- credits
  const list = $('#creditList');
  ALL.forEach((id) => {
    const a = ANIMALS[id];
    const li = h('li');
    li.innerHTML = `${a.e} <a href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(a.src.replace(/ /g, '_'))}" target="_blank" rel="noopener">${a.src}</a>`;
    list.appendChild(li);
  });
  $('#creditsBtn').addEventListener('click', () => $('#credits').showModal());

  // keep the audio context alive on iOS after the page returns to foreground
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) { stopMusic(); stopAnimal(); }
    else { ctx.resume(); if (wantsMusic) startMusic(); }
  });
  if ('speechSynthesis' in window) speechSynthesis.getVoices();
})();

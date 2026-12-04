// The learning plan: from the first look at a piece to performing it.
// Pure functions (no DOM), so the Node tests can run them too.
//
// Where each section stands is worked out from what the app has heard: full takes (notes right per
// hand, stops, tempo, touch) and guided-practice results (which bars went clean three times in a row,
// with which hand, at what fraction of the goal tempo). The plan is an ordered list of steps a
// teacher would give; the current step is the first one not done and not skipped.

export const STAGES = ['new', 'notes', 'together', 'tempo', 'music', 'polished'];
export const STAGE_LABEL = {
  new: 'Learning the notes', notes: 'Hands together', together: 'Playing without stopping',
  tempo: 'Building to tempo', music: 'Shaping the music', polished: 'Ready to perform',
};
export const PHASES = [
  ['start', 'Before you play'], ['learn', 'Learning the notes, section by section'], ['tempo', 'Up to tempo'],
  ['music', 'Making music'], ['perform', 'Performing'],
];
const FLOW = new Set(['stop_and_go', 'breakdown', 'hesitation', 'restart', 'going_back', 'lost_place']);
const si = (s) => STAGES.indexOf(s);

// What to stop for, and what to mention afterwards, at each stage. Early on the only things worth
// interrupting for are notes being learned wrong and getting lost; hesitations and stops are a
// normal part of learning notes, and dynamics wait until the notes are secure.
const LEARN_STOPS = ['misread', 'missed_key_sig', 'missed_accidental', 'carried_accidental', 'lost_place'];
export const POLICY = {
  new: { stop: LEARN_STOPS, show: ['pitch', 'missing'], later: 'how steady, how fast and how loud: we get to those once the notes are right' },
  notes: { stop: [...LEARN_STOPS, 'position_shift', 'hand_dropout'], show: ['pitch', 'missing', 'repeat'], later: 'tempo, stops and dynamics: those come once both hands are secure' },
  together: { stop: [...LEARN_STOPS, 'position_shift', 'hand_dropout', 'stop_and_go', 'going_back', 'breakdown', 'restart'], show: ['pitch', 'missing', 'repeat', 'flow', 'rhythm'], later: 'dynamics and voicing: next, once it flows' },
  tempo: { level: 'balanced' },
  music: { level: 'balanced' },
  polished: { level: 'flow' },
};

export function newJourney() { return { declared: null, bars: {}, secTakes: {}, done: {}, skipped: {}, goalBpm: null, days: [], startedAt: Date.now(), quiz: {}, tryout: {}, memory: {} }; }

const sectionOf = (meta, bar) => meta.sections.find((s) => bar >= s.from && bar <= s.to);
const barsOf = (s) => Array.from({ length: s.to - s.from + 1 }, (_, i) => s.from + i);
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const dayOf = (t) => new Date(t).toDateString();

// ---------- recording what happened ----------
// A full take (live or uploaded). goalSpw: seconds per whole note at the goal tempo.
export function recordTake(J, meta, take, goalSpw) {
  if (!take?.coverage || !take.barStats) return [];
  const touched = [];
  const day = dayOf(take.at || Date.now());
  if (!J.days.includes(day)) J.days.push(day);
  for (const sec of meta.sections) {
    const st = Object.values(take.barStats).filter((o) => o.bar >= sec.from && o.bar <= sec.to);
    const bars = new Set(st.map((o) => o.bar));
    const n = sec.to - sec.from + 1;
    if (bars.size < Math.min(n, Math.max(2, Math.ceil(n * 0.5)))) continue;
    const sum = (f) => st.reduce((a, o) => a + f(o), 0);
    const expR = sum((o) => o.exp[0]), expL = sum((o) => o.exp[1]);
    const accR = expR ? sum((o) => o.hit[0]) / expR : 1, accL = expL ? sum((o) => o.hit[1]) / expL : 1;
    const acc = (expR + expL) ? sum((o) => o.hit[0] + o.hit[1]) / (expR + expL) : 0;
    const inSec = take.mistakes.filter((m) => m.conf >= 0.6 && m.bar >= sec.from && m.bar <= sec.to);
    const rec = {
      at: take.at || Date.now(), bars: bars.size, acc, accR, accL,
      flow: inSec.filter((m) => FLOW.has(m.type)).length / bars.size,
      pitch: inSec.filter((m) => m.cat === 'pitch').length / bars.size,
      tempo: take.spw && goalSpw ? Math.min(1.2, goalSpw / take.spw) : null,
      touch: inSec.filter((m) => m.cat === 'touch').length,
      stops: inSec.filter((m) => m.type === 'breakdown').length,
    };
    // one hand alone: the take counts as hands-separate practice for that hand
    const hand = accR > 0.8 && accL < 0.15 ? 'R' : accL > 0.8 && accR < 0.15 ? 'L' : null;
    if (hand) { rec.hand = hand; for (const b of bars) bump(J, b, hand, Math.min(1, rec.tempo || 0.5)); }
    else (J.secTakes[sec.id] ||= []).unshift(rec);
    if (J.secTakes[sec.id]) J.secTakes[sec.id] = J.secTakes[sec.id].slice(0, 6);
    touched.push(sec.id);
  }
  return touched;
}
function bump(J, bar, hands, pct) {
  const o = (J.bars[bar] ||= {});
  o[hands] = Math.max(o[hands] || 0, pct);
}
// Three clean tries in a row in guided practice, on bars fromBar..toBar, with these hands, at pct of goal tempo.
export function recordPractice(J, { fromBar, toBar, hands, pct }) {
  for (let b = fromBar; b <= toBar; b++) bump(J, b, hands === 'both' ? 'both' : hands, pct);
  const day = dayOf(Date.now()); if (!J.days.includes(day)) J.days.push(day);
}

// ---------- where each section stands ----------
export function sectionState(meta, J, sec, ctx = {}) {
  const src = meta.same?.[sec.id] ? meta.sections.find((s) => s.id === meta.same[sec.id]) : null;
  const frac = (key, min = 0.5) => {
    const bs = barsOf(sec);
    return bs.filter((b) => (J.bars[b]?.[key] || 0) >= min || (key !== 'both' && (J.bars[b]?.both || 0) >= min)).length / bs.length;
  };
  const m = { hsR: frac('R'), hsL: frac('L'), ht: frac('both') };
  // a section that repeats another's notes inherits its hands-separate work
  if (src) { const s2 = sectionState(meta, J, src, ctx); if (si(s2.stage) >= si('together')) { m.hsR = Math.max(m.hsR, 1); m.hsL = Math.max(m.hsL, 1); } }
  const takes = J.secTakes[sec.id] || [];
  const last = takes[0];
  m.takes = takes.length;
  m.acc = takes.length ? median(takes.slice(0, 3).map((t) => t.acc)) : 0;
  m.flow = last?.flow ?? null; m.tempo = last?.tempo ?? null; m.touch = last?.touch ?? null; m.pitch = last ? median(takes.slice(0, 3).map((t) => t.pitch)) : null;
  let stage;
  if (m.acc < 0.6 && m.ht < 0.75) stage = m.hsR >= 0.75 && m.hsL >= 0.75 ? 'notes' : 'new';
  else if (m.acc < 0.9 && m.ht < 0.75) stage = 'notes';
  else if (!last || m.acc < 0.9 || m.pitch > 0.25) stage = last ? 'notes' : 'together';
  else if (m.flow > 0.12) stage = 'together';
  else if (m.tempo != null && m.tempo < 0.85) stage = 'tempo';
  else if (m.touch > 0 || !ctx.volCal) stage = 'music';
  else stage = 'polished';
  return { sec, stage, label: STAGE_LABEL[stage], m };
}
export function allStates(meta, J, ctx) { return meta.sections.map((s) => sectionState(meta, J, s, ctx)); }
export function policyFor(meta, J, ctx, bar) {
  const sec = sectionOf(meta, bar); if (!sec) return null;
  return POLICY[sectionState(meta, J, sec, ctx).stage];
}

// ---------- the plan ----------
const TEACHER = (text) => ({ kind: 'teacher', text });
const STUDY = (cite, text, url) => ({ kind: 'study', cite, text, url });

export function buildPlan(meta, J, ctx = {}) {
  const states = Object.fromEntries(allStates(meta, J, ctx).map((s) => [s.sec.id, s]));
  const order = (meta.learnOrder || meta.sections.map((s) => s.id)).map((id) => meta.sections.find((s) => s.id === id)).filter(Boolean);
  const goal = J.goalBpm || meta.tempo?.bpm;
  const S = [];
  const add = (st) => S.push(st);
  const atLeast = (id, stage) => si(states[id].stage) >= si(stage);
  const rng = (s) => `bars ${s.from}–${s.to}`;
  const Rng = (s) => `Bars ${s.from}–${s.to}`;
  const comfy = J.declared === 'comfortable' || J.declared === 'some';
  const anyTake = Object.keys(J.secTakes).length > 0;

  // ---- before playing
  if (comfy) add({ id: 'diagnose', phase: 'start', title: 'Play it for me, as far as you can',
    how: `Play from the beginning, or from wherever you're comfortable, at whatever tempo works. Don't stop to fix things. I'll listen and work out where each section stands, then pick up the plan from there.`,
    why: 'A teacher hears you play before deciding what to work on.', ev: TEACHER('How lessons usually start with a student who already knows some of a piece.'),
    action: { kind: 'play', from: 1 }, auto: anyTake });
  add({ id: 'listen', phase: 'start', title: 'Listen to a great recording, following the score',
    how: (meta.recordings?.length ? `Listen to ${meta.recordings[0].who}'s recording (links below) with the score open on the left, following bar by bar. ` : `Listen to a professional recording with the score open on the left, following bar by bar. `) +
      (meta.listenQuiz?.length ? `Then take the listening check: I'll ask ${meta.listenQuiz.length} questions about what you heard, and you answer by tapping the bar in the score.` : ''),
    why: 'It is much easier to learn a passage when you already know how it should sound, and following the score while you listen teaches you to find your place in it.', ev: TEACHER('Standard teacher advice before learning a new piece.'),
    action: { kind: meta.listenQuiz?.length ? 'quiz' : 'listen', quiz: 'listenQuiz', recordings: true }, manual: !meta.listenQuiz?.length });
  if (!comfy || !anyTake) {
    add({ id: 'map', phase: 'start', title: 'Map the piece: find where each section starts',
      how: `The piece falls into ${meta.sections.length} sections. I'll name each one and you find where it starts by tapping the bar in the score. Look for changes in the markings, the texture and the melody. Mark them in your own copy as you go.`,
      why: 'Knowing the structure gives you places to start from and makes the piece easier to memorize.', ev: TEACHER('Common teacher practice.'),
      action: { kind: 'quiz', quiz: 'map' } });
    const hard = meta.sections.filter((s) => s.hard);
    if (hard.length) add({ id: 'hard', phase: 'start', title: 'Try the hard passages once, to see where you stand',
      how: `Sight-read the opening bars of each hard passage once, slowly, with both hands: ${hard.map((s) => `${Rng(s)} (${s.name.toLowerCase()})`).join(', ')}. Don't practice them yet. I'll listen and tell you which one needs the most work. We'll start on them early instead of leaving them for last.`,
      why: 'Hard passages need more days of practice than easy ones; starting them last means they are never as secure.', ev: TEACHER('Common teacher practice.'),
      action: { kind: 'tryout', secs: hard.map((s) => s.id) }, auto: hard.every((s) => J.tryout?.[s.id]) });
    add({ id: 'fingering', phase: 'start', title: 'Choose a fingering, write it in, and test it',
      how: `Work out a fingering for bars ${order[0].from}–${Math.min(order[0].to, order[0].from + 3)} and pencil it in, especially where the hand changes position.` + (meta.voices ? ' In this étude the right-hand melody mostly goes to fingers 4 and 5, with the inner notes under it.' : '') + ` Then play those bars with the right hand, slowly, using exactly that fingering, three times clean. I can hear the notes but not your fingers, so the fingering itself is on you: if a spot keeps breaking, change the fingering there before you go on.`,
      why: 'Changing a fingering after it is learned means learning the passage twice.', ev: TEACHER('Common teacher practice.'),
      action: { kind: 'practice', from: order[0].from, to: Math.min(order[0].to, order[0].from + 3), hands: 'R', pct: 0.4 } });
  }

  // ---- section by section
  let firstHT = true, learned = 0, interleaveAdded = false;
  for (let k = 0; k < order.length; k++) {
    const s = order[k], st = states[s.id];
    const twin = meta.same?.[s.id];
    if (!twin) {
      add({ id: 'R:' + s.id, phase: 'learn', sec: s.id, title: `${Rng(s)}: right hand alone, slowly`,
        how: (s.R ? s.R + ' ' : '') + `Play with the click at ♪ = ${Math.round(goal * 0.5)}. Each time you stop for a second, I check that try. Three clean in a row and I speed it up a notch.`,
        why: 'One hand at a time lets you get the notes, rhythm and fingering right before you have to coordinate both hands.',
        ev: TEACHER('Very common teacher advice for a new piece. I have not found a strong study comparing hands-separate with hands-together learning, so treat it as a teacher\'s judgment.'),
        action: { kind: 'practice', from: s.from, to: s.to, hands: 'R', pct: 0.5 },
        auto: st.m.hsR >= 0.75 || atLeast(s.id, 'notes') });
      add({ id: 'L:' + s.id, phase: 'learn', sec: s.id, title: `${Rng(s)}: left hand alone, slowly`,
        how: (s.L ? s.L + ' ' : '') + `Same as the right hand: with the click at ♪ = ${Math.round(goal * 0.5)}, three clean in a row to move on.`,
        why: 'The left hand is usually the one that is less secure when the hands go together.', ev: TEACHER('Common teacher practice.'),
        action: { kind: 'practice', from: s.from, to: s.to, hands: 'L', pct: 0.5 },
        auto: st.m.hsL >= 0.75 || atLeast(s.id, 'notes') });
    }
    add({ id: 'HT:' + s.id, phase: 'learn', sec: s.id, title: `${Rng(s)}: hands together, slowly`,
      how: `Now both hands, still slowly: ♪ = ${Math.round(goal * 0.5)} with the click. Stop before a note you're unsure of rather than play it wrong. Three clean in a row to speed up.`,
      why: 'Slow and correct builds the right movements; fast and wrong builds the wrong ones.', ev: TEACHER('Common teacher practice.'),
      action: { kind: 'practice', from: s.from, to: s.to, hands: 'both', pct: 0.5 },
      auto: st.m.ht >= 0.75 || atLeast(s.id, 'together') });
    if (firstHT) {
      firstHT = false;
      add({ id: 'mental', phase: 'learn', sec: s.id, title: `Play ${rng(s)} in your head, then from memory`,
        how: `Away from the keys, look at the score and imagine playing it: hear the notes, feel which fingers go down. A few minutes is enough. Then I'll hide the score and you play ${rng(s)} from memory, slowly. I'll tell you how much of it you got.`,
        why: 'It adds practice without the piano, though it does not replace playing. Playing it from memory afterwards shows what stuck.',
        ev: STUDY('Bernardi et al. (2013), Frontiers in Human Neuroscience', 'In expert pianists, mental practice improved performance of challenging passages, but less than physical practice did.', 'https://doi.org/10.3389/fnhum.2013.00451'),
        action: { kind: 'memory', from: s.from, to: s.to }, auto: !!J.memory?.[s.id] });
    }
    add({ id: 'FLOW:' + s.id, phase: 'learn', sec: s.id, title: `${Rng(s)}: play it through without stopping`,
      how: `Play ${rng(s)} at a slow, steady tempo and keep going through any mistake. I'll only stop you if you get lost or play a note you've learned wrong. Afterwards we'll fix the spots that broke.`,
      why: 'Stopping to fix every slip trains you to stop. The fixing happens afterwards, on the spot itself.', ev: TEACHER('Common teacher practice.'),
      action: { kind: 'play', from: s.from, to: s.to },
      auto: atLeast(s.id, 'tempo') });
    if (atLeast(s.id, 'together')) learned++;
    if (k === 0) add({ id: 'rest1', phase: 'learn', title: `Tomorrow: play ${rng(s)} once, cold`,
      how: `When ${rng(s)} go cleanly hands together, stop for the day. Tomorrow, before anything else, play it once without warming up. I'll check how much held overnight. Short sessions on several days work better than one long one.`,
      why: 'Skills settle between sessions, and the first try of the day shows what has really been learned.', ev: TEACHER('Common teacher advice.'),
      action: { kind: 'play', from: s.from, to: s.to }, auto: (J.secTakes[s.id] || []).some((t) => J.days.length >= 2 && dayOf(t.at) !== J.days[0] && t.acc >= 0.85) });
    if (k >= 1 && !interleaveAdded) {
      interleaveAdded = true;
      const a = order[k - 1];
      add({ id: 'interleave', phase: 'learn', title: `Mix it up: switch between ${rng(a)} and ${rng(s)}`,
        how: `Instead of practicing one section until you're tired of it, switch: ${rng(a)} until it's clean three times, then ${rng(s)}, then back to each once more. I'll tell you when to switch. Keep doing this whenever you have two or more sections on the go.`,
        why: 'Switching between passages feels harder in the moment but tends to stick better.',
        ev: STUDY('Carter & Grahn (2016), Frontiers in Psychology', 'Ten advanced clarinetists practiced some pieces in blocks and others interleaved (switching every 3 minutes). Where expert ratings differed, the interleaved pieces were rated higher, though results varied between raters. A small study.', 'https://doi.org/10.3389/fpsyg.2016.01251'),
        action: { kind: 'alternate', secs: [a.id, s.id] } });
    }
    for (const a of order.slice(0, k)) {
      if (a.to + 1 === s.from || s.to + 1 === a.from) {
        const [x, y] = a.to + 1 === s.from ? [a, s] : [s, a];
        add({ id: `join:${x.id}-${y.id}`, phase: 'learn', title: `Join bar ${x.to} into bar ${y.from}`,
          how: `The seam between sections is where things fall apart. Practice bars ${Math.max(x.from, x.to - 1)}–${Math.min(y.to, y.from + 1)} across the join, slowly, until it's as secure as the rest.`,
          why: 'Joins get less practice than the sections on either side.', ev: TEACHER('Common teacher practice.'),
          action: { kind: 'practice', from: Math.max(x.from, x.to - 1), to: Math.min(y.to, y.from + 1), hands: 'both', pct: 0.6 },
          auto: atLeast(x.id, 'tempo') && atLeast(y.id, 'tempo') });
      }
    }
  }
  add({ id: 'whole', phase: 'learn', title: 'Play the whole piece through, slowly',
    how: 'Every section is in your hands now. Play the whole piece at a comfortable tempo without stopping. I\'ll note what breaks and we\'ll fix those spots.',
    why: 'Sections learned on their own need to be put in order.', ev: TEACHER('Common teacher practice.'),
    action: { kind: 'play', from: 1 }, auto: Object.values(states).every((s) => si(s.stage) >= si('tempo')) });

  // ---- tempo
  add({ id: 'goal', phase: 'tempo', title: 'Choose your goal tempo',
    how: meta.tempo ? `${meta.tempo.note} Pick a goal; you can change it any time.` : 'Pick a goal tempo; you can change it any time.',
    why: 'Speeding up works best toward a fixed target.', ev: TEACHER('Common teacher practice.'),
    action: { kind: 'goal' }, auto: !!J.goalBpm });
  for (const s of order) {
    const st = states[s.id];
    add({ id: 'TEMPO:' + s.id, phase: 'tempo', sec: s.id, title: `${Rng(s)}: up to ♪ = ${goal}`,
      how: `With the click, starting a little under your current tempo. Three clean in a row and I move the click up. If it gets messy, I drop back. ${st.m.tempo ? `Last time you played this section at about ♪ = ${Math.round(goal * st.m.tempo)}.` : ''}`,
      why: 'Small, clean steps up keep the notes right as the tempo rises.', ev: TEACHER('Common teacher practice.'),
      action: { kind: 'practice', from: s.from, to: s.to, hands: 'both', pct: Math.max(0.6, Math.min(0.9, (st.m.tempo || 0.6))) },
      auto: atLeast(s.id, 'music') });
  }

  // ---- music
  add({ id: 'cal', phase: 'music', title: 'Calibrate soft and loud for your piano',
    how: 'Play a few bars as softly as you can, then as loudly as you would play ff. Then I can tell you when a passage doesn\'t match its marking.',
    why: 'What counts as p or f depends on your piano, your room and where the device sits.', ev: TEACHER('Needed for the app to judge dynamics.'),
    action: { kind: 'calibrate' }, auto: !!ctx.volCal });
  add({ id: 'dyn', phase: 'music', title: 'Follow every dynamic marking',
    how: 'Play the whole piece and make the markings obvious: really soft where it says p or pp, real weight at f and ff. I\'ll tell you which bars didn\'t match.',
    why: 'Dynamics are most of the expression in this music.', ev: TEACHER('Common teacher practice.'),
    action: { kind: 'play', from: 1 }, auto: Object.values(states).every((s) => si(s.stage) >= si('polished')) });
  if (meta.voices) add({ id: 'voice', phase: 'music', title: 'Make the melody sing over the inner notes',
    how: `In ${rng(order[0])} the right hand plays the melody and soft inner notes together. Practice the right hand alone with the melody loud and the inner notes almost silent, then bring the inner notes up just enough to be heard. I'll tell you when the melody doesn't stand out.`,
    why: 'The melody is what the listener follows; the inner notes are the background.', ev: TEACHER('Common teacher practice for this étude.'),
    action: { kind: 'practice', from: order[0].from, to: order[0].to, hands: 'R', pct: 0.8 }, manual: true });
  add({ id: 'listen2', phase: 'music', title: 'Listen again, this time to the shaping',
    how: 'Go back to the recordings and listen only for timing and shape: where the pianist pushes forward and holds back, how long they wait before a new phrase, how the climax is built.' + (meta.shapeQuiz?.length ? ` Then a check: I'll ask where the score tells you to push on or hold back, and you tap the bar.` : ' Then decide what you want to do in those places.'),
    why: 'Now that you know the notes, you hear things you missed the first time.', ev: TEACHER('Common teacher practice.'),
    action: { kind: meta.shapeQuiz?.length ? 'quiz' : 'listen', quiz: 'shapeQuiz', recordings: true }, manual: !meta.shapeQuiz?.length });
  add({ id: 'record', phase: 'music', title: 'Hear yourself as a listener: where did it go wrong?',
    how: 'Play the whole piece. Afterwards, before I show you anything, tap every bar where you think something went wrong (a slip, a stumble, a balance or dynamic you didn\'t like), then press Compare. I\'ll show you what you caught and what you missed.',
    why: 'You can only fix what you can hear yourself. Players often miss their own slips while playing.', ev: TEACHER('Common teacher practice.'),
    action: { kind: 'selfcheck', from: 1 }, auto: !!J.selfcheck });

  // ---- performing
  add({ id: 'runs', phase: 'perform', title: 'Three run-throughs, on three different days',
    how: 'Once a day, play it top to bottom as if for an audience: no stopping, no going back. I\'ll only stop you if you get lost.',
    why: 'A performance has no second chances; practice that.', ev: TEACHER('Common teacher practice.'),
    action: { kind: 'play', from: 1, perform: true }, auto: (J.runs || []).length >= 3 });
  add({ id: 'audience', phase: 'perform', title: 'Play it for someone',
    how: 'Play it for a friend, family member or teacher, or on a video call. Nerves change how you play; the only way to get used to them is to play for people.',
    why: 'Playing for someone is a different skill from playing alone.', ev: TEACHER('Common teacher practice.'),
    action: { kind: 'none' }, manual: true });

  // status
  for (const st of S) {
    st.status = J.done[st.id] || st.auto ? 'done' : J.skipped[st.id] ? 'skipped' : 'todo';
  }
  return S;
}
export function currentStep(plan) { return plan.find((s) => s.status === 'todo') || null; }

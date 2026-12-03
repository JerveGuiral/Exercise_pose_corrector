import type { AngleLabel, Exercise, Fault, ReadContext, Reading } from './exercises';
import { PoseSmoother } from './filters';
import type { Pt } from './landmarks';
import { SegmentLengths } from './depth';
import { MIN_QUALITY, detectFacing, lowQualityHint, trackingQuality } from './setup';
import { type SpeechKind, TalkPolicy, isAlways } from './talk';
import { type SessionRecord, type WorkoutSettings, formatDuration } from './models';

export type Tone = 'info' | 'good' | 'bad';
export type Signal = 'clean' | 'faulty' | 'partial' | 'setDone' | 'workoutDone';

/** One captured skeleton frame: [x, y, score] × 17 flattened, plus the joints flagged red. */
export type ClipFrame = { pts: number[]; hl: number[] };
/** A recorded rep as skeleton frames only. No video is ever stored. */
export type RepClip = { score: number; faults: string[]; frames: ClipFrame[] };

/** Skeleton capture rate for rep replays (~15 fps) and per-rep cap (~6 s). */
const CLIP_FRAME_MS = 66;
const CLIP_MAX_FRAMES = 90;
const CLIP_LEAD_FRAMES = 6;

/** Frames a fault must persist before it counts, to ignore tracking jitter. */
const FAULT_FRAMES = 4;
/** The screen around the camera refreshes at most this often; the skeleton itself updates every frame. */
const UI_FRAME_MS = 120;

/**
 * Turns a stream of body keypoints into reps, holds, scores and coaching.
 * Pure TypeScript with no React Native imports, so it is unit tested in Node.
 */
export class WorkoutEngine {
  readonly exercise: Exercise;
  readonly settings: WorkoutSettings;
  onSpeak?: (message: string, force: boolean) => void;
  onSignal?: (signal: Signal) => void;
  /** Called with the new good-posture baseline after calibrating, so it can be saved. */
  onCalibrated?: (baseline: number) => void;
  /** Posture monitor: length of the session in minutes (desk mode can make it longer). */
  monitorMinutes: number;
  /** Posture monitor: slouch this long before an alert, then at most one alert per alertEveryMs. */
  alertAfterMs = 8000;
  alertEveryMs = 20000;
  readonly ctx: ReadContext = {};
  /** Decides which coaching lines are worth saying (see talk.ts). */
  readonly talk: TalkPolicy;
  /** Pip's latest coaching line for the chat bubble: only lines Pip decided to say. */
  pip: { text: string; tone: Tone; seq: number; at: number } | null = null;
  private pipSeq = 0;
  private lens = new SegmentLengths();
  /** Fault ids seen in each of the last 3 scored reps. */
  private recentReps: string[][] = [];
  /** Reps until a fault may be mentioned again. */
  private cooldown: Record<string, number> = {};
  /** Faults Pip corrected → clean reps since; 3 in a row earns a "Better!". */
  private watching: Record<string, number> = {};
  /** The live cue for each fault ("Push your knees out"), for corrections at rep end. */
  private faultMsgs: Record<string, string> = {};
  private partialRun = 0;

  // Session
  counting = false;
  resting = false;
  finished = false;
  reps = 0;
  setReps = 0;
  currentSet = 1;
  partials = 0;
  breaks = 0;
  scores: number[] = [];
  tally: Record<string, number> = {};
  activeMs = 0;
  holdMs = 0;
  totalHoldMs = 0;
  goodMs = 0;
  badMs = 0;
  bestStreakMs = 0;

  // Live display
  banner = 'Get into position';
  tone: Tone = 'info';
  rom = 0;
  romHit = false;
  points: Pt[] | null = null;
  highlighted = new Set<number>();
  activeFaults = new Set<string>();
  labels: AngleLabel[] = [];
  /** True when the exercise can judge the current frame (the person is in position). */
  positioned = false;
  /** 0..1 confidence in the joints this exercise needs. Below MIN_QUALITY, form isn't judged. */
  quality = 1;
  /** Reps counted but not scored because tracking was too unsure to judge form fairly. */
  unscored = 0;
  private repSeen = 0;
  private repLow = 0;
  /** Increments on every change (every camera frame); drives the live skeleton. */
  version = 0;
  /** Increments at most every UI_FRAME_MS, or right away when something visible changes. */
  uiVersion = 0;
  private lastUiMs = -1e9;
  private uiDirty = true;

  // Rep replays
  bestClip: RepClip | null = null;
  worstClip: RepClip | null = null;
  private repFrames: ClipFrame[] = [];
  private leadFrames: ClipFrame[] = [];
  private lastCaptureMs = -1e9;

  // Rep state machine
  private moving = false;
  private reached = false;
  private maxProg = 0;
  private moveFrames = 0;
  private restFrames = 0;
  private lostFrames = 0;
  private lastRepEndMs = -1e9;
  private repFaults = new Set<string>();

  // Timers
  private clockMs = 0;
  private restEndMs = 0;
  private streakMs = 0;
  private badStreakMs = 0;
  private lastAlertMs = -1e9;
  private lastCalloutSec = -1;
  private saidGetReady = false;
  private monitorDoneSaid = false;
  private faultFrames: Record<string, number> = {};
  private prev: Pt[] | null = null;
  private smoother = new PoseSmoother();
  private listeners = new Set<() => void>();

  constructor(exercise: Exercise, settings: WorkoutSettings) {
    this.exercise = exercise;
    this.settings = settings;
    this.talk = new TalkPolicy(settings.coachTalk ?? 'normal');
    this.monitorMinutes = settings.monitorMinutes;
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getVersion = (): number => this.version;
  getUiVersion = (): number => this.uiVersion;

  /** `force` = a user action or state change that the screen must show immediately. */
  private emit(force = true): void {
    this.version++;
    if (force || this.uiDirty || this.clockMs - this.lastUiMs >= UI_FRAME_MS) {
      this.uiVersion++;
      this.lastUiMs = this.clockMs;
      this.uiDirty = false;
    }
    this.listeners.forEach((fn) => fn());
  }

  // ---------------------------------------------------------------- getters

  get target(): number {
    const k = this.exercise.kind;
    return k === 'reps' ? this.settings.targetReps : k === 'hold' ? this.settings.holdSeconds : this.monitorMinutes;
  }

  get restSecondsLeft(): number {
    return this.resting ? Math.max(0, Math.ceil((this.restEndMs - this.clockMs) / 1000)) : 0;
  }

  get averageScore(): number | null {
    return this.scores.length ? Math.round(this.scores.reduce((a, b) => a + b, 0) / this.scores.length) : null;
  }

  get cleanReps(): number {
    return this.scores.filter((s) => s >= 85).length;
  }

  get goodPercent(): number | null {
    const t = this.goodMs + this.badMs;
    return t < 1 ? null : Math.round((100 * this.goodMs) / t);
  }

  get hasProgress(): boolean {
    return this.reps > 0 || this.holdMs > 1000 || this.totalHoldMs > 1000 || this.goodMs + this.badMs > 3000;
  }

  get bigNumber(): string {
    switch (this.exercise.kind) {
      case 'reps':
        return String(this.setReps);
      case 'hold':
        return String(Math.floor(this.holdMs / 1000));
      case 'monitor': {
        const g = this.goodPercent;
        return g === null ? '–' : String(g);
      }
    }
  }

  get bigLabel(): string {
    return this.exercise.kind === 'reps' ? 'reps' : this.exercise.kind === 'hold' ? 'sec' : '% good';
  }

  get setProgress(): string {
    switch (this.exercise.kind) {
      case 'reps':
        return `${this.setReps} / ${this.settings.targetReps}`;
      case 'hold':
        return `${Math.floor(this.holdMs / 1000)} / ${this.settings.holdSeconds}s`;
      case 'monitor':
        return `${formatDuration(this.goodMs + this.badMs)} / ${this.monitorMinutes}:00`;
    }
  }

  /** Fault labels, most frequent first. */
  get topFaults(): string[] {
    return Object.entries(this.tally)
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => this.exercise.faults[id] ?? id);
  }

  // ---------------------------------------------------------------- actions

  start(): void {
    if (this.finished) return;
    this.counting = true;
    this.moving = false;
    this.emit();
  }

  pause(): void {
    this.counting = false;
    this.moving = false;
    this.reached = false;
    this.maxProg = 0;
    this.moveFrames = 0;
    this.restFrames = 0;
    this.repFaults.clear();
    this.setBanner('Paused', 'info');
    this.emit();
  }

  /** Saves the current (front-view) posture as good posture. Returns false if it can't be measured right now. */
  calibratePosture(): boolean {
    const r = this.ctx.lastFrontRatio;
    if (r === undefined) {
      this.setBanner('Face the camera with your head and shoulders visible, then calibrate', 'info');
      this.emit();
      return false;
    } else {
      this.ctx.postureBaseline = r;
      this.onCalibrated?.(r);
      this.setBanner('Calibrated. This is your good posture', 'good');
      this.say('command', 'Calibrated');
    }
    this.emit();
    return true;
  }

  reset(): void {
    this.counting = false;
    this.resting = false;
    this.finished = false;
    this.reps = this.setReps = this.partials = this.breaks = this.unscored = 0;
    this.currentSet = 1;
    this.scores = [];
    this.tally = {};
    this.activeMs = this.holdMs = this.totalHoldMs = this.goodMs = this.badMs = this.bestStreakMs = 0;
    this.moving = this.reached = false;
    this.maxProg = this.streakMs = this.badStreakMs = 0;
    this.moveFrames = this.restFrames = this.lostFrames = 0;
    this.lastRepEndMs = -1e9;
    this.repFaults.clear();
    this.faultFrames = {};
    this.lastCalloutSec = -1;
    this.monitorDoneSaid = false;
    this.bestClip = this.worstClip = null;
    this.recentReps = [];
    this.cooldown = {};
    this.watching = {};
    this.partialRun = 0;
    this.pip = null;
    this.talk.reset();
    this.repFrames = [];
    this.leadFrames = [];
    this.setBanner('Tap Start when you are in position', 'info');
    this.emit();
  }

  skipRest(): void {
    if (!this.resting) return;
    this.restEndMs = this.clockMs;
    this.tickRest();
    this.emit();
  }

  toRecord(now: Date = new Date()): SessionRecord {
    const k = this.exercise.kind;
    const amount =
      k === 'reps'
        ? this.reps
        : k === 'hold'
          ? Math.round((this.totalHoldMs + this.holdMs) / 1000)
          : Math.round((this.goodMs + this.badMs) / 1000);
    return {
      id: `${now.getTime()}-${this.exercise.id}`,
      date: now.toISOString(),
      exerciseId: this.exercise.id,
      exerciseName: this.exercise.name,
      score: k === 'reps' ? this.averageScore : this.goodPercent,
      amount,
      durationMs: Math.round(this.activeMs),
      sets: this.currentSet,
      topFaults: this.topFaults.slice(0, 3),
      repScores: [...this.scores],
      tally: { ...this.tally },
      ...(this.unscored ? { unscored: this.unscored } : {}),
    };
  }

  /** Feed one camera frame. `raw` is null when no person was found. */
  process(raw: Pt[] | null, dtMs: number): void {
    // Capped so a stall doesn't count as time; high enough for desk mode's ~5 frames per second.
    const dt = Math.max(0, Math.min(400, dtMs));
    this.clockMs += dt;
    if (this.counting && !this.resting) this.activeMs += dt;
    if (this.resting) this.tickRest();

    this.highlighted = new Set();
    this.activeFaults = new Set();
    this.labels = [];

    if (!raw) {
      this.prev = null;
      this.smoother.reset();
      this.points = null;
      this.positioned = false;
      this.lostFrames++;
      if (this.lostFrames >= 5) {
        this.moving = false;
        this.reached = false;
        this.maxProg = 0;
        this.moveFrames = 0;
        this.restFrames = 0;
      }
      if (!this.resting) this.setBanner('No one detected. Step into the frame', 'info');
      this.emit(false);
      return;
    }

    this.lostFrames = 0;
    const p = this.smooth(raw, dt);
    this.points = p;
    this.lens.update(p, dt);
    this.ctx.lens = this.lens;
    this.ctx.seen = detectFacing(p);
    const r = this.exercise.read(p, this.ctx);
    if (this.positioned !== !r.need) this.uiDirty = true;
    this.positioned = !r.need;
    if (r.need) {
      this.faultFrames = {};
      this.moveFrames = 0;
      this.restFrames = 0;
      if (!this.resting) this.setBanner(r.need, 'info');
      this.emit(false);
      return;
    }

    this.labels = r.labels;
    // Honest coaching: when Pip can't see the needed joints clearly, don't judge form at all
    // (wrong corrections are the #1 complaint about camera fitness apps). Reps still count.
    const q = trackingQuality(p, this.exercise.keyJoints);
    if (q < MIN_QUALITY !== this.quality < MIN_QUALITY) this.uiDirty = true;
    this.quality = q;
    const unsure = q < MIN_QUALITY;
    const active = this.persist(unsure ? [] : r.faults);
    for (const f of active) {
      f.joints.forEach((j) => this.highlighted.add(j));
      this.activeFaults.add(f.id);
    }

    if (!this.resting) {
      if (active.length) {
        this.setBanner(active[0].msg, 'bad');
        // Holds get a spoken cue (you can't see the screen mid-plank); rep corrections wait for
        // the end of the rep so Pip doesn't talk over every movement.
        if (this.counting && this.exercise.kind === 'hold') this.say('fault', active[0].msg, 'bad');
      } else if (!this.counting) {
        this.setBanner('Ready. Tap Start', 'info');
      }
      if (this.exercise.kind === 'reps') {
        this.capture(p);
        if (this.moving) {
          this.repSeen++;
          if (unsure) this.repLow++;
        }
        this.stepReps(r, active);
      }
      // A hold or posture timer can't tell good from bad when unsure, so it waits.
      else if (!unsure && this.exercise.kind === 'hold') this.stepHold(active, dt);
      else if (!unsure) this.stepMonitor(active, dt);
      if (unsure && this.counting) this.setBanner(lowQualityHint(p), 'info');
    }
    this.emit(false);
  }

  // ---------------------------------------------------------------- internals

  private smooth(raw: Pt[], dtMs: number): Pt[] {
    if (!this.prev) this.uiDirty = true; // person (re)appeared
    return (this.prev = this.smoother.smooth(raw, dtMs));
  }

  /** Records skeleton frames during a rep (plus a short lead-in) for the summary replay. */
  private capture(p: Pt[]): void {
    if (!this.counting || this.clockMs - this.lastCaptureMs < CLIP_FRAME_MS) return;
    this.lastCaptureMs = this.clockMs;
    const pts: number[] = [];
    for (const q of p) pts.push(Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10, Math.round(q.v * 100) / 100);
    const f: ClipFrame = { pts, hl: [...this.highlighted] };
    if (this.moving) {
      if (this.repFrames.length < CLIP_MAX_FRAMES) this.repFrames.push(f);
    } else {
      this.leadFrames.push(f);
      if (this.leadFrames.length > CLIP_LEAD_FRAMES) this.leadFrames.shift();
    }
  }

  private keepClip(score: number): void {
    if (this.repFrames.length < 3) return;
    const clip: RepClip = { score, faults: [...this.repFaults], frames: this.repFrames };
    if (!this.bestClip || score > this.bestClip.score) this.bestClip = clip;
    if (!this.worstClip || score < this.worstClip.score) this.worstClip = clip;
  }

  private persist(faults: Fault[]): Fault[] {
    const ids = new Set(faults.map((f) => f.id));
    for (const k of Object.keys(this.faultFrames)) if (!ids.has(k)) this.faultFrames[k] = 0;
    for (const id of ids) this.faultFrames[id] = (this.faultFrames[id] ?? 0) + 1;
    return faults.filter((f) => (this.faultFrames[f.id] ?? 0) >= FAULT_FRAMES);
  }

  private stepReps(r: Reading, active: Fault[]): void {
    const e = this.exercise;
    const isRest = e.isRest ?? (() => true);
    const isActive = e.isActive ?? (() => false);
    this.rom = e.progress ? e.progress(r.metric) : 0;
    this.romHit = isActive(r.metric);
    if (!this.counting) return;

    if (!this.moving) {
      this.restFrames = 0;
      const cooledDown = this.clockMs - this.lastRepEndMs > 350;
      if (cooledDown && !isRest(r.metric) && this.rom > 0.22) {
        this.moveFrames++;
        if (this.moveFrames >= 2) {
          this.moving = true;
          this.reached = false;
          this.maxProg = this.rom;
          this.moveFrames = 0;
          this.repFaults.clear();
          this.repSeen = 0;
          this.repLow = 0;
          this.repFrames = [...this.leadFrames];
          this.leadFrames = [];
        }
      } else {
        this.moveFrames = 0;
        if (!active.length) {
          this.setBanner(r.downCue ? `Ready · ${r.downCue}` : 'Ready', 'info');
        }
      }
      return;
    }

    this.maxProg = Math.max(this.maxProg, this.rom);
    if (isActive(r.metric)) this.reached = true;
    active.forEach((f) => {
      this.repFaults.add(f.id);
      this.faultMsgs[f.id] = f.msg;
    });
    if (!active.length) {
      this.setBanner(this.reached ? r.upCue || 'Back to start' : r.downCue || 'Keep going', 'info');
    }

    if (isRest(r.metric)) {
      this.restFrames++;
      // Require 2 consecutive rest frames so 1-frame MoveNet jitter mid-rep doesn't score false partials.
      if (this.restFrames >= 2) {
        this.moving = false;
        this.restFrames = 0;
        this.lastRepEndMs = this.clockMs;
        if (this.reached) {
          this.completeRep();
        } else if (this.maxProg >= 0.45) {
          this.partials++;
          this.partialRun++;
          this.tally.partial = (this.tally.partial ?? 0) + 1;
          const msg = e.partialMsg ?? 'Use your full range of motion.';
          this.setBanner(msg, 'bad');
          // One shallow rep is often just tracking; say it when it keeps happening.
          if (this.partialRun >= Math.min(2, this.talk.faultReps)) this.say('partial', msg, 'bad');
          this.onSignal?.('partial');
        }
      }
    } else {
      this.restFrames = 0;
    }
  }

  private completeRep(): void {
    // Mostly-unclear reps still count, but get no score rather than a made-up one.
    if (this.repSeen > 0 && this.repLow / this.repSeen > 0.5) {
      this.reps++;
      this.setReps++;
      this.unscored++;
      this.partialRun = 0;
      this.setBanner(`Rep ${this.setReps} · counted, but I couldn't see well enough to score it`, 'info');
      this.say('count', String(this.setReps));
      this.onSignal?.('clean');
      if (this.setReps >= this.settings.targetReps) this.completeSet();
      return;
    }
    const n = this.repFaults.size;
    const score = Math.max(40, 100 - 25 * n);
    this.reps++;
    this.setReps++;
    this.scores.push(score);
    this.keepClip(score);
    this.repFaults.forEach((id) => (this.tally[id] = (this.tally[id] ?? 0) + 1));
    this.partialRun = 0;
    if (n === 0) {
      this.setBanner(`Rep ${this.setReps} · clean rep`, 'good');
      this.onSignal?.('clean');
    } else {
      const first = this.exercise.faults[[...this.repFaults][0]] ?? 'Check your form';
      this.setBanner(`Rep ${this.setReps} · ${first.toLowerCase()}`, 'bad');
      this.onSignal?.('faulty');
    }
    this.coachRep([...this.repFaults]);
    if (this.setReps >= this.settings.targetReps) this.completeSet();
  }

  private stepHold(active: Fault[], dt: number): void {
    if (!this.counting) return;
    if (active.length) {
      if (this.streakMs > 800) {
        this.breaks++;
        active.forEach((f) => (this.tally[f.id] = (this.tally[f.id] ?? 0) + 1));
      }
      this.streakMs = 0;
      this.badMs += dt;
      return;
    }
    this.holdMs += dt;
    this.goodMs += dt;
    this.streakMs += dt;
    this.bestStreakMs = Math.max(this.bestStreakMs, this.streakMs);
    const s = Math.floor(this.holdMs / 1000);
    this.setBanner(`Holding · ${s}s`, 'good');
    if (s > 0 && s % 10 === 0 && s !== this.lastCalloutSec) {
      this.lastCalloutSec = s;
      this.say('count', `${s} seconds`);
    }
    if (this.holdMs >= this.settings.holdSeconds * 1000) this.completeSet();
  }

  private stepMonitor(active: Fault[], dt: number): void {
    if (!this.counting) return;
    if (active.length) {
      if (this.badStreakMs === 0) {
        this.breaks++;
        active.forEach((f) => (this.tally[f.id] = (this.tally[f.id] ?? 0) + 1));
      }
      this.badMs += dt;
      this.badStreakMs += dt;
      if (this.badStreakMs > this.alertAfterMs && this.clockMs - this.lastAlertMs > this.alertEveryMs) {
        this.lastAlertMs = this.clockMs;
        this.say('fault', active[0].msg, 'bad');
        this.onSignal?.('faulty');
      }
    } else {
      this.goodMs += dt;
      this.badStreakMs = 0;
      this.setBanner('Good posture', 'good');
    }
    if (!this.monitorDoneSaid && this.goodMs + this.badMs >= this.monitorMinutes * 60000) {
      this.monitorDoneSaid = true;
      this.say('set', 'Posture session complete. Time to stand up and stretch.');
      this.onSignal?.('workoutDone');
    }
  }

  private completeSet(): void {
    if (this.exercise.kind === 'hold') {
      this.totalHoldMs += this.holdMs;
      this.holdMs = 0;
    }
    if (this.currentSet >= this.settings.sets) {
      this.counting = false;
      this.finished = true;
      this.setBanner('Workout complete!', 'good');
      this.say('set', 'Workout complete. Great job!');
      this.onSignal?.('workoutDone');
      return;
    }
    this.resting = true;
    this.moving = false;
    this.reached = false;
    this.maxProg = 0;
    this.moveFrames = 0;
    this.restFrames = 0;
    this.saidGetReady = false;
    this.restEndMs = this.clockMs + this.settings.restSeconds * 1000;
    this.setBanner(`Set ${this.currentSet} done. Rest`, 'good');
    this.say('set', `Set ${this.currentSet} done. Rest ${this.settings.restSeconds} seconds.`);
    this.onSignal?.('setDone');
  }

  private tickRest(): void {
    const left = this.restSecondsLeft;
    this.setBanner(`Rest · ${left}s · next is set ${this.currentSet + 1}`, 'info');
    if (left <= 3 && !this.saidGetReady) {
      this.saidGetReady = true;
      this.say('set', 'Get ready');
    }
    if (this.clockMs >= this.restEndMs) {
      this.resting = false;
      this.currentSet++;
      this.setReps = 0;
      this.moving = false;
      this.lastCalloutSec = -1;
      this.setBanner(`Set ${this.currentSet}. Go!`, 'good');
      this.say('set', `Set ${this.currentSet}. Go!`);
    }
  }

  private setBanner(msg: string, tone: Tone): void {
    if (msg !== this.banner || tone !== this.tone) this.uiDirty = true;
    this.banner = msg;
    this.tone = tone;
  }

  /**
   * Says a line if the talk policy allows it. `count` is spoken first when given, so a rep number
   * is never lost even when the tip after it is skipped. Returns true if `msg` was said.
   */
  say(kind: SpeechKind, msg: string, tone: Tone = 'info', count?: string): boolean {
    const ok = this.talk.allow(kind, msg, this.clockMs);
    if (ok && !isAlways(kind) && kind !== 'setup') {
      this.pip = { text: msg, tone, seq: ++this.pipSeq, at: this.clockMs };
      this.uiDirty = true;
    }
    const line = ok ? (count ? `${count}. ${msg}` : msg) : count;
    if (line) this.onSpeak?.(line, true);
    return ok;
  }

  /**
   * After each scored rep: say the count, and at most one tip. A fault is only mentioned when it
   * keeps happening (2 of the last 3 reps by default), then rests for 3 reps. When a corrected
   * fault stays gone for 3 reps, Pip says so once.
   */
  private coachRep(faults: string[]): void {
    const n = String(this.setReps);
    this.recentReps.push(faults);
    if (this.recentReps.length > 3) this.recentReps.shift();
    for (const k of Object.keys(this.cooldown)) this.cooldown[k]--;

    let fixed: string | null = null;
    for (const id of Object.keys(this.watching)) {
      if (faults.includes(id)) this.watching[id] = 0;
      else if (++this.watching[id] >= 3) {
        fixed = id;
        delete this.watching[id];
      }
    }

    const need = this.talk.faultReps;
    const fix = faults.find((id) => (this.cooldown[id] ?? 0) <= 0 && this.recentReps.filter((r) => r.includes(id)).length >= need);
    if (fix) {
      const cue = this.faultMsgs[fix] ?? this.exercise.faults[fix] ?? 'Check your form';
      if (this.say('fault', cue, 'bad', n)) {
        this.cooldown[fix] = 3;
        this.watching[fix] = 0;
      }
      return;
    }
    if (fixed) {
      const label = (this.exercise.faults[fixed] ?? 'that mistake').toLowerCase();
      this.say('praise', `Better! No more ${label}.`, 'good', n);
      return;
    }
    const target = this.settings.targetReps;
    if (this.talk.level === 'chatty' && target >= 6 && this.setReps === Math.ceil(target / 2)) {
      this.say('info', 'Halfway there!', 'good', n);
      return;
    }
    this.say('count', n);
  }
}

/**
 * Hands-free voice commands during a workout. A tiny, forgiving phrase list (no AI, no cloud
 * needed for the matching) so background chatter is ignored. Pure TypeScript, unit tested.
 */
export type VoiceCommand = 'start' | 'pause' | 'resume' | 'finish' | 'calibrate' | 'demo' | 'status';

/** Checked in order: more specific phrases first, so "how am I doing" isn't read as "demo". */
const RULES: [VoiceCommand, RegExp][] = [
  ['status', /\b(how am i doing|how'?s my form|my score|what'?s my score|how many)\b/],
  ['finish', /\b(finish|end (the )?(workout|session)|i'?m done|that'?s it|save (it|session))\b/],
  ['calibrate', /\bcalibrat\w*\b/],
  ['demo', /\b(demo|show me|how do i|how to)\b/],
  ['resume', /\b(resume|continue|keep going|unpause)\b/],
  ['pause', /\b(pause|stop|wait|hold on|take a break)\b/],
  ['start', /\b(start|go|begin|let'?s go|ready)\b/],
];

/** Commands you can say, for the Settings help text. */
export const VOICE_HELP = ['"Start" / "Go"', '"Pause" / "Stop"', '"Resume"', '"How am I doing?"', '"Show me"', '"Calibrate"', '"Finish"'];

/** The command in a transcript, or null when nothing matches (most speech isn't for Pip). */
export function parseCommand(transcript: string): VoiceCommand | null {
  const t = transcript.toLowerCase().replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.split(' ').length > 8) return null; // long sentences are conversation, not commands
  for (const [cmd, re] of RULES) if (re.test(t)) return cmd;
  return null;
}

/** Words that help the recognizer hear the commands (iOS contextual strings / hints). */
export const VOICE_HINTS = ['start', 'go', 'pause', 'stop', 'resume', 'continue', 'finish', 'calibrate', 'demo', 'show me', 'how am I doing'];

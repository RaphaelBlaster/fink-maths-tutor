// Event contract between a brain and the UI (ARCHITECTURE §5: one event per visual primitive).
// The same shapes will arrive over SSE from the server; the ScriptedBrain emits them in the browser.

export type Line = { index: number; latex: string; yRange: [number, number] | null; confidence: 'high' | 'med' | 'low'; crossedOut?: boolean };
export type Move = { id: string; label: string; steps: string[]; outcome: 'dead' | 'ok' | 'unexplored'; studentOwn?: boolean };
export type HelpLevel = 0 | 1 | 2 | 3;

export type TutorEvent =
  | { type: 'brain'; kind: 'live' | 'scripted' | 'offline'; model?: string; serverId?: string }
  | { type: 'turn_started'; label: string }
  | { type: 'progress'; label: string }
  | { type: 'skill_loaded'; name: string; title: string }
  | { type: 'show_transcription'; lines: Line[] }
  | { type: 'highlight_line'; index: number; tone: 'broken' | 'deadend' | 'fixed' }
  | { type: 'say'; text: string }
  | { type: 'assess_reply'; level: HelpLevel; verdict: 'stuck' | 'closer' | 'fixed' | 'solved' }
  | { type: 'show_moves'; mode: 'walk' | 'recap'; title: string; rootLatex: string; moves: Move[] }
  | { type: 'walk_move'; id: string }
  | { type: 'mark_dead_end'; id: string; reason: string }
  | { type: 'rewind'; id: string }
  | { type: 'mark_working'; id: string }
  | { type: 'key_clue'; cue: string; deadEndSignal: string; backtrackNote: string; thinkAhead?: string }
  | { type: 'replies'; options: (string | Reply)[] }
  | { type: 'error'; message: string; retryable: boolean }
  | { type: 'turn_done' };

export type StudentInput = { text?: string; photoUrl?: string; confirmTranscript?: boolean; recapRequested?: boolean; forceSkill?: string };

export interface Brain {
  start(onEvent: (e: TutorEvent) => void): void;
  /** One turn at a time; the server answers 409 to a second one. */
  send(input: StudentInput): void;
  stop(): void;
}

/** A tap-to-send option, with an optional one-line reason for picking it. */
export type Reply = { text: string; why?: string };

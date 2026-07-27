// =============================================================================
// A small Vim engine for the /vim dojo. Deliberately a SUBSET: each level only
// requires keys this engine implements well. Unhandled keys surface a friendly
// statusline message instead of failing silently.
//
// Supported: h j k l w b e 0 $ gg G f t x r i a I A o O Esc u . counts,
// operators d/c with motions and text objects (iw aw i" a" i( a( i{ a{),
// dd/cc, D/C, the cw≡ce quirk, insert typing/Backspace/Enter.
// =============================================================================

export interface VimState {
  lines: string[];
  row: number;
  col: number;
  mode: 'normal' | 'insert';
  pending: string[]; // buffered normal-mode keys (count/operator/prefix)
  undoStack: { lines: string[]; row: number; col: number }[];
  lastChange: string[] | null; // replayable key sequence for '.'
  recording: string[] | null; // in-progress change recording
  message: string;
  keystrokes: number;
  // live "translator": the last completed command, narrated in plain English.
  lastExecuted: { keys: string; description: string } | null;
  execNonce: number; // bumps every narration so the UI can animate on change
}

export function createState(lines: string[], row = 0, col = 0): VimState {
  return {
    lines: [...lines],
    row,
    col,
    mode: 'normal',
    pending: [],
    undoStack: [],
    lastChange: null,
    recording: null,
    message: '',
    keystrokes: 0,
    lastExecuted: null,
    execNonce: 0,
  };
}

function narrate(state: VimState, keys: string[], description: string) {
  state.lastExecuted = { keys: keys.join(''), description };
  state.execNonce++;
}

const MOTION_DESC: Record<string, string> = {
  h: 'move left',
  j: 'move down',
  k: 'move up',
  l: 'move right',
  '0': 'jump to start of line',
  $: 'jump to end of line',
  w: 'jump to next word',
  b: 'jump back a word',
  e: 'jump to end of word',
  G: 'jump to last line',
  gg: 'jump to first line',
};

const OBJ_DESC: Record<string, string> = {
  w: 'word',
  '"': 'quotes',
  "'": 'quotes',
  '`': 'backticks',
  '(': 'parens',
  ')': 'parens',
  b: 'parens',
  '{': 'braces',
  '}': 'braces',
  B: 'braces',
  '[': 'brackets',
  ']': 'brackets',
};

function describeMotion(motion: string, motionChar: string | undefined, count: number): string {
  if (motion === 'f') return `find "${motionChar}" forward`;
  if (motion === 't') return `till just before "${motionChar}"`;
  if (motion === 'G' && count > 1) return `jump to line ${count}`;
  if (motion === 'gg' && count > 1) return `jump to line ${count}`;
  const base = MOTION_DESC[motion] ?? motion;
  return count > 1 ? `${base}, ${count} times` : base;
}

// --- helpers -----------------------------------------------------------------

function clone(state: VimState): VimState {
  return {
    ...state,
    lines: [...state.lines],
    pending: [...state.pending],
    undoStack: state.undoStack,
    recording: state.recording ? [...state.recording] : null,
    lastChange: state.lastChange,
  };
}

function clampNormalCol(state: VimState) {
  const len = state.lines[state.row]?.length ?? 0;
  state.col = Math.max(0, Math.min(state.col, Math.max(0, len - 1)));
}

function pushUndo(state: VimState) {
  state.undoStack = [
    ...state.undoStack.slice(-49),
    { lines: [...state.lines], row: state.row, col: state.col },
  ];
}

type CharClass = 0 | 1 | 2; // whitespace | word | punctuation
function charClass(ch: string | undefined): CharClass {
  if (ch === undefined || /\s/.test(ch)) return 0;
  if (/[A-Za-z0-9_]/.test(ch)) return 1;
  return 2;
}

// --- word motions ------------------------------------------------------------

function motionWord(lines: string[], row: number, col: number): [number, number] {
  let r = row;
  let c = col;
  const line = () => lines[r] ?? '';
  const cls = charClass(line()[c]);
  if (cls !== 0) {
    while (c < line().length && charClass(line()[c]) === cls) c++;
  }
  // skip whitespace, crossing lines
  for (;;) {
    if (c >= line().length) {
      if (r >= lines.length - 1) return [r, Math.max(0, line().length - 1)];
      r++;
      c = 0;
      if (line().length === 0) return [r, 0]; // empty line is a word
      continue;
    }
    if (charClass(line()[c]) === 0) {
      c++;
      continue;
    }
    return [r, c];
  }
}

function motionBack(lines: string[], row: number, col: number): [number, number] {
  let r = row;
  let c = col;
  const line = () => lines[r] ?? '';
  for (;;) {
    if (c === 0) {
      if (r === 0) return [0, 0];
      r--;
      c = line().length;
      if (line().length === 0) return [r, 0];
      continue;
    }
    c--;
    if (charClass(line()[c]) === 0) continue;
    const cls = charClass(line()[c]);
    while (c > 0 && charClass(line()[c - 1]) === cls) c--;
    return [r, c];
  }
}

function motionEnd(lines: string[], row: number, col: number): [number, number] {
  let r = row;
  let c = col;
  const line = () => lines[r] ?? '';
  for (;;) {
    c++;
    if (c >= line().length) {
      if (r >= lines.length - 1) return [r, Math.max(0, line().length - 1)];
      r++;
      c = -1;
      continue;
    }
    if (charClass(line()[c]) === 0) continue;
    const cls = charClass(line()[c]);
    while (c + 1 < line().length && charClass(line()[c + 1]) === cls) c++;
    return [r, c];
  }
}

// --- text objects ------------------------------------------------------------

interface Span {
  startRow: number;
  startCol: number;
  endRow: number;
  endCol: number; // inclusive
}

function objectWord(lines: string[], row: number, col: number, around: boolean): Span | null {
  const line = lines[row] ?? '';
  if (line.length === 0) return null;
  const c = Math.min(col, line.length - 1);
  const cls = charClass(line[c]);
  let start = c;
  let end = c;
  while (start > 0 && charClass(line[start - 1]) === cls) start--;
  while (end + 1 < line.length && charClass(line[end + 1]) === cls) end++;
  if (around) {
    let extEnd = end;
    while (extEnd + 1 < line.length && charClass(line[extEnd + 1]) === 0) extEnd++;
    if (extEnd === end) {
      while (start > 0 && charClass(line[start - 1]) === 0) start--;
    }
    end = extEnd;
  }
  return { startRow: row, startCol: start, endRow: row, endCol: end };
}

function objectQuote(
  lines: string[],
  row: number,
  col: number,
  quote: string,
  around: boolean
): Span | null {
  const line = lines[row] ?? '';
  const positions: number[] = [];
  for (let i = 0; i < line.length; i++) if (line[i] === quote) positions.push(i);
  if (positions.length < 2) return null;
  // find the pair containing the cursor, else the first pair after it (vim's
  // quote objects seek forward on the line)
  for (let i = 0; i + 1 < positions.length; i += 2) {
    const [open, close] = [positions[i], positions[i + 1]];
    if (col <= close) {
      return around
        ? { startRow: row, startCol: open, endRow: row, endCol: close }
        : open + 1 > close - 1
          ? { startRow: row, startCol: open + 1, endRow: row, endCol: open }
          : { startRow: row, startCol: open + 1, endRow: row, endCol: close - 1 };
    }
  }
  return null;
}

function objectPair(
  lines: string[],
  row: number,
  col: number,
  open: string,
  close: string,
  around: boolean
): Span | null {
  // single-line scan: nearest enclosing pair (cursor on a delimiter counts)
  const line = lines[row] ?? '';
  let depth = 0;
  let openPos = -1;
  for (let i = Math.min(col, line.length - 1); i >= 0; i--) {
    if (line[i] === close && i !== col) depth++;
    else if (line[i] === open) {
      if (depth === 0) {
        openPos = i;
        break;
      }
      depth--;
    }
  }
  if (openPos === -1) return null;
  depth = 0;
  let closePos = -1;
  for (let i = openPos + 1; i < line.length; i++) {
    if (line[i] === open) depth++;
    else if (line[i] === close) {
      if (depth === 0) {
        closePos = i;
        break;
      }
      depth--;
    }
  }
  if (closePos === -1) return null;
  if (around) return { startRow: row, startCol: openPos, endRow: row, endCol: closePos };
  if (openPos + 1 > closePos - 1)
    return { startRow: row, startCol: openPos + 1, endRow: row, endCol: openPos };
  return { startRow: row, startCol: openPos + 1, endRow: row, endCol: closePos - 1 };
}

function resolveObject(
  lines: string[],
  row: number,
  col: number,
  kind: string,
  objChar: string
): Span | null {
  const around = kind === 'a';
  switch (objChar) {
    case 'w':
      return objectWord(lines, row, col, around);
    case '"':
    case "'":
    case '`':
      return objectQuote(lines, row, col, objChar, around);
    case '(':
    case ')':
    case 'b':
      return objectPair(lines, row, col, '(', ')', around);
    case '{':
    case '}':
    case 'B':
      return objectPair(lines, row, col, '{', '}', around);
    case '[':
    case ']':
      return objectPair(lines, row, col, '[', ']', around);
    default:
      return null;
  }
}

// --- command parsing ---------------------------------------------------------

const MOTION_KEYS = new Set(['h', 'j', 'k', 'l', '0', '$', 'w', 'b', 'e', 'G']);

interface Parsed {
  status: 'incomplete' | 'invalid' | 'ok';
  count?: number;
  action?: string; // motion char, simple command, or operator
  operator?: 'd' | 'c';
  objKind?: 'i' | 'a';
  objChar?: string;
  motion?: string;
  motionChar?: string; // for f/t
  replaceChar?: string; // for r
  linewise?: boolean;
}

function parseCommand(keys: string[]): Parsed {
  let i = 0;
  let countStr = '';
  while (i < keys.length && /[1-9]/.test(keys[i])) {
    countStr += keys[i++];
    while (i < keys.length && /[0-9]/.test(keys[i])) countStr += keys[i++];
    break;
  }
  const count = countStr ? parseInt(countStr, 10) : 1;
  if (i >= keys.length) return { status: 'incomplete' };

  const head = keys[i];

  // operators
  if (head === 'd' || head === 'c') {
    i++;
    let innerStr = '';
    while (i < keys.length && /[1-9]/.test(keys[i])) {
      innerStr += keys[i++];
      while (i < keys.length && /[0-9]/.test(keys[i])) innerStr += keys[i++];
      break;
    }
    const innerCount = innerStr ? parseInt(innerStr, 10) : 1;
    if (i >= keys.length) return { status: 'incomplete' };
    const next = keys[i];

    if (next === head) {
      // dd / cc
      return { status: 'ok', count: count * innerCount, operator: head, motion: next, linewise: true };
    }
    if (next === 'i' || next === 'a') {
      if (i + 1 >= keys.length) return { status: 'incomplete' };
      return {
        status: 'ok',
        count: count * innerCount,
        operator: head,
        objKind: next,
        objChar: keys[i + 1],
      };
    }
    if (next === 'g') {
      if (i + 1 >= keys.length) return { status: 'incomplete' };
      if (keys[i + 1] === 'g')
        return { status: 'ok', count: count * innerCount, operator: head, motion: 'gg', linewise: true };
      return { status: 'invalid' };
    }
    if (next === 'f' || next === 't') {
      if (i + 1 >= keys.length) return { status: 'incomplete' };
      return {
        status: 'ok',
        count: count * innerCount,
        operator: head,
        motion: next,
        motionChar: keys[i + 1],
      };
    }
    if (MOTION_KEYS.has(next)) {
      return {
        status: 'ok',
        count: count * innerCount,
        operator: head,
        motion: next,
        linewise: next === 'j' || next === 'k' || next === 'G',
      };
    }
    return { status: 'invalid' };
  }

  // prefixed singles
  if (head === 'g') {
    if (i + 1 >= keys.length) return { status: 'incomplete' };
    if (keys[i + 1] === 'g') return { status: 'ok', count, motion: 'gg' };
    return { status: 'invalid' };
  }
  if (head === 'f' || head === 't') {
    if (i + 1 >= keys.length) return { status: 'incomplete' };
    return { status: 'ok', count, motion: head, motionChar: keys[i + 1] };
  }
  if (head === 'r') {
    if (i + 1 >= keys.length) return { status: 'incomplete' };
    return { status: 'ok', count, action: 'r', replaceChar: keys[i + 1] };
  }
  if (MOTION_KEYS.has(head)) return { status: 'ok', count, motion: head };
  if (['x', 'D', 'C', 'i', 'a', 'I', 'A', 'o', 'O', 'u', '.'].includes(head)) {
    return { status: 'ok', count, action: head };
  }
  return { status: 'invalid' };
}

// --- motion resolution (returns target; exclusive/inclusive per vim) ---------

function resolveMotion(
  state: VimState,
  motion: string,
  motionChar: string | undefined,
  count: number
): { row: number; col: number; inclusive: boolean } | null {
  let { row, col } = state;
  const lines = state.lines;
  let inclusive = false;

  for (let n = 0; n < count; n++) {
    switch (motion) {
      case 'h':
        col = Math.max(0, col - 1);
        break;
      case 'l':
        col = Math.min(Math.max(0, (lines[row]?.length ?? 1) - 1), col + 1);
        break;
      case 'j':
        row = Math.min(lines.length - 1, row + 1);
        break;
      case 'k':
        row = Math.max(0, row - 1);
        break;
      case '0':
        col = 0;
        break;
      case '$':
        col = Math.max(0, (lines[row]?.length ?? 1) - 1);
        inclusive = true;
        break;
      case 'w':
        [row, col] = motionWord(lines, row, col);
        break;
      case 'b':
        [row, col] = motionBack(lines, row, col);
        break;
      case 'e':
        [row, col] = motionEnd(lines, row, col);
        inclusive = true;
        break;
      case 'G':
        row = count === 1 ? lines.length - 1 : Math.min(lines.length - 1, count - 1);
        col = 0;
        n = count; // G consumes the count as a line number
        break;
      case 'gg':
        row = Math.min(lines.length - 1, count - 1);
        col = 0;
        n = count;
        break;
      case 'f':
      case 't': {
        const line = lines[row] ?? '';
        let idx = -1;
        for (let s = col + 1; s < line.length; s++) {
          if (line[s] === motionChar) {
            idx = s;
            break;
          }
        }
        if (idx === -1) return null;
        col = motion === 'f' ? idx : idx - 1;
        inclusive = true;
        break;
      }
      default:
        return null;
    }
  }
  return { row, col, inclusive };
}

// --- deletion / change plumbing ----------------------------------------------

function deleteSpan(state: VimState, span: Span) {
  const { startRow, startCol, endRow, endCol } = span;
  if (startRow === endRow) {
    const line = state.lines[startRow];
    state.lines[startRow] = line.slice(0, startCol) + line.slice(endCol + 1);
  } else {
    const first = state.lines[startRow].slice(0, startCol);
    const last = state.lines[endRow].slice(endCol + 1);
    state.lines.splice(startRow, endRow - startRow + 1, first + last);
  }
  state.row = startRow;
  state.col = startCol;
}

function deleteLines(state: VimState, start: number, count: number) {
  const end = Math.min(state.lines.length, start + count);
  state.lines.splice(start, end - start);
  if (state.lines.length === 0) state.lines = [''];
  state.row = Math.min(start, state.lines.length - 1);
  const line = state.lines[state.row] ?? '';
  const firstNonBlank = line.search(/\S/);
  state.col = firstNonBlank === -1 ? 0 : firstNonBlank;
}

function orderSpan(aRow: number, aCol: number, bRow: number, bCol: number): Span {
  if (aRow < bRow || (aRow === bRow && aCol <= bCol)) {
    return { startRow: aRow, startCol: aCol, endRow: bRow, endCol: bCol };
  }
  return { startRow: bRow, startCol: bCol, endRow: aRow, endCol: aCol };
}

// --- main entry ----------------------------------------------------------------

export function processKey(prev: VimState, key: string, replaying = false): VimState {
  const state = clone(prev);
  state.message = '';
  if (!replaying) state.keystrokes++;

  if (state.mode === 'insert') {
    if (state.recording && !replaying) state.recording.push(key);
    if (replaying && state.recording) state.recording.push(key);
    if (key === 'Escape') {
      state.mode = 'normal';
      state.col = Math.max(0, state.col - 1);
      clampNormalCol(state);
      if (state.recording) {
        state.lastChange = state.recording;
        state.recording = null;
      }
      narrate(state, ['Esc'], 'back to NORMAL mode');
      return state;
    }
    if (key === 'Backspace') {
      if (state.col > 0) {
        const line = state.lines[state.row];
        state.lines[state.row] = line.slice(0, state.col - 1) + line.slice(state.col);
        state.col--;
      } else if (state.row > 0) {
        const cur = state.lines[state.row];
        const above = state.lines[state.row - 1];
        state.lines.splice(state.row - 1, 2, above + cur);
        state.row--;
        state.col = above.length;
      }
      return state;
    }
    if (key === 'Enter') {
      const line = state.lines[state.row];
      state.lines.splice(state.row, 1, line.slice(0, state.col), line.slice(state.col));
      state.row++;
      state.col = 0;
      return state;
    }
    if (key.length === 1) {
      const line = state.lines[state.row];
      state.lines[state.row] = line.slice(0, state.col) + key + line.slice(state.col);
      state.col++;
      return state;
    }
    return state;
  }

  // normal mode
  if (key === 'Escape') {
    state.pending = [];
    return state;
  }
  if (key.length !== 1) return state; // arrows etc. — politely ignored

  state.pending.push(key);
  const parsed = parseCommand(state.pending);

  if (parsed.status === 'incomplete') return state;
  if (parsed.status === 'invalid') {
    state.message = `these keys aren't in this dojo (yet): ${state.pending.join('')}`;
    state.pending = [];
    return state;
  }

  const commandKeys = [...state.pending];
  state.pending = [];
  const count = parsed.count ?? 1;

  // pure motions
  if (parsed.motion && !parsed.operator) {
    const target = resolveMotion(state, parsed.motion, parsed.motionChar, count);
    if (!target) {
      state.message = 'nope — nothing there';
      return state;
    }
    state.row = target.row;
    state.col = target.col;
    clampNormalCol(state);
    narrate(state, commandKeys, describeMotion(parsed.motion, parsed.motionChar, count));
    return state;
  }

  // operator commands
  if (parsed.operator) {
    pushUndo(state);
    const op = parsed.operator;
    const verb = op === 'd' ? 'delete' : 'change';
    let narration = '';

    if (parsed.linewise && (parsed.motion === 'd' || parsed.motion === 'c')) {
      // dd / cc
      narration = count > 1 ? `${verb} ${count} lines` : `${verb} the line`;
      if (op === 'd') {
        deleteLines(state, state.row, count);
      } else {
        state.lines.splice(state.row, count, '');
        state.col = 0;
        state.mode = 'insert';
      }
    } else if (parsed.objKind && parsed.objChar) {
      const span = resolveObject(state.lines, state.row, state.col, parsed.objKind, parsed.objChar);
      if (!span) {
        state.message = `no ${parsed.objKind}${parsed.objChar} object here`;
        state.undoStack = state.undoStack.slice(0, -1);
        return state;
      }
      narration = `${verb} ${parsed.objKind === 'i' ? 'inside' : 'around'} ${
        OBJ_DESC[parsed.objChar] ?? parsed.objChar
      }`;
      deleteSpan(state, span);
      if (op === 'c') {
        state.mode = 'insert';
      } else {
        clampNormalCol(state);
      }
    } else if (parsed.motion) {
      let motion = parsed.motion;
      // the cw ≡ ce quirk: on a non-blank, cw behaves like ce
      if (op === 'c' && motion === 'w' && charClass(state.lines[state.row]?.[state.col]) !== 0) {
        motion = 'e';
        narration = 'change word (cw secretly acts like ce)';
      }
      if (!narration) {
        narration = `${verb} to ${describeMotion(motion, parsed.motionChar, count)}`;
      }
      if (parsed.linewise) {
        const target = resolveMotion(state, motion, parsed.motionChar, count);
        if (!target) {
          state.message = 'nope — nothing there';
          state.undoStack = state.undoStack.slice(0, -1);
          return state;
        }
        const start = Math.min(state.row, target.row);
        const lineCount = Math.abs(target.row - state.row) + 1;
        if (op === 'd') {
          deleteLines(state, start, lineCount);
        } else {
          state.lines.splice(start, lineCount, '');
          state.row = start;
          state.col = 0;
          state.mode = 'insert';
        }
      } else {
        const target = resolveMotion(state, motion, parsed.motionChar, count);
        if (!target) {
          state.message = 'nope — nothing there';
          state.undoStack = state.undoStack.slice(0, -1);
          return state;
        }
        let span: Span;
        if (target.row !== state.row) {
          // charwise op across lines: clamp to end of current line (dw at EOL)
          span = orderSpan(state.row, state.col, state.row, Math.max(0, state.lines[state.row].length - 1));
        } else {
          const endAdjust = target.inclusive ? 0 : -1;
          if (target.col > state.col) {
            span = orderSpan(state.row, state.col, target.row, target.col + endAdjust);
          } else {
            span = orderSpan(target.row, target.col, state.row, state.col + (target.inclusive ? 0 : -1));
          }
        }
        deleteSpan(state, span);
        if (op === 'c') state.mode = 'insert';
        else clampNormalCol(state);
      }
    }

    if (state.mode === 'insert') {
      state.recording = replaying ? null : commandKeys;
      narration += ' — now typing (Esc when done)';
    } else if (!replaying) {
      state.lastChange = commandKeys;
    }
    if (narration) narrate(state, commandKeys, narration);
    return state;
  }

  // simple actions
  switch (parsed.action) {
    case 'x': {
      const line = state.lines[state.row];
      if (line.length === 0) return state;
      pushUndo(state);
      const n = Math.min(count, line.length - state.col);
      state.lines[state.row] = line.slice(0, state.col) + line.slice(state.col + n);
      clampNormalCol(state);
      if (!replaying) state.lastChange = commandKeys;
      narrate(state, commandKeys, count > 1 ? `delete ${count} characters` : 'delete the character under the cursor');
      return state;
    }
    case 'r': {
      const line = state.lines[state.row];
      if (state.col + count > line.length) {
        state.message = 'nope — line too short';
        return state;
      }
      pushUndo(state);
      state.lines[state.row] =
        line.slice(0, state.col) +
        (parsed.replaceChar ?? '').repeat(count) +
        line.slice(state.col + count);
      state.col = state.col + count - 1;
      if (!replaying) state.lastChange = commandKeys;
      narrate(state, commandKeys, `replace with "${parsed.replaceChar}"`);
      return state;
    }
    case 'D':
    case 'C': {
      pushUndo(state);
      const line = state.lines[state.row];
      state.lines[state.row] = line.slice(0, state.col);
      if (parsed.action === 'C') {
        state.mode = 'insert';
        state.recording = replaying ? null : commandKeys;
        narrate(state, commandKeys, 'change to end of line — now typing');
      } else {
        clampNormalCol(state);
        if (!replaying) state.lastChange = commandKeys;
        narrate(state, commandKeys, 'delete to end of line');
      }
      return state;
    }
    case 'i':
    case 'a':
    case 'I':
    case 'A':
    case 'o':
    case 'O': {
      pushUndo(state);
      const line = state.lines[state.row] ?? '';
      switch (parsed.action) {
        case 'a':
          state.col = Math.min(line.length, state.col + 1);
          break;
        case 'I': {
          const first = line.search(/\S/);
          state.col = first === -1 ? 0 : first;
          break;
        }
        case 'A':
          state.col = line.length;
          break;
        case 'o':
          state.lines.splice(state.row + 1, 0, '');
          state.row++;
          state.col = 0;
          break;
        case 'O':
          state.lines.splice(state.row, 0, '');
          state.col = 0;
          break;
      }
      state.mode = 'insert';
      state.recording = replaying ? null : commandKeys;
      narrate(
        state,
        commandKeys,
        {
          i: 'INSERT before the cursor',
          a: 'INSERT after the cursor (append)',
          I: 'INSERT at the start of the line',
          A: 'INSERT at the end of the line',
          o: 'open a new line below',
          O: 'open a new line above',
        }[parsed.action] ?? 'insert'
      );
      return state;
    }
    case 'u': {
      const snapshot = state.undoStack[state.undoStack.length - 1];
      if (!snapshot) {
        state.message = 'already at oldest change';
        return state;
      }
      state.undoStack = state.undoStack.slice(0, -1);
      state.lines = [...snapshot.lines];
      state.row = snapshot.row;
      state.col = snapshot.col;
      narrate(state, commandKeys, 'undo');
      return state;
    }
    case '.': {
      if (!state.lastChange) {
        state.message = 'nothing to repeat yet';
        return state;
      }
      let replayState = state;
      const seq = state.lastChange;
      for (const k of seq) {
        replayState = processKey(replayState, k, true);
      }
      replayState.lastChange = seq;
      narrate(
        replayState,
        commandKeys,
        `repeat last change (${seq.join('').split('Escape').join('⎋')}) — the rubber stamp`
      );
      return replayState;
    }
  }

  return state;
}

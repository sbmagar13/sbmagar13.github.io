// A split-flap number: every digit is a column of ten that rolls to the
// right place, so a clock ticks the way a departure board does. Letters and
// spaces stay put. Assistive tech reads the plain text in a visually hidden
// span; the columns are decoration. The .odo rules live in globals.css.
// Reduced motion is a zero-duration transition through the global rule, so
// the digits still land where they should.

import type { CSSProperties } from 'react';

export default function Odometer({ text }: { text: string }) {
  return (
    <span className="odo">
      <span className="odo-sr">{text}</span>
      {text.split('').map((ch, i) =>
        /\d/.test(ch) ? (
          <span key={i} className="odo-d" aria-hidden>
            <span className="odo-col" style={{ '--n': Number(ch) } as CSSProperties}>
              {DIGITS.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </span>
          </span>
        ) : (
          <span key={i} className="odo-c" aria-hidden>
            {ch === ' ' ? ' ' : ch}
          </span>
        ),
      )}
    </span>
  );
}

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

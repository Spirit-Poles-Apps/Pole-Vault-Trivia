import {
  BAR_RAISE_CM,
  LEVEL_EASY_MAX_CM,
  LEVEL_MIX_MAX_CM,
  OPENING_MAX_CM,
  OPENING_MIN_CM,
  OPENING_PRESETS,
  OPENING_STEP_CM,
} from "../constants";
import { fmtHeight } from "../lib/height";

interface HeightPickerProps {
  value: number;
  onChange: (cm: number) => void;
  /** Questions in the chosen round length (8, 15 or 20). */
  totalRounds: number;
}

export function HeightPicker({ value, onChange, totalRounds }: HeightPickerProps) {
  const fill = ((value - OPENING_MIN_CM) / (OPENING_MAX_CM - OPENING_MIN_CM)) * 100;
  const perfect = value + totalRounds * BAR_RAISE_CM;

  return (
    <div className="picker">
      <div className="picker-top">
        <label className="label" htmlFor="opening-height">
          Your opening height <span className="label-sub">(question difficulty)</span>
        </label>
        <output className="picker-value" htmlFor="opening-height" aria-live="polite">
          {fmtHeight(value)}
          <small>m</small>
        </output>
      </div>

      <div className="ruler">
        <div className="ruler-ticks" />
        <input
          id="opening-height"
          type="range"
          min={OPENING_MIN_CM}
          max={OPENING_MAX_CM}
          step={OPENING_STEP_CM}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-valuetext={`${fmtHeight(value)} metres`}
          style={{ ["--fill" as string]: `${fill}%` }}
        />
        <div className="ruler-ends">
          <span>{fmtHeight(OPENING_MIN_CM)}</span>
          <span>{fmtHeight(OPENING_MAX_CM)}</span>
        </div>
      </div>

      <div className="presets" role="group" aria-label="Quick picks">
        {OPENING_PRESETS.map((p) => (
          <button
            key={p.cm}
            type="button"
            aria-pressed={value === p.cm}
            onClick={() => onChange(p.cm)}
          >
            {p.label}
            <b>{fmtHeight(p.cm)}</b>
          </button>
        ))}
      </div>

      <div className="level-guide" role="group" aria-label="How your opening height sets question difficulty">
        <p className="label">Your height sets the questions</p>
        <ul>
          <li className={value <= LEVEL_EASY_MAX_CM ? "on" : ""}>
            <b>Up to {fmtHeight(LEVEL_EASY_MAX_CM)} m</b> Easy questions
          </li>
          <li className={value > LEVEL_EASY_MAX_CM && value <= LEVEL_MIX_MAX_CM ? "on" : ""}>
            <b>{fmtHeight(LEVEL_EASY_MAX_CM + OPENING_STEP_CM)} to {fmtHeight(LEVEL_MIX_MAX_CM)} m</b> Mix of easy and medium
          </li>
          <li className={value > LEVEL_MIX_MAX_CM ? "on" : ""}>
            <b>Above {fmtHeight(LEVEL_MIX_MAX_CM)} m</b> Medium, then more expert as the bar rises
          </li>
        </ul>
        <p className="picker-note">Start higher for tougher questions. Every right answer raises your bar and the difficulty.</p>
      </div>

      <p className="picker-note">
        A perfect game finishes at <b>{fmtHeight(perfect)} m</b>. Each right answer raises your
        bar {BAR_RAISE_CM} cm.
      </p>
    </div>
  );
}

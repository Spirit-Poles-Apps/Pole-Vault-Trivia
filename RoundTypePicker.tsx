import { ROUND_TYPE_ORDER, ROUND_TYPES, type RoundType } from "../constants";

interface RoundTypePickerProps {
  value: RoundType;
  onChange: (t: RoundType) => void;
}

/** Speed (8) / Regular (15) / Advanced (20) questions. */
export function RoundTypePicker({ value, onChange }: RoundTypePickerProps) {
  return (
    <div className="picker">
      <p className="label">Round length</p>
      <div className="presets three" role="group" aria-label="Round length">
        {ROUND_TYPE_ORDER.map((t) => (
          <button key={t} type="button" aria-pressed={value === t} onClick={() => onChange(t)}>
            {ROUND_TYPES[t].short}
            <b>{ROUND_TYPES[t].questions} questions</b>
          </button>
        ))}
      </div>
      <p className="picker-note">
        Solo scores are ranked on the all-time board for the round length you pick.
      </p>
    </div>
  );
}

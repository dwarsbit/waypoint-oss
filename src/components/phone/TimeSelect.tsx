import { haptic } from "@scholarkit/mobile";
import { studyTime } from "@/lib/labels";

/** The phone's own list of times, laid over the row or word that shows the one chosen. */
export function TimeSelect({
  value,
  times,
  label,
  onChange,
}: {
  value: number;
  times: number[];
  /** For screen readers: "Monday". */
  label: string;
  onChange: (minutes: number) => void;
}) {
  return (
    <select
      value={value}
      aria-label={label}
      className="absolute inset-0 size-full cursor-pointer text-base opacity-0"
      onChange={(event) => {
        haptic("select");
        onChange(Number(event.target.value));
      }}
    >
      {times.map((minutes) => (
        <option key={minutes} value={minutes}>
          {studyTime(minutes)}
        </option>
      ))}
    </select>
  );
}

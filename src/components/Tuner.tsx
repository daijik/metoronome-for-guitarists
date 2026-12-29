import { useTuner } from "../hooks/useTuner";
import {
  BFTS_OPEN_TUNING,
  BFTS_TWELFTH_TUNING,
  TUNINGS,
  type Tuning,
  formatCentsOffset,
  isBftsTuning,
} from "../lib/pitch";
import "./Tuner.css";

// この範囲（セント）に収まっていればチューニングが合っていると見なす（チューニングごとに上書き可）
const DEFAULT_IN_TUNE_CENTS = 5;
const DEFAULT_METER_RANGE_CENTS = 50;

function formatCents(cents: number): string {
  const rounded = Math.round(cents * 10) / 10;
  if (rounded === 0) return "±0.0¢";
  return `${rounded > 0 ? "+" : "−"}${Math.abs(rounded).toFixed(1)}¢`;
}

export function Tuner() {
  const { isListening, pitch, tuning, error, toggle, setTuning } = useTuner();

  const isBfts = isBftsTuning(tuning);
  const isTwelfth = tuning.id === BFTS_TWELFTH_TUNING.id;
  const inTuneCents = tuning.inTuneCents ?? DEFAULT_IN_TUNE_CENTS;
  const meterRange = tuning.meterRangeCents ?? DEFAULT_METER_RANGE_CENTS;
  const isInTune = pitch !== null && Math.abs(pitch.cents) <= inTuneCents;

  function isSelected(t: Tuning): boolean {
    return t.id === BFTS_OPEN_TUNING.id ? isBfts : tuning.id === t.id;
  }

  function selectTuning(t: Tuning) {
    // BFTS を選び直したときは、開放弦／12フレットの選択を保つ
    if (t.id === BFTS_OPEN_TUNING.id && isBfts) return;
    setTuning(t);
  }

  function getStatus(): string {
    if (!isListening) return "Start を押すとマイクで音を拾います";
    if (pitch === null) return "弦を鳴らしてください";
    if (isInTune) return "OK";
    return `${pitch.targetLabel} より${pitch.cents < 0 ? "低い" : "高い"}`;
  }

  // メーターの範囲を超えてズレているときは針を端で止める
  const needleCents = pitch ? Math.max(-meterRange, Math.min(meterRange, pitch.cents)) : 0;
  const needlePercent = 50 + (needleCents / meterRange) * 50;

  return (
    <div className="tuner">
      <h1 className="tuner-title">Tuner</h1>

      {/* Tuning */}
      <div className="tuner-tunings">
        {TUNINGS.map((t) => (
          <button
            key={t.id}
            className={`tuner-tuning-btn ${isSelected(t) ? "tuner-tuning-btn--active" : ""}`}
            aria-pressed={isSelected(t)}
            onClick={() => selectTuning(t)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* BFTS: 開放弦 / 12フレット */}
      {isBfts && (
        <div className="tuner-bfts">
          <div className="tuner-bfts-modes" role="group" aria-label="BFTS の調整箇所">
            {[BFTS_OPEN_TUNING, BFTS_TWELFTH_TUNING].map((t) => (
              <button
                key={t.id}
                className={`tuner-bfts-mode-btn ${tuning.id === t.id ? "tuner-bfts-mode-btn--active" : ""}`}
                aria-pressed={tuning.id === t.id}
                onClick={() => setTuning(t)}
              >
                {t.id === BFTS_OPEN_TUNING.id ? "開放弦" : "12フレット"}
              </button>
            ))}
          </div>
          <p className="tuner-bfts-hint">
            {isTwelfth
              ? "12フレットを押さえて鳴らし、サドルでオクターブを調整します（ハーモニクスは使わない）"
              : "開放弦を鳴らしてチューニングします（ハーモニクスは使わない）"}
          </p>
        </div>
      )}

      {/* Detected note */}
      <div className={`tuner-note ${isInTune ? "tuner-note--in-tune" : ""}`}>
        {pitch ? pitch.note : "−"}
        {pitch && <span className="tuner-octave">{pitch.octave}</span>}
      </div>
      <div className="tuner-frequency">{pitch ? `${pitch.frequency.toFixed(1)} Hz` : "− Hz"}</div>

      {/* Cents meter */}
      <div className="tuner-meter">
        <div className="tuner-meter-track">
          <div className="tuner-meter-center" />
          {pitch && (
            <div
              className={`tuner-meter-needle ${isInTune ? "tuner-meter-needle--in-tune" : ""}`}
              style={{ left: `${needlePercent}%` }}
            />
          )}
        </div>
        <div className="tuner-meter-labels">
          <span>-{meterRange}</span>
          <span>0</span>
          <span>+{meterRange}</span>
        </div>
      </div>
      {isBfts && <div className="tuner-cents">{pitch ? formatCents(pitch.cents) : "−"}</div>}
      <div className={`tuner-status ${isInTune ? "tuner-status--in-tune" : ""}`}>{getStatus()}</div>

      {/* Strings */}
      {tuning.strings.length > 0 && (
        <div className="tuner-strings">
          {tuning.strings.map((s, i) => (
            <div
              key={s.number}
              className={[
                "tuner-string",
                pitch?.stringIndex === i ? "tuner-string--active" : "",
                pitch?.stringIndex === i && isInTune ? "tuner-string--in-tune" : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <span className="tuner-string-label">{s.label}</span>
              <span className="tuner-string-number">{s.number}弦</span>
              {s.centsOffset !== undefined && (
                <span className="tuner-string-offset">{formatCentsOffset(s.centsOffset)}</span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Start/Stop */}
      <button className={`tuner-btn ${isListening ? "tuner-btn--stop" : "tuner-btn--start"}`} onClick={toggle}>
        {isListening ? "Stop" : "Start"}
      </button>

      {error && (
        <p className="tuner-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

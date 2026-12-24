import { useState } from "react";
import {
  BEATS_PER_MEASURE,
  type TimeSignature,
  getTempoUpPlan,
  getTempoUpStage,
  useMetronome,
} from "../hooks/useMetronome";
import { useRepeatPress } from "../hooks/useRepeatPress";
import "./Metronome.css";

const TIME_SIGNATURES: TimeSignature[] = ["none", "2/4", "3/4", "4/4", "6/8"];

const TIME_SIGNATURE_LABELS: Record<TimeSignature, string> = {
  none: "なし",
  "2/4": "2/4",
  "3/4": "3/4",
  "4/4": "4/4",
  "6/8": "6/8",
};

const PRESET_MINUTES = [1, 3, 5, 10, 15, 30];
const STEP_PRESETS = [1, 2, 5, 10];

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function formatShortTime(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** 30〜240 の整数なら数値を、そうでなければ null を返す */
function parseBpm(input: string): number | null {
  const trimmed = input.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const v = Number(trimmed);
  return v >= 30 && v <= 240 ? v : null;
}

/** BPM の入力値を検証し、問題があればエラーメッセージを返す */
function validateBpm(input: string): string | null {
  if (!/^\d+$/.test(input.trim())) return "BPM を数値で入力してください";
  if (parseBpm(input) === null) return "BPM は 30〜240 の範囲で入力してください";
  return null;
}

/** 目標 BPM の入力値を検証し、問題があればエラーメッセージを返す */
function validateTarget(input: string, baseBpm: number): string | null {
  const trimmed = input.trim();
  if (trimmed === "" || !/^\d+$/.test(trimmed)) {
    return "目標 BPM を数値で入力してください";
  }
  const v = Number(trimmed);
  if (v < 30 || v > 240) {
    return "目標 BPM は 30〜240 の範囲で入力してください";
  }
  if (v <= baseBpm) {
    return `目標 BPM をベース BPM（${baseBpm}）より大きくしてください`;
  }
  return null;
}

export function Metronome() {
  const {
    isPlaying,
    bpm,
    timeSignature,
    currentBeat,
    duration,
    timeLeft,
    tempoUpEnabled,
    targetBpm,
    tempoStep,
    currentBpm,
    start,
    stop,
    setBpm,
    setTimeSignature,
    setDuration,
    setTempoUpEnabled,
    setTargetBpm,
    setTempoStep,
  } = useMetronome();

  // 目標 BPM は入力中の文字列をそのまま保持し、Start 時にまとめて検証する
  const [targetInput, setTargetInput] = useState(String(targetBpm));
  const [targetError, setTargetError] = useState<string | null>(null);
  // BPM 入力欄の編集中の文字列。null のときは実際の BPM を表示する
  const [bpmDraft, setBpmDraft] = useState<string | null>(null);
  const [bpmError, setBpmError] = useState<string | null>(null);

  const totalBeats = BEATS_PER_MEASURE[timeSignature];
  const hasAccent = timeSignature !== "none";
  const progress = duration > 0 ? timeLeft / duration : 1;

  // テンポアップ
  const rampRunning = isPlaying && tempoUpEnabled;
  const bpmLocked = rampRunning;
  const displayBpm = rampRunning ? currentBpm : bpm;
  // 再生中は確定済みの targetBpm、停止中は入力中の値でプレビューする
  const draftTarget = Number(targetInput);
  const draftValid = validateTarget(targetInput, bpm) === null;
  const planTarget = rampRunning ? targetBpm : draftTarget;
  const plan = getTempoUpPlan(duration, bpm, planTarget, tempoStep);
  const elapsed = duration - timeLeft;
  const stage = getTempoUpStage(elapsed, plan);
  const nextStepIn = (stage + 1) * plan.segmentSeconds - elapsed;

  /** 目標 BPM を delta だけ増減する。入力が数値でなければベース BPM を起点にする */
  function stepTarget(delta: number) {
    setTargetError(null);
    setTargetInput((prev) => {
      const trimmed = prev.trim();
      const current = /^\d+$/.test(trimmed) ? Number(trimmed) : bpm;
      return String(Math.min(240, Math.max(30, current + delta)));
    });
  }

  const targetDownPress = useRepeatPress(() => stepTarget(-1));
  const targetUpPress = useRepeatPress(() => stepTarget(1));

  function handleTargetBpm(e: React.ChangeEvent<HTMLInputElement>) {
    setTargetInput(e.target.value);
    setTargetError(null);
  }

  function handlePlayButton() {
    if (isPlaying) {
      stop();
      return;
    }
    if (bpmDraft !== null) {
      const error = validateBpm(bpmDraft);
      if (error) {
        setBpmError(error);
        return;
      }
      setBpmDraft(null);
    }
    setBpmError(null);
    if (tempoUpEnabled) {
      const error = validateTarget(targetInput, bpm);
      if (error) {
        setTargetError(error);
        return;
      }
      setTargetBpm(Number(targetInput));
    }
    setTargetError(null);
    start();
  }

  /** スライダー・±ボタンで BPM を変えたときは、編集中の入力を破棄する */
  function changeBpm(value: number) {
    setBpmDraft(null);
    setBpmError(null);
    setBpm(value);
  }

  function handleBpmInput(e: React.ChangeEvent<HTMLInputElement>) {
    changeBpm(Number(e.target.value));
  }

  function handleBpmNumber(e: React.ChangeEvent<HTMLInputElement>) {
    const text = e.target.value;
    setBpmDraft(text);
    setBpmError(null);
    // 正しい値になった時点でテンポに反映する（丸めはしない）
    const v = parseBpm(text);
    if (v !== null) setBpm(v);
  }

  function handleBpmBlur() {
    // 入力が正しければ表示を実際の BPM に戻す。
    // 再生中は Start での検証がないため、正しくない入力は破棄して実際の BPM に戻す
    if (bpmDraft === null) return;
    if (parseBpm(bpmDraft) !== null || isPlaying) setBpmDraft(null);
  }

  function handleDurationMinutes(e: React.ChangeEvent<HTMLInputElement>) {
    const mins = parseInt(e.target.value, 10);
    if (!isNaN(mins) && mins >= 0) setDuration(mins * 60);
  }

  return (
    <div className="metronome">
      <h1 className="metronome-title">Metronome</h1>

      {/* Beat indicators */}
      <div className="beat-indicators">
        {Array.from({ length: totalBeats }, (_, i) => (
          <div
            key={i}
            className={[
              "beat-dot",
              hasAccent && i === 0 ? "beat-dot--accent" : "",
              currentBeat === i ? "beat-dot--active" : "",
            ]
              .filter(Boolean)
              .join(" ")}
          />
        ))}
      </div>

      {/* Timer display */}
      <div className="timer-section">
        <div className={`timer-display ${isPlaying && timeLeft <= 10 ? "timer-display--urgent" : ""}`}>
          {formatTime(timeLeft)}
        </div>
        <div className="timer-progress-bar">
          <div className="timer-progress-fill" style={{ width: `${progress * 100}%` }} />
        </div>
        <div className="timer-controls">
          <span className="timer-label">練習時間</span>
          <div className="timer-presets">
            {PRESET_MINUTES.map((min) => (
              <button
                key={min}
                className={`preset-btn ${duration === min * 60 ? "preset-btn--active" : ""}`}
                onClick={() => setDuration(min * 60)}
                disabled={isPlaying}
              >
                {min}m
              </button>
            ))}
          </div>
          <div className="timer-custom">
            <input
              type="number"
              className="timer-number-input"
              value={Math.floor(duration / 60)}
              min={1}
              max={180}
              onChange={handleDurationMinutes}
              disabled={isPlaying}
              aria-label="練習時間（分）"
            />
            <span className="timer-unit">分</span>
          </div>
        </div>
      </div>

      {/* BPM display */}
      <div className="bpm-display">
        <button
          className="bpm-btn"
          onClick={() => changeBpm(bpm - 1)}
          disabled={bpmLocked}
          aria-label="BPM を下げる"
        >
          −
        </button>
        <div className="bpm-value">
          <input
            type="number"
            className="bpm-number-input"
            value={bpmLocked || bpmDraft === null ? displayBpm : bpmDraft}
            min={30}
            max={240}
            onChange={handleBpmNumber}
            onBlur={handleBpmBlur}
            aria-invalid={bpmError !== null}
            disabled={bpmLocked}
            aria-label="BPM"
          />
          <span className="bpm-label">{tempoUpEnabled ? "ベース BPM" : "BPM"}</span>
        </div>
        <button
          className="bpm-btn"
          onClick={() => changeBpm(bpm + 1)}
          disabled={bpmLocked}
          aria-label="BPM を上げる"
        >
          ＋
        </button>
      </div>

      {/* BPM slider */}
      <input
        type="range"
        className="bpm-slider"
        min={30}
        max={240}
        value={displayBpm}
        onChange={handleBpmInput}
        disabled={bpmLocked}
        aria-label="BPM スライダー"
      />
      <div className="bpm-range-labels">
        <span>30</span>
        <span>240</span>
      </div>
      {bpmError && (
        <p className="bpm-error" role="alert">
          {bpmError}
        </p>
      )}

      {/* Tempo up */}
      <div className={`tempo-up ${tempoUpEnabled ? "tempo-up--on" : ""}`}>
        <label className="tempo-up-switch">
          <input
            type="checkbox"
            role="switch"
            checked={tempoUpEnabled}
            onChange={(e) => setTempoUpEnabled(e.target.checked)}
            disabled={isPlaying}
          />
          <span className="tempo-up-switch-track" aria-hidden="true" />
          <span className="tempo-up-switch-label">テンポアップ</span>
        </label>

        {tempoUpEnabled && (
          <div className="tempo-up-body">
            <div className="tempo-up-row">
              <span className="tempo-up-field-label">目標 BPM</span>
              <div className="stepper">
                <button
                  type="button"
                  className="stepper-btn"
                  {...targetDownPress}
                  disabled={isPlaying}
                  aria-label="目標 BPM を下げる"
                >
                  −
                </button>
                <input
                  type="number"
                  inputMode="numeric"
                  className="timer-number-input tempo-up-target-input"
                  value={rampRunning ? targetBpm : targetInput}
                  min={30}
                  max={240}
                  onChange={handleTargetBpm}
                  disabled={isPlaying}
                  aria-label="目標 BPM"
                  aria-invalid={targetError !== null}
                />
                <button
                  type="button"
                  className="stepper-btn"
                  {...targetUpPress}
                  disabled={isPlaying}
                  aria-label="目標 BPM を上げる"
                >
                  ＋
                </button>
              </div>
            </div>
            <div className="tempo-up-row">
              <span className="tempo-up-field-label">上げ幅</span>
              <div className="timer-presets">
                {STEP_PRESETS.map((st) => (
                  <button
                    key={st}
                    className={`preset-btn ${tempoStep === st ? "preset-btn--active" : ""}`}
                    onClick={() => setTempoStep(st)}
                    disabled={isPlaying}
                  >
                    +{st}
                  </button>
                ))}
              </div>
            </div>

            {targetError ? (
              <p className="tempo-up-info tempo-up-info--warn" role="alert">
                {targetError}
              </p>
            ) : rampRunning ? (
              <p className="tempo-up-info">
                {bpm} → {targetBpm} BPM ・ 段階 {stage}/{plan.steps}
                {stage < plan.steps && <> ・ 次のアップまで {formatShortTime(nextStepIn)}</>}
              </p>
            ) : !draftValid ? (
              <p className="tempo-up-info">
                目標 BPM をベース BPM（{bpm}）より大きく、240 以下で入力してください
              </p>
            ) : (
              <p className="tempo-up-info">
                {bpm} → {draftTarget} BPM を {plan.steps} 回に分けて +{tempoStep} ずつ
                （{formatShortTime(plan.segmentSeconds)} ごと）
              </p>
            )}
          </div>
        )}
      </div>

      {/* Start/Stop */}
      <button
        className={`play-btn ${isPlaying ? "play-btn--stop" : "play-btn--start"}`}
        onClick={handlePlayButton}
      >
        {isPlaying ? "Stop" : "Start"}
      </button>

      {/* Time signature */}
      <div className="time-sig-section">
        <span className="time-sig-label">拍子</span>
        <div className="time-sig-buttons">
          {TIME_SIGNATURES.map((ts) => (
            <button
              key={ts}
              className={`time-sig-btn ${timeSignature === ts ? "time-sig-btn--active" : ""}`}
              onClick={() => setTimeSignature(ts)}
            >
              {TIME_SIGNATURE_LABELS[ts]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

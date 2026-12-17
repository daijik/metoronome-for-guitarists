import { useCallback, useEffect, useRef } from "react";

/** 長押しを始めてから連続実行に入るまでの待ち時間（ms） */
const INITIAL_DELAY = 400;
/** 連続実行の間隔（ms） */
const REPEAT_INTERVAL = 80;

/**
 * タップで 1 回、長押しで連続して action を実行するボタン用のハンドラを返す。
 * action は押している間に何度も呼ばれるため、関数型の setState などで最新の値を使うこと。
 */
export function useRepeatPress(action: () => void) {
  const actionRef = useRef(action);
  useEffect(() => {
    actionRef.current = action;
  });
  const timerRef = useRef<number | null>(null);

  const stopRepeat = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => stopRepeat, [stopRepeat]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return;
      stopRepeat();
      actionRef.current();
      const repeat = () => {
        actionRef.current();
        timerRef.current = window.setTimeout(repeat, REPEAT_INTERVAL);
      };
      timerRef.current = window.setTimeout(repeat, INITIAL_DELAY);
    },
    [stopRepeat],
  );

  // キーボード（Enter / Space）で押したときは click だけが届く（detail === 0）
  const onClick = useCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    if (e.detail === 0) actionRef.current();
  }, []);

  return {
    onPointerDown,
    onPointerUp: stopRepeat,
    onPointerLeave: stopRepeat,
    onPointerCancel: stopRepeat,
    onClick,
    // スマホの長押しで出るコンテキストメニューを抑止する
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };
}

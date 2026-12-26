// Line-level before/after diff builder for Living Documentation proposal review.

export interface DiffLine {
  type: 'unchanged' | 'added' | 'removed';
  text: string;
}

export function computeLineDiff(beforeText: string, afterText: string): DiffLine[] {
  const beforeLines = beforeText ? beforeText.split(/\r?\n/) : [];
  const afterLines = afterText ? afterText.split(/\r?\n/) : [];

  if (beforeLines.length === 0) {
    return afterLines.map((text) => ({ type: 'added', text }));
  }
  if (afterLines.length === 0) {
    return beforeLines.map((text) => ({ type: 'removed', text }));
  }

  // LCS matrix for clean deterministic line diffs (bounded for huge docs)
  const m = beforeLines.length;
  const n = afterLines.length;
  if (m * n > 40_000) {
    return [
      ...beforeLines.map((text) => ({ type: 'removed' as const, text })),
      ...afterLines.map((text) => ({ type: 'added' as const, text })),
    ];
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (beforeLines[i - 1] === afterLines[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const result: DiffLine[] = [];
  let i = m;
  let j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && beforeLines[i - 1] === afterLines[j - 1]) {
      result.push({ type: 'unchanged', text: beforeLines[i - 1] });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      result.push({ type: 'added', text: afterLines[j - 1] });
      j--;
    } else {
      result.push({ type: 'removed', text: beforeLines[i - 1] });
      i--;
    }
  }

  return result.reverse();
}

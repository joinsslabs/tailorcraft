import React from 'react';

interface DiffViewProps {
  before: string;
  after: string;
}

interface DiffToken {
  type: 'same' | 'added' | 'removed';
  text: string;
}

function computeWordDiff(before: string, after: string): DiffToken[] {
  const a = before.split(/(\s+)/);
  const b = after.split(/(\s+)/);
  const m = a.length;
  const n = b.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const tokens: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      tokens.push({ type: 'same', text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      tokens.push({ type: 'removed', text: a[i] });
      i++;
    } else {
      tokens.push({ type: 'added', text: b[j] });
      j++;
    }
  }
  while (i < m) {
    tokens.push({ type: 'removed', text: a[i++] });
  }
  while (j < n) {
    tokens.push({ type: 'added', text: b[j++] });
  }
  return tokens;
}

export const DiffView: React.FC<DiffViewProps> = ({ before, after }) => {
  const tokens = computeWordDiff(before, after);

  return (
    <div className="diff-box">
      {tokens.map((tok, idx) => {
        if (tok.type === 'removed') {
          return (
            <span key={idx} className="diff-removed">
              {tok.text}
            </span>
          );
        }
        if (tok.type === 'added') {
          return (
            <span key={idx} className="diff-added">
              {tok.text}
            </span>
          );
        }
        return <span key={idx}>{tok.text}</span>;
      })}
    </div>
  );
};

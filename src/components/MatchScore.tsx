import { useEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { AnalysisResult } from '../types';

/** Counts from the last number shown to the new one. */
function useCountUp(target: number) {
  const [shown, setShown] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    const from = current.current;
    if (from === target) return;
    const length = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 650;
    const begun = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, Math.max(0, (now - begun) / length));
      current.current = Math.round(from + (target - from) * (1 - (1 - t) ** 3));
      setShown(current.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return shown;
}

interface MatchScoreProps {
  analysis: AnalysisResult;
  reviewed: number;
  pending: number;
}

/** The score band above the edits. Rejecting counts as progress too, so honesty is never the slow route. */
export function MatchScore({ analysis, reviewed, pending }: MatchScoreProps) {
  const score = analysis.atsScore;
  const shown = useCountUp(score);
  const [last, setLast] = useState({ score, gain: 0, turn: 0 });
  if (last.score !== score) setLast({ score, gain: score - last.score, turn: last.turn + 1 });
  const total = reviewed + pending;
  const best = Math.max(score, analysis.potentialScore);

  return (
    <div className="match-score">
      <div className="match-score-num" role="img" aria-label={`${score}% match`}>
        {shown}
        <small>%</small>
        {last.gain > 0 && (
          <span key={last.turn} className="match-gain">
            +{last.gain}
          </span>
        )}
      </div>
      <div className="match-score-side">
        <div className="match-score-row">
          <strong>
            {analysis.matchedCount} of {analysis.totalKeywords} skills matched
          </strong>
          {best > score && <span>Up to {best}%</span>}
        </div>
        <div className="match-score-track">
          <i className="match-score-best" style={{ width: `${best}%` }} />
          <i className="match-score-fill" style={{ width: `${score}%` }} />
        </div>
        <div className="match-score-row match-score-review">
          <span>
            {reviewed} of {total} edits reviewed
          </span>
        </div>
      </div>
    </div>
  );
}

/** Where the matches are, group by group. */
export function CategoryBars({ analysis }: { analysis: AnalysisResult }) {
  return (
    <div className="score-panel">
      {analysis.totalKeywords < 4 && (
        <div className="overused-pill">
          <AlertTriangle size={14} />
          <span>
            Only {analysis.totalKeywords} {analysis.totalKeywords === 1 ? 'skill' : 'skills'} found in this job post. Paste the full
            description for a fair score.
          </span>
        </div>
      )}
      {analysis.overusedKeywords.length > 0 && (
        <div className="overused-pill">
          <AlertTriangle size={14} />
          <span>
            Repeated too often: {analysis.overusedKeywords.map((k) => `${k.term} (${k.count}x)`).join(', ')}
          </span>
        </div>
      )}
      {analysis.categoryScores.map((cat) => (
        <div key={cat.category}>
          <div className="cat-bar-top">
            <span>{cat.label}</span>
            <span className="cat-bar-count">
              {cat.matched}/{cat.total}
            </span>
          </div>
          <div className="cat-bar-track">
            <div className="cat-bar-fill" style={{ width: `${cat.percent}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

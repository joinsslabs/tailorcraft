import React from 'react';
import { AlertTriangle, TrendingUp } from 'lucide-react';
import type { AnalysisResult } from '../types';

interface ScoreRingProps {
  analysis: AnalysisResult;
}

export const ScoreRing: React.FC<ScoreRingProps> = ({ analysis }) => {
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (analysis.atsScore / 100) * circumference;

  const scoreColor =
    analysis.atsScore >= 80
      ? '#10b981'
      : analysis.atsScore >= 55
        ? '#f59e0b'
        : '#ef4444';

  return (
    <div className="score-panel">
      <div className="score-header">
        <div className="score-ring-wrap">
          <svg width="84" height="84" viewBox="0 0 84 84">
            <circle
              cx="42"
              cy="42"
              r={radius}
              fill="none"
              stroke="rgba(148, 163, 184, 0.2)"
              strokeWidth="7"
            />
            <circle
              cx="42"
              cy="42"
              r={radius}
              fill="none"
              stroke={scoreColor}
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={offset}
              transform="rotate(-90 42 42)"
              style={{ transition: 'stroke-dashoffset 0.5s ease, stroke 0.3s ease' }}
            />
          </svg>
          <div className="score-ring-value">
            <span className="score-num">{analysis.atsScore}%</span>
            <span className="score-sub">ATS Match</span>
          </div>
        </div>

        <div className="score-meta">
          <div className="score-stat-row">
            <span className="badge-matched">{analysis.matchedCount} matched</span>
            <span className="badge-missing">{analysis.missingCount} missing</span>
          </div>
          {analysis.potentialScore > analysis.atsScore && (
            <div className="potential-pill">
              <TrendingUp size={13} />
              <span>Up to {analysis.potentialScore}% with pending edits</span>
            </div>
          )}
          {analysis.totalKeywords < 4 && (
            <div className="overused-pill">
              <AlertTriangle size={13} />
              <span>
                Only {analysis.totalKeywords} {analysis.totalKeywords === 1 ? 'skill' : 'skills'} found in this job post. Paste the full
                description for a fair score.
              </span>
            </div>
          )}
          {analysis.overusedKeywords.length > 0 && (
            <div className="overused-pill" title="Avoid keyword stuffing (>4 mentions)">
              <AlertTriangle size={13} />
              <span>
                Dense: {analysis.overusedKeywords.map((k) => `${k.term} (${k.count}x)`).join(', ')}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="category-bars">
        {analysis.categoryScores.map((cat) => (
          <div key={cat.category} className="cat-bar-item">
            <div className="cat-bar-top">
              <span>{cat.label}</span>
              <span className="cat-bar-count">
                {cat.matched}/{cat.total}
              </span>
            </div>
            <div className="cat-bar-track">
              <div
                className="cat-bar-fill"
                style={{
                  width: `${cat.percent}%`,
                  backgroundColor:
                    cat.percent >= 80 ? '#10b981' : cat.percent >= 50 ? 'var(--brand-track)' : '#f59e0b',
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

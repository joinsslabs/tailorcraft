import React, { useState } from 'react';
import { Check, X, Pencil, Sparkles, Quote, ArrowRight, Ban } from 'lucide-react';
import type { TailorSuggestion } from '../types';
import { DiffView } from './DiffView';

interface SuggestionCardProps {
  suggestion: TailorSuggestion;
  isActive: boolean;
  /** Shown as one line in the queue until it is opened. */
  collapsed: boolean;
  onSelect: () => void;
  onAccept: (id: string, customText?: string) => void;
  onReject: (id: string) => void;
  onExcludeKeyword: (keyword: string) => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  technical: 'Technical',
  tools: 'Tools & Cloud',
  domain: 'Domain',
  soft: 'Leadership',
  action: 'Action',
};

export const SuggestionCard: React.FC<SuggestionCardProps> = ({
  suggestion,
  isActive,
  collapsed,
  onSelect,
  onAccept,
  onReject,
  onExcludeKeyword,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [draftText, setDraftText] = useState(suggestion.afterText);

  const handleAccept = (e: React.MouseEvent) => {
    e.stopPropagation();
    onAccept(suggestion.id, isEditing ? draftText : undefined);
    setIsEditing(false);
  };

  const handleReject = (e: React.MouseEvent) => {
    e.stopPropagation();
    onReject(suggestion.id);
    setIsEditing(false);
  };

  const isResolved = suggestion.status !== 'pending';

  if (collapsed) {
    return (
      <button type="button" className="sug-row" onClick={onSelect}>
        <span className={`sug-dot dot-${suggestion.importance}`} title={suggestion.importance} />
        <strong>{suggestion.keyword}</strong>
        <span className="sug-row-where">{suggestion.targetLabel}</span>
        {suggestion.impactScore > 0 && <span className="sug-row-gain">+{suggestion.impactScore}</span>}
      </button>
    );
  }

  return (
    <div
      onClick={onSelect}
      className={`sug-card ${isActive ? 'sug-card-active' : ''} ${
        suggestion.status === 'accepted'
          ? 'sug-card-accepted'
          : suggestion.status === 'rejected'
            ? 'sug-card-rejected'
            : ''
      }`}
    >
      <div className="sug-card-top">
        <div className="sug-badges">
          <span className={`cat-pill cat-${suggestion.category}`}>
            {CATEGORY_LABELS[suggestion.category] || suggestion.category}
          </span>
          <span className={`imp-pill imp-${suggestion.importance}`}>
            {suggestion.importance === 'required' ? 'Required' : 'Preferred'}
          </span>
          {suggestion.impactScore > 0 && (
            <span className="impact-pill">+{suggestion.impactScore} match</span>
          )}
        </div>
        <span className="sug-target">{suggestion.targetLabel}</span>
      </div>

      <div className="sug-title-row">
        <div className="sug-keyword-title">
          {suggestion.type === 'add_skill' ? (
            <>
              Add skill <strong>{suggestion.keyword}</strong>
            </>
          ) : suggestion.type === 'enhance_summary' ? (
            <>
              <Sparkles size={14} className="inline-icon" /> Tailor Summary for{' '}
              <strong>{suggestion.keyword}</strong>
            </>
          ) : (
            <>
              Weave <strong>{suggestion.keyword}</strong> into bullet
            </>
          )}
        </div>
      </div>

      <p className="sug-reason">{suggestion.reason}</p>

      {suggestion.contextSnippet && (
        <div className="sug-context">
          <Quote size={12} />
          <span>JD: “{suggestion.contextSnippet}”</span>
        </div>
      )}

      {isEditing ? (
        <div className="sug-edit-wrap" onClick={(e) => e.stopPropagation()}>
          <textarea
            className="sug-edit-textarea"
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            aria-label="Edit suggestion"
            rows={suggestion.type === 'add_skill' ? 1 : 3}
          />
        </div>
      ) : suggestion.type === 'add_skill' ? (
        <div className="sug-skill-preview">
          <span className="skill-preview-label">{suggestion.targetSkillCategory}</span>
          <ArrowRight size={13} />
          <span className="skill-chip-new">+ {suggestion.afterText}</span>
        </div>
      ) : (
        <DiffView before={suggestion.beforeText || ''} after={suggestion.afterText} />
      )}

      <div className="sug-actions">
        {!isResolved ? (
          <>
            <button
              type="button"
              className="btn-accept"
              onClick={handleAccept}
              disabled={isEditing && !draftText.trim()}
              title="Accept and apply to resume (Shortcut: A)"
            >
              <b aria-hidden="true">A</b>
              <span>{isEditing ? 'Save & Accept' : 'Accept'}</span>
            </button>
            <button
              type="button"
              className="btn-reject"
              onClick={handleReject}
              title="Reject suggestion (Shortcut: R)"
            >
              <b aria-hidden="true">R</b>
              <span>Reject</span>
            </button>
            <button
              type="button"
              className="btn-exclude"
              onClick={(e) => {
                e.stopPropagation();
                onExcludeKeyword(suggestion.keyword);
              }}
              title="Truthfulness Guardrail: I don't have this skill — never suggest it"
            >
              <Ban size={13} />
              <span>Never used</span>
            </button>
            <button
              type="button"
              className="btn-edit-inline"
              onClick={(e) => {
                e.stopPropagation();
                setDraftText(suggestion.afterText);
                setIsEditing(!isEditing);
              }}
              title="Customize wording before accepting"
            >
              <Pencil size={13} />
              <span>{isEditing ? 'Cancel' : 'Edit'}</span>
            </button>
          </>
        ) : (
          <div className="resolved-badge">
            {suggestion.status === 'accepted' ? (
              <span className="resolved-accepted">
                <Check size={14} /> Applied to resume
              </span>
            ) : (
              <span className="resolved-rejected">
                <X size={14} /> Dismissed
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

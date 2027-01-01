import { useEffect, useState } from 'react';
import { Copy, Mail, MessageCircle, Share2, X } from 'lucide-react';
import { api } from '../lib/api';
import { Modal } from './Modal';

interface InviteModalProps {
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function InviteModal({ onClose, onNotify }: InviteModalProps) {
  const [link, setLink] = useState<string | null>(null);
  const [joined, setJoined] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [message, setMessage] = useState('Applying for jobs? This shows how well your resume matches an advert and what to change. It’s free to start.');

  useEffect(() => {
    let live = true;
    api<{ code: string; joined: number }>('/api/friends/invite', {}).then(
      (r) => {
        if (!live) return;
        setLink(`${window.location.origin}/?via=${r.code}`);
        setJoined(r.joined);
      },
      (err) => live && setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
    );
    return () => {
      live = false;
    };
  }, [tries]);

  const copy = (text: string, done: string) =>
    navigator.clipboard.writeText(text).then(
      () => onNotify(done),
      () => onNotify('Your browser blocked copying. Select the text and copy it yourself.')
    );
  const text = `${message.trim()}\n\n${link}`.trim();

  return (
    <Modal label="Invite a friend" className="invite" onClose={onClose}>
      <div className="modal-header">
        <h3>Invite a friend</h3>
        <button type="button" className="btn-icon-close" aria-label="Close" onClick={onClose}>
          <X size={16} />
        </button>
      </div>
      <p>Know someone looking for work? Send them your link.</p>
      {error ? (
        <div className="modal-error" role="alert">
          {error}{' '}
          <button
            type="button"
            className="link-button"
            onClick={() => {
              setError(null);
              setTries(tries + 1);
            }}
          >
            Try again
          </button>
        </div>
      ) : !link ? (
        <p role="status">Getting your link…</p>
      ) : (
        <>
          <label>
            Your message
            <textarea className="textarea-base" rows={4} maxLength={600} value={message} onChange={(e) => setMessage(e.target.value)} />
          </label>
          <label>
            Your link
            <span className="invite-link">
              <input className="input-base" readOnly value={link} onFocus={(e) => e.target.select()} />
              <button type="button" className="btn btn-outline" onClick={() => void copy(link, 'Link copied')}>
                <Copy size={15} /> Copy
              </button>
            </span>
          </label>
          <div className="invite-send">
            <a className="btn btn-accent" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={16} /> WhatsApp
            </a>
            <a className="btn btn-primary" href={`mailto:?subject=${encodeURIComponent('Help with your job search')}&body=${encodeURIComponent(text.replace(/\n/g, '\r\n'))}`}>
              <Mail size={16} /> Email
            </a>
            {typeof navigator.share === 'function' ? (
              // Closing the share sheet rejects too, and needs no message.
              <button type="button" className="btn btn-primary" onClick={() => void navigator.share({ text }).catch(() => {})}>
                <Share2 size={16} /> More
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => void copy(text, 'Message and link copied')}>
                <Copy size={16} /> Copy message
              </button>
            )}
          </div>
          <p className="invite-count">
            {joined ? <strong>{joined === 1 ? '1 friend has joined' : `${joined} friends have joined`} from your link.</strong> : 'When someone joins from your link, they’ll be counted here.'}
          </p>
          <p className="invite-small">You send it yourself. The link doesn’t show your name or email, and we only tell you how many joined, not who.</p>
        </>
      )}
    </Modal>
  );
}

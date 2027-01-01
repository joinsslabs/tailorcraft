import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { fetchPlan, formatPlan, startCheckout, type Plan } from '../lib/account';
import { Modal } from './Modal';

export function UpgradeModal({ onClose }: { onClose: () => void }) {
  const [plan, setPlan] = useState<Plan | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchPlan().then(setPlan);
  }, []);

  return (
    <Modal label="Subscribe to Pro" onClose={onClose}>
      <div className="modal-header">
        <h3>Find jobs that fit with Pro</h3>
        <button type="button" className="btn-icon-close" aria-label="Close" onClick={onClose}>
          <X size={16} />
        </button>
      </div>
      <ul className="upgrade-list">
        {[
          'Search live job boards from your resume',
          'See every role scored and ranked against you',
          'Get new jobs for your searches by email',
          'Get help tailoring your resume, letter and answers for each job',
          'Change career: see what carries over and reshape your resume',
          'Compare job offers and ask for more with confidence',
          'See which applications get interviews, and what to do next',
          'Carry on from any device with private, locked sync',
          'Take a spoken mock interview for each job, with follow-ups and feedback',
          'Fill in most of an application form with one click, then submit it yourself',
        ].map((f) => (
          <li key={f}>
            <Check size={15} /> {f}
          </li>
        ))}
      </ul>
      {plan && <p className="upgrade-price">{formatPlan(plan)}. Cancel any time.</p>}
      {plan === null && (
        <p className="modal-desc">Subscriptions aren’t open yet. Everything else in TailorCraftedCV is free.</p>
      )}
      {error && (
        <div className="modal-error" role="alert">
          {error}
        </div>
      )}
      <div className="modal-actions">
        <button type="button" className="btn-secondary-sm" onClick={onClose}>
          Not now
        </button>
        {plan && (
          <button
            type="button"
            className="btn-primary-sm"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await startCheckout();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Could not start checkout.');
                setBusy(false);
              }
            }}
          >
            {busy ? 'Opening checkout…' : 'Subscribe with Paystack'}
          </button>
        )}
      </div>
    </Modal>
  );
}

import React, { useEffect, useRef } from 'react';

interface ModalProps {
  label: string;
  className?: string;
  onClose: () => void;
  children: React.ReactNode;
}

/** Native dialog: the browser handles focus trapping, Escape and the inert background. */
export const Modal: React.FC<ModalProps> = ({ label, className = '', onClose, children }) => {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={`modal-card no-print ${className}`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => {
        // The backdrop belongs to the dialog element; its content is padded by .modal-body.
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="modal-body">{children}</div>
    </dialog>
  );
};

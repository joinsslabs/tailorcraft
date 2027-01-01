import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';

/** Records a practice answer for playback. It never leaves the page and is gone when the question changes. */
export function Recorder({ onError }: { onError: (msg: string) => void }) {
  const [recording, setRecording] = useState(false);
  const [clip, setClip] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const gone = useRef(false);

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      if (recorder.current?.state === 'recording') recorder.current.stop();
    };
  }, []);
  useEffect(() => () => void (clip && URL.revokeObjectURL(clip)), [clip]);

  if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices) return null;

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const stop = () => stream.getTracks().forEach((t) => t.stop());
      if (gone.current) return stop();
      const parts: Blob[] = [];
      const r = new MediaRecorder(stream);
      r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = () => {
        stop();
        if (gone.current) return;
        setRecording(false);
        setClip(URL.createObjectURL(new Blob(parts, { type: r.mimeType })));
      };
      recorder.current = r;
      setClip(null);
      r.start();
      setRecording(true);
    } catch {
      onError('The microphone isn’t available. Allow it in your browser, or practise out loud without recording.');
    }
  };

  return (
    <div className="prep-recorder">
      <button type="button" className="btn btn-quiet" onClick={recording ? () => recorder.current?.stop() : start}>
        {recording ? <Square size={15} fill="currentColor" /> : <Mic size={16} />} {recording ? 'Stop recording' : clip ? 'Record again' : 'Record yourself'}
      </button>
      {clip && <audio controls src={clip} aria-label="Your recorded answer" />}
      {!recording && <small>Stays on this device. It isn’t saved or sent anywhere.</small>}
    </div>
  );
}

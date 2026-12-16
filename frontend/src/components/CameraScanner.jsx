import { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { Modal } from './ui.jsx';

export default function CameraScanner({ onCode, onClose }) {
  const video = useRef(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let controls;
    let done = false;
    new BrowserMultiFormatReader()
      .decodeFromConstraints({ video: { facingMode: 'environment' } }, video.current, (result, _err, c) => {
        if (result && !done) {
          done = true;
          c.stop();
          onCode(result.getText());
        }
      })
      .then((c) => { controls = c; if (done) c.stop(); })
      .catch(() => setError('Camera unavailable. Allow camera access (needs https or localhost), or use a USB scanner.'));
    return () => { done = true; controls?.stop(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Modal title="Scan barcode" onClose={onClose}>
      {error ? <p className="text-sm text-rose-700">{error}</p> : <video ref={video} className="w-full rounded-lg bg-black" />}
    </Modal>
  );
}

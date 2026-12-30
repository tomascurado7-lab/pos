import React, { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import { Camera, Keyboard, RefreshCw, X } from 'lucide-react';

interface BarcodeScannerModalProps {
  open: boolean;
  title?: string;
  onClose: () => void;
  onScan: (code: string) => void;
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  open,
  title = 'Digitalizar código de barras ou QR',
  onClose,
  onScan,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');
  const [manualCode, setManualCode] = useState('');

  const stopCamera = () => {
    try {
      controlsRef.current?.stop();
    } catch {
      // ignore stop race
    }
    controlsRef.current = null;
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
    setScanning(false);
  };

  const startCamera = async (deviceId?: string) => {
    setError('');
    stopCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('A câmara não está disponível neste navegador. Use a introdução manual ou um leitor USB/Bluetooth.');
      return;
    }
    try {
      const hints = new Map();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [
        BarcodeFormat.EAN_13,
        BarcodeFormat.EAN_8,
        BarcodeFormat.UPC_A,
        BarcodeFormat.UPC_E,
        BarcodeFormat.CODE_128,
        BarcodeFormat.QR_CODE,
      ]);
      const reader = new BrowserMultiFormatReader(hints);

      const allDevices = await BrowserMultiFormatReader.listVideoInputDevices();
      setDevices(allDevices);
      const preferred =
        deviceId ||
        allDevices.find((d) => /back|rear|traseira|environment/i.test(d.label))?.deviceId ||
        allDevices[0]?.deviceId;
      if (preferred) setSelectedDeviceId(preferred);

      if (!videoRef.current) return;
      setScanning(true);

      controlsRef.current = await reader.decodeFromVideoDevice(
        preferred || undefined,
        videoRef.current,
        (result) => {
          if (result) {
            const text = result.getText().trim();
            if (text) {
              stopCamera();
              onScan(text);
              onClose();
            }
          }
        },
      );
    } catch (err) {
      setScanning(false);
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')) {
        setError('Permissão de câmara recusada. Autorize o acesso nas definições do navegador ou introduza o código manualmente.');
      } else {
        setError('Não foi possível iniciar a câmara. Pode utilizar o campo manual abaixo ou um leitor externo.');
      }
    }
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      setError('');
      setManualCode('');
    }
    return () => {
      stopCamera();
    };
  }, [open]);

  if (!open) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim();
    if (!cleaned) return;
    stopCamera();
    onScan(cleaned);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 backdrop-blur-[2px] p-3 sm:p-4 animate-backdrop-in scroll-contain">
      <div className="w-full max-w-lg max-h-[92dvh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xl animate-modal-in">
        <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              EAN-13 · EAN-8 · UPC-A · Code 128 · QR Code
            </p>
          </div>
          <button
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Fechar scanner"
            className="press-scale min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto scroll-contain p-4 sm:p-5 space-y-4">
          <div className="relative aspect-[4/3] w-full rounded-lg overflow-hidden bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center">
            <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
            {!scanning && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center bg-slate-950/85">
                <Camera className="w-8 h-8 text-slate-400" />
                <p className="text-sm text-slate-300 max-w-xs">
                  A câmara só é ativada quando confirmar abaixo e é encerrada automaticamente ao fechar.
                </p>
                <button
                  onClick={() => {
                    void startCamera(selectedDeviceId || undefined);
                  }}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-white text-slate-900 hover:bg-slate-100 transition-colors"
                >
                  Ativar câmara
                </button>
              </div>
            )}
            {scanning && (
              <div className="pointer-events-none absolute inset-x-10 top-1/2 -translate-y-1/2 h-24 border border-emerald-400/80 rounded-md" />
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
              {error}
            </div>
          )}

          {devices.length > 1 && (
            <div className="flex items-center gap-2">
              <select
                value={selectedDeviceId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedDeviceId(id);
                  if (scanning) void startCamera(id);
                }}
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {devices.map((d, i) => (
                  <option key={d.deviceId || i} value={d.deviceId}>
                    {d.label || `Câmara ${i + 1}`}
                  </option>
                ))}
              </select>
              <button
                onClick={() => {
                  void startCamera(selectedDeviceId || undefined);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Trocar
              </button>
            </div>
          )}

          <form onSubmit={handleManualSubmit} className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
              <Keyboard className="w-3.5 h-3.5" />
              Alternativa manual ou leitor USB / Bluetooth
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Introduza o código de barras ou SKU"
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-300"
                autoFocus
              />
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 whitespace-nowrap shrink-0"
              >
                Procurar
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

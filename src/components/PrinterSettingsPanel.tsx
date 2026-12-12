import React, { useState } from 'react';
import { Bluetooth, Printer, Unplug } from 'lucide-react';
import { StoreSettings } from '../types/pos';
import { useBluetoothPrinter } from '../utils/bluetoothPrinter';

interface PrinterSettingsPanelProps {
  settings: StoreSettings;
  onSavePrinterPrefs: (
    nextWidth: '58mm' | '80mm',
    nextAutoPrint: boolean
  ) => Promise<void> | void;
  title?: string;
  subtitle?: string;
}

export const PrinterSettingsPanel: React.FC<PrinterSettingsPanelProps> = ({
  settings,
  onSavePrinterPrefs,
  title = 'Penyambungan Printer Bluetooth (Thermal ESC/POS)',
  subtitle = 'Sambungkan langsung ke printer thermal 58mm atau 80mm via Bluetooth dari perangkat ini.',
}) => {
  const bt = useBluetoothPrinter();
  const [btTestMsg, setBtTestMsg] = useState<string | null>(null);
  const [prefMsg, setPrefMsg] = useState<string | null>(null);

  const paperWidth = settings.Lebar_Kertas || '58mm';
  const autoPrint = Boolean(settings.Auto_Print_Bluetooth);

  const handleTogglePrefs = async (
    nextWidth: '58mm' | '80mm',
    nextAutoPrint: boolean
  ) => {
    setPrefMsg(null);
    await onSavePrinterPrefs(nextWidth, nextAutoPrint);
    setPrefMsg(
      `Pengaturan printer disimpan (${nextWidth}${
        nextAutoPrint ? ', Auto Cetak Aktif' : ', Cetak Manual'
      }).`
    );
  };

  const handleTestBluetoothPrint = async () => {
    setBtTestMsg(null);
    try {
      await bt.printTestPage({
        ...settings,
        Lebar_Kertas: paperWidth,
      });
      setBtTestMsg('Halaman tes berhasil dikirim ke printer Bluetooth!');
    } catch (err) {
      setBtTestMsg(
        err instanceof Error
          ? err.message
          : 'Gagal mencetak tes ke printer Bluetooth.'
      );
    }
  };

  return (
    <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#2C1E16] text-[#F7F1E5] flex items-center justify-center shrink-0">
            <Bluetooth className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display font-bold text-lg text-[#2C1E16]">
              {title}
            </h2>
            <p className="text-xs text-[#6E5647]">{subtitle}</p>
          </div>
        </div>

        <span
          className={`px-3 py-1 rounded-lg text-xs font-semibold border ${
            bt.connected
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-[#F7F1E5] border-[#E4D8C5] text-[#6E5647]'
          }`}
        >
          {bt.connected ? `Tersambung: ${bt.deviceName}` : 'Belum Tersambung'}
        </span>
      </div>

      {!bt.supported && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
          Browser ini belum mendukung Web Bluetooth API. Untuk cetak langsung via
          Bluetooth, buka aplikasi menggunakan <strong>Google Chrome</strong> di
          Android atau Desktop. Mode cetak browser (58mm/80mm) tetap selalu
          tersedia.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
        <div>
          <span className="block text-xs font-semibold text-[#2C1E16] mb-1.5">
            Ukuran Kertas Printer Thermal
          </span>
          <div className="grid grid-cols-2 gap-2">
            {(['58mm', '80mm'] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => handleTogglePrefs(w, autoPrint)}
                className={`py-2.5 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                  paperWidth === w
                    ? 'bg-[#B07D4F] text-white border-[#B07D4F]'
                    : 'bg-white text-[#2C1E16] border-[#E4D8C5] hover:bg-[#F7F1E5]'
                }`}
              >
                Kertas {w}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center justify-between p-3 rounded-xl bg-[#F7F1E5]/70 border border-[#E4D8C5] cursor-pointer">
          <div>
            <div className="text-xs font-semibold text-[#2C1E16]">
              Otomatis Cetak Bluetooth Setelah Bayar
            </div>
            <div className="text-[11px] text-[#6E5647]">
              Langsung mencetak jika printer Bluetooth tersambung
            </div>
          </div>
          <input
            type="checkbox"
            checked={autoPrint}
            onChange={(e) => handleTogglePrefs(paperWidth, e.target.checked)}
            className="w-4 h-4 accent-[#B07D4F] cursor-pointer"
          />
        </label>
      </div>

      {(bt.error || btTestMsg || prefMsg) && (
        <div
          className={`p-3 rounded-xl border text-xs ${
            bt.error
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {bt.error || btTestMsg || prefMsg}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => bt.connect()}
          disabled={bt.connecting || !bt.supported}
          className="px-4 py-2.5 rounded-xl bg-[#B07D4F] hover:bg-[#94653B] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <Bluetooth className="w-4 h-4" />
          <span>
            {bt.connecting
              ? 'Mencari Printer...'
              : bt.connected
              ? 'Ganti Printer Bluetooth'
              : 'Hubungkan Printer Bluetooth'}
          </span>
        </button>

        {bt.connected && (
          <>
            <button
              type="button"
              onClick={handleTestBluetoothPrint}
              disabled={bt.printing}
              className="px-4 py-2.5 rounded-xl bg-[#2C1E16] hover:bg-[#3E2B20] text-[#F7F1E5] text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-4 h-4" />
              <span>{bt.printing ? 'Mencetak...' : 'Tes Cetak Struk'}</span>
            </button>

            <button
              type="button"
              onClick={() => bt.disconnect()}
              className="px-3.5 py-2.5 rounded-xl border border-[#E4D8C5] text-xs font-semibold text-red-700 hover:bg-red-50 flex items-center gap-1.5 cursor-pointer"
            >
              <Unplug className="w-4 h-4" />
              <span>Putuskan</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { Download, MonitorDown, X, CheckCircle2, Sparkles, ExternalLink } from 'lucide-react';

interface InstallShortcutModalProps {
  canNativeInstall: boolean;
  onNativeInstall: () => Promise<void>;
  onClose: () => void;
}

export const InstallShortcutModal: React.FC<InstallShortcutModalProps> = ({
  canNativeInstall,
  onNativeInstall,
  onClose
}) => {
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const appUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname.replace(/index\.html$/, '')}`
      : 'https://thierrymarteau1973-afk.github.io/noctua-ie/';

  const icoUrl = `${appUrl.replace(/\/$/, '')}/icons/noctua-ie.ico?v=2`;

  const handleNative = async () => {
    await onNativeInstall();
    setStatusMessage(
      'Installation lancée : vérifiez la fenêtre de confirmation de votre navigateur pour placer l’icône Noctua IE sur votre bureau.'
    );
  };

  const handleDownloadWindowsInstaller = () => {
    // Script Windows transparent qui télécharge l'icône chouette électrique (.ico)
    // et crée le raccourci "Noctua IE.lnk" directement sur le Bureau Windows.
    const psOneLiner = [
      `$dir = Join-Path $env:LOCALAPPDATA 'NoctuaIE'`,
      `New-Item -ItemType Directory -Force -Path $dir | Out-Null`,
      `$ico = Join-Path $dir 'noctua-ie-v2.ico'`,
      `Invoke-WebRequest -Uri '${icoUrl}' -OutFile $ico`,
      `$desktop = [Environment]::GetFolderPath('Desktop')`,
      `$ws = New-Object -ComObject WScript.Shell`,
      `$lnk = $ws.CreateShortcut((Join-Path $desktop 'Noctua IE.lnk'))`,
      `$edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'`,
      `$chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'`,
      `if (Test-Path $chrome) { $lnk.TargetPath = $chrome; $lnk.Arguments = '--app=${appUrl}' } elseif (Test-Path $edge) { $lnk.TargetPath = $edge; $lnk.Arguments = '--app=${appUrl}' } else { $lnk.TargetPath = '${appUrl}' }`,
      `$lnk.IconLocation = "$ico,0"`,
      `$lnk.Description = 'Noctua IE - Veille Economique Predictive & OSINT'`,
      `$lnk.Save()`,
      `Start-Process -FilePath 'ie4uinit.exe' -ArgumentList '-show' -WindowStyle Hidden -ErrorAction SilentlyContinue`,
      `Write-Host 'Raccourci Noctua IE cree sur le Bureau Windows !' -ForegroundColor Cyan`
    ].join('; ');

    const cmdContent = [
      '@echo off',
      'chcp 65001 >nul',
      'echo Installation du raccourci Noctua IE avec son icone sur le Bureau Windows...',
      `powershell -NoProfile -ExecutionPolicy Bypass -Command "${psOneLiner}"`,
      'echo.',
      'echo Termine ! Vous pouvez fermer cette fenetre.',
      'timeout /t 3 >nul'
    ].join('\r\n');

    const blob = new Blob([cmdContent], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Installer-Raccourci-Noctua-IE.cmd';
    a.click();
    URL.revokeObjectURL(url);

    setStatusMessage(
      'Fichier « Installer-Raccourci-Noctua-IE.cmd » téléchargé ! Double-cliquez dessus dans vos Téléchargements pour créer automatiquement le raccourci avec l’icône Noctua IE sur votre Bureau Windows.'
    );
  };

  return (
    <div
      className="fixed inset-0 z-[1500] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="Installer le raccourci Noctua IE sur le bureau"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-2xl border-2 border-cyan-electric bg-[#0C1629] shadow-2xl"
      >
        {/* En-tête avec l'icône réelle de la chouette électrique */}
        <div className="flex items-center justify-between border-b-2 border-slate-700 bg-[#071020] px-5 py-4">
          <div className="flex items-center gap-3">
            <img
              src="./icons/icon-192.png?v=2"
              alt="Icône Noctua IE"
              className="h-14 w-14 rounded-xl border-2 border-cyan-electric shadow-cyan-glow"
            />
            <div>
              <h2 className="text-base font-extrabold text-white">
                Installer le raccourci Noctua IE sur votre bureau
              </h2>
              <p className="text-xs text-cyan-200">
                Raccourci Windows avec l&apos;icône officielle de la chouette électrique
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-lg border-2 border-slate-400 bg-[#14223B] px-2.5 py-1.5 text-xs font-bold text-white hover:border-cyan-electric"
          >
            <X className="w-4 h-4" />
            Fermer
          </button>
        </div>

        <div className="space-y-4 p-5 text-sm text-slate-100">
          {/* Option 1 : Installation PWA native 1 clic (Chrome / Edge) */}
          <div className="rounded-xl border-2 border-cyan-electric/70 bg-[#081224] p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-extrabold text-cyan-electric">
              <Sparkles className="w-4 h-4" />
              Méthode 1 (Directe Chrome / Edge — recommandée)
            </div>
            {canNativeInstall ? (
              <>
                <p className="text-xs text-slate-200">
                  Votre navigateur est prêt pour l&apos;installation directe en 1 clic avec
                  l&apos;icône Noctua IE sur votre bureau Windows :
                </p>
                <button
                  type="button"
                  onClick={handleNative}
                  className="stitch-btn-primary w-full py-2.5"
                >
                  <MonitorDown className="w-4 h-4 text-cyan-electric" />
                  Installer l&apos;application Noctua IE maintenant (1 clic)
                </button>
              </>
            ) : (
              <p className="text-xs text-slate-200 leading-relaxed">
                Dans <strong>Chrome</strong> ou <strong>Edge</strong>, cliquez sur la petite icône{' '}
                <strong>« Installer »</strong> tout à droite de la barre d&apos;adresse (ou ouvrez
                le menu <strong>⋮ / …</strong> → <em>Applications</em> →{' '}
                <strong>Installer Noctua IE</strong>). L&apos;icône chouette électrique sera placée
                directement sur votre bureau Windows.
              </p>
            )}
          </div>

          {/* Option 2 : Créateur de raccourci Bureau Windows avec .ico intégré */}
          <div className="rounded-xl border-2 border-emerald-400/70 bg-emerald-950/25 p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-300">
              <Download className="w-4 h-4" />
              Méthode 2 (Raccourci Bureau Windows automatique avec icône .ico)
            </div>
            <p className="text-xs text-slate-200">
              Fonctionne sur tous les PC Windows (même depuis Firefox ou si l&apos;icône
              d&apos;installation Chrome/Edge n&apos;apparaît pas) : téléchargez ce petit lanceur et
              double-cliquez dessus pour poser immédiatement l&apos;icône{' '}
              <strong>Noctua IE</strong> sur votre Bureau.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDownloadWindowsInstaller}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border-2 border-emerald-400 bg-emerald-600/35 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-600/55"
              >
                <MonitorDown className="w-4 h-4 text-emerald-200" />
                Créer le raccourci Bureau Windows (.cmd)
              </button>
              <a
                href="./icons/noctua-ie.ico"
                download="noctua-ie.ico"
                className="stitch-btn py-2 text-xs"
                title="Télécharger uniquement le fichier icône Windows (.ico)"
              >
                <ExternalLink className="w-3.5 h-3.5 text-cyan-electric" />
                Icône .ico
              </a>
            </div>
          </div>

          {statusMessage && (
            <div className="flex items-start gap-2 rounded-xl border-2 border-emerald-400 bg-emerald-950/70 p-3 text-xs font-bold text-emerald-100">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              <span>{statusMessage}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

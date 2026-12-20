import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Download } from "lucide-react";

export default function PwaInstallButton() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(() => {
    if (typeof window === "undefined") return false;
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true
    );
  });

  useEffect(() => {
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      toast.success("Aplikasi Mager Outdoor berhasil terpasang!");
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (isInstalled) return null;

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        setDeferredPrompt(null);
      }
      return;
    }

    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    if (isIOS) {
      toast("Di Safari iOS, ketuk tombol Share lalu pilih 'Add to Home Screen'.", {
        duration: 5000,
      });
    } else {
      toast("Buka menu browser (⋮) lalu pilih 'Install App' / 'Tambahkan ke Layar Utama'.", {
        duration: 5000,
      });
    }
  };

  return (
    <button
      type="button"
      onClick={handleInstallClick}
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold shadow-xl shadow-emerald-950/30 border border-emerald-400/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
    >
      <Download className="w-4 h-4 shrink-0" />
      <span>Install Aplikasi</span>
    </button>
  );
}

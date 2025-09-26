'use client'
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

export default function Home() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  function onStartUpload() {
    setError(null);
    fileInputRef.current?.click();
  }

  function onMap() {
    router.push("/webmap");
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    // validate type
    const allowed = ["image/jpeg", "image/jpg", "image/png", "image/tiff"]; 
    if (!allowed.includes(file.type)) {
      setError("Le fichier doit être une image JPEG, JPG, PNG ou TIFF.");
      e.target.value = "";
      return;
    }

    const form = new FormData();
    form.append("file", file);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/extract-parcel");
    xhr.responseType = "text";
    setUploading(true);
    setProgress(0);
    setError(null);

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable) {
        const pct = Math.round((evt.loaded / evt.total) * 100);
        setProgress(pct);
      }
    };

    xhr.onerror = () => {
      setUploading(false);
      setError("Erreur réseau lors du téléversement.");
    };

    xhr.onload = () => {
      setUploading(false);
      try {
        const json = JSON.parse(xhr.responseText || "{}");
        if (xhr.status >= 200 && xhr.status < 300 && json?.handoff) {
          router.push(`/webmap?handoff=${encodeURIComponent(json.handoff)}`);
        } else {
          setError(json?.error || "Le traitement a échoué.");
        }
      } catch {
        setError("Réponse invalide du serveur.");
      }
    };

    xhr.send(form);
  }

  return (
    <section className="relative overflow-hidden min-h-[88svh] w-full flex items-center bg-app">
      <div className="absolute inset-0" aria-hidden>
        <div className="absolute -top-40 -right-40 w-[520px] h-[520px] rounded-full" style={{ background: "radial-gradient(40% 40% at 50% 50%, color-mix(in oklab, var(--primary) 20%, transparent) 0%, transparent 100%)" }} />
        <div className="absolute -bottom-40 -left-40 w-[520px] h-[520px] rounded-full" style={{ background: "radial-gradient(40% 40% at 50% 50%, color-mix(in oklab, var(--secondary) 18%, transparent) 0%, transparent 100%)" }} />
      </div>

      <div className="relative z-[1] container-app py-16 md:py-24 grid md:grid-cols-12 gap-10">
        <div className="md:col-span-7 flex flex-col items-start">
          <span className="badge mb-4">Expertise foncière assistée par IA</span>
          <h1 className="text-4xl md:text-6xl font-extrabold leading-[1.1] tracking-tight mb-5 text-foreground">
            Analysez vos levés topographiques et détectez les empiètements en quelques secondes
          </h1>

          {uploading && (
            <div className="mt-4 w-full sm:w-[420px]" aria-live="polite">
              <div className="progress">
                <div className="progress-bar" style={{ width: `${progress}%` }} />
              </div>
              <div className="mt-2 text-sm text-secondary">{progress}%</div>
            </div>
          )}

          {error && (
            <div className="mt-3 text-sm text-danger" role="status">{error}</div>
          )}
        </div>

        <div className="md:col-span-5">
          <div className="relative w-full h-[300px] md:h-[380px] rounded-xl overflow-hidden shadow gradient-primary">
            <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "radial-gradient(#ffffff 1px, transparent 1px)", backgroundSize: "16px 16px" }} />
            <div className="absolute bottom-0 left-0 right-0 p-5">
              <div className="bg-white/90 rounded-lg p-4 card">
                <div className="text-sm font-semibold mb-2 text-primary">Prêt à démarrer ?</div>
                <p className="text-sm mb-3 text-foreground">
                  Importez un fichier image (JPEG, PNG, TIFF). Nous validerons le type et lancerons l'OCR.
                </p>
                <button onClick={onStartUpload} className="btn btn-primary w-full h-11">
                  {uploading ? "Traitement..." : "Choisir un levé"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/tiff"
        onChange={handleFileChange}
        style={{ display: "none" }}
      />
    </section>
  );
}

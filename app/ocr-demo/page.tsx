"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Script from "next/script";

export default function OcrDemoPage() {
  const [sdkReady, setSdkReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string>("");
  const [imageUrl, setImageUrl] = useState<string>("");
  const [fileName, setFileName] = useState<string>("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  const canRun = useMemo(() => sdkReady && !busy, [sdkReady, busy]);

  const loadImageAsDataUrl = useCallback((file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        resolve(String(reader.result));
      };
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.readAsDataURL(file);
    });
  }, []);

  const handleFileChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setResult("");
    setFileName(file.name);
    const dataUrl = await loadImageAsDataUrl(file);
    setImageUrl(dataUrl);
  }, [loadImageAsDataUrl]);

  const runOcr = useCallback(async () => {
    try {
      setBusy(true);
      setError(null);
      setResult("");

      const g: any = globalThis as any;
      const puterFn = g?.puter?.ai?.img2txt;
      if (typeof puterFn !== "function") {
        throw new Error("Puter.js not available. Ensure the script is loaded and this page runs client-side.");
      }

      if (!imageUrl) {
        throw new Error("Please select an image first.");
      }

      const text: any = await puterFn(imageUrl);
      if (typeof text !== "string" || text.trim().length === 0) {
        throw new Error("No text detected in image.");
      }

      setResult(text.trim());
    } catch (err: any) {
      setError(err?.message || String(err));
    } finally {
      setBusy(false);
    }
  }, [imageUrl]);

  const reset = useCallback(() => {
    setError(null);
    setResult("");
    setImageUrl("");
    setFileName("");
    inputRef.current?.value && (inputRef.current.value = "");
  }, []);

  return (
    <main className="min-h-screen p-6 flex flex-col items-center gap-6">
      <Script
        src="https://js.puter.com/v2/"
        strategy="afterInteractive"
        onLoad={() => setSdkReady(true)}
        onError={() => setSdkReady(false)}
      />

      <div className="w-full max-w-3xl flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">Puter.js OCR Demo</h1>
        <p className="text-sm opacity-80">
          This demo runs OCR fully in the browser via Puter.js. Select an image, then extract the text.
        </p>

        <div className="flex items-center gap-3">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="border rounded p-2"
          />
          <button
            onClick={runOcr}
            disabled={!canRun || !imageUrl}
            className={`px-4 py-2 rounded text-white ${(!canRun || !imageUrl) ? "bg-gray-400" : "bg-blue-600 hover:bg-blue-700"}`}
            title={!sdkReady ? "Puter SDK not loaded yet" : undefined}
          >
            {busy ? "Processing..." : "Extract Text"}
          </button>
          <button onClick={reset} className="px-3 py-2 rounded border">Reset</button>
        </div>

        {fileName && (
          <div className="text-sm opacity-80">Selected: {fileName}</div>
        )}

        {imageUrl && (
          <div className="border rounded p-3">
            <div className="text-sm font-medium mb-2">Preview</div>
            <img src={imageUrl} alt="preview" className="max-h-80 object-contain" />
          </div>
        )}

        {error && (
          <div className="border border-red-300 bg-red-50 text-red-700 p-3 rounded">
            <div className="font-semibold mb-1">Error</div>
            <pre className="whitespace-pre-wrap text-sm">{error}</pre>
          </div>
        )}

        {result && (
          <div className="border bg-white p-3 rounded">
            <div className="font-semibold mb-2">Detected Text</div>
            <pre className="whitespace-pre-wrap text-sm">{result}</pre>
          </div>
        )}

        <div className="text-xs opacity-70">
          Status: {sdkReady ? "Puter SDK Ready" : "Loading Puter SDK..."}
        </div>
      </div>
    </main>
  );
}

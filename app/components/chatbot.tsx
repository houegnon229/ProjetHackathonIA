"use client";
import { useState, useRef, useEffect } from "react";

type Message = {
  role: "user" | "bot";
  text?: string;
  file?: {
    url: string;
    type: "image" | "audio";
    mime: string;
    name: string;
  };
};

function getFileType(mime: string): "image" | "audio" | undefined {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("audio/")) return "audio";
  return undefined;
}

export default function ChatbotButton() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [streamedText, setStreamedText] = useState("");
  const [streamError, setStreamError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus();
    }
    console.log("[Chatbot] open state changed:", open);
  }, [open]);

  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
    console.log("[Chatbot] messages updated:", messages);
    console.log("[Chatbot] streamedText:", streamedText);
    console.log("[Chatbot] streaming:", streaming);
  }, [messages, open, streamedText, streaming]);

  useEffect(() => {
    if (file) {
      const url = URL.createObjectURL(file);
      setFilePreview(url);
      console.log("[Chatbot] File selected:", file);
      return () => {
        URL.revokeObjectURL(url);
        console.log("[Chatbot] File preview URL revoked");
      };
    } else {
      setFilePreview(null);
      console.log("[Chatbot] File cleared");
    }
  }, [file]);

  async function sendMessage(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!input.trim() && !file) {
      console.log("[Chatbot] sendMessage: nothing to send");
      return;
    }

    let userMsg: Message = { role: "user" };
    if (input.trim()) userMsg.text = input;
    if (file && filePreview) {
      userMsg.file = {
        url: filePreview,
        type: getFileType(file.type)!,
        mime: file.type,
        name: file.name,
      };
    }
    setMessages((msgs) => [...msgs, userMsg]);
    console.log("[Chatbot] User message sent:", userMsg);
    setInput("");
    setLoading(true);
    setStreaming(false);
    setStreamedText("");
    setStreamError(null);

    try {
      let res: Response;
      if (file) {
        // Send as multipart/form-data
        const form = new FormData();
        if (input.trim()) form.append("question", input);
        form.append("file", file);
        console.log("[Chatbot] Sending multipart/form-data to /api/ai");
        res = await fetch("/api/ai", {
          method: "POST",
          body: form,
        });
      } else {
        // Send as JSON
        console.log("[Chatbot] Sending JSON to /api/ai:", { question: input });
        res = await fetch("/api/ai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: input }),
        });
      }
      console.log("[Chatbot] Response status:", res.status);

      if (!res.ok) throw new Error("Erreur lors de la requête");

      // Handle streaming response
      const contentType = res.headers.get("Content-Type") || "";
      console.log("[Chatbot] Response Content-Type:", contentType);
      
      if (contentType.includes("text/plain") && res.body) {
        setStreaming(true);
        setStreamedText("");
        let botText = "";
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let done = false;
        
        while (!done) {
          const { value, done: doneReading } = await reader.read();
          done = doneReading;
          if (value) {
            const chunk = decoder.decode(value, { stream: !done });
            botText += chunk;
            setStreamedText(botText);
            console.log("[Chatbot] Streaming chunk:", chunk);
          }
        }
        
        setMessages((msgs) => [
          ...msgs,
          { role: "bot", text: botText.trim() || "Je n'ai pas compris." },
        ]);
        setStreaming(false);
        console.log("[Chatbot] Bot streamed response:", botText.trim());
      } else {
        // Fallback: not streaming, just JSON
        const data = await res.json();
        setMessages((msgs) => [
          ...msgs,
          { role: "bot", text: data?.response || "Je n'ai pas compris." },
        ]);
        console.log("[Chatbot] Bot JSON response:", data);
      }
    } catch (err) {
      setStreamError("Erreur lors de la communication avec le chatbot.");
      setMessages((msgs) => [
        ...msgs,
        { role: "bot", text: "Erreur lors de la communication avec le chatbot." },
      ]);
      console.error("[Chatbot] Error in sendMessage:", err);
    } finally {
      setLoading(false);
      setFile(null);
      setFilePreview(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setStreaming(false);
      console.log("[Chatbot] sendMessage finished");
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) {
      console.log("[Chatbot] No file selected");
      return;
    }
    const type = getFileType(f.type);
    if (!type) {
      alert("Seuls les images et audios sont acceptés.");
      e.target.value = "";
      console.warn("[Chatbot] File type not accepted:", f.type);
      return;
    }
    setFile(f);
    console.log("[Chatbot] File chosen:", f);
  }

  function handleRemoveFile() {
    setFile(null);
    setFilePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    console.log("[Chatbot] File removed");
  }

  // Use shared design tokens in globals.css

  return (
    <>
      {/* Floating Button */}
      <button
        aria-label="Ouvrir le chatbot"
        onClick={() => {
          setOpen((o) => !o);
          console.log("[Chatbot] Floating button clicked, open:", !open);
        }}
        className="fixed z-50 bottom-6 right-6 btn-fab flex items-center justify-center transition-all"
      >
        <svg width="32" height="32" fill="none" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="12" fill="white" opacity="0.18"/>
          <path d="M7 10h10M7 14h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.5"/>
        </svg>
      </button>

      {/* Chatbot Window */}
      {open && (
        <div
          className="fixed z-50 sm:bottom-24 bottom-20 right-6 sm:left-auto sm:right-6 left-2 right-2 max-w-[95vw] sm:w-[370px] card flex flex-col bg-surface/95 backdrop-blur-sm"
          style={{ minHeight: "380px", maxHeight: "80svh" }}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-3 border-b border-muted rounded-t-2xl bg-app/60">
            <span className="font-bold text-lg text-primary flex items-center gap-2">
              <svg width="22" height="22" viewBox="0 0 20 20" fill="none">
                <circle cx="10" cy="10" r="10" fill="currentColor" opacity="0.12"/>
                <path d="M6 9h8M6 13h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.5"/>
              </svg>
              Chatbot
            </span>
            <button
              aria-label="Fermer"
              onClick={() => {
                setOpen(false);
                console.log("[Chatbot] Close button clicked");
              }}
              className="text-foreground/60 hover:text-primary transition"
            >
              <svg width="22" height="22" viewBox="0 0 20 20" fill="none">
                <path d="M6 6l8 8M14 6l-8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              </svg>
            </button>
          </div>
          {/* Chat Area */}
          <div
            className="flex-1 overflow-y-auto px-5 py-4 space-y-3 text-[15px] bg-app"
          >
            {messages.length === 0 && (
              <div className="text-gray-400 text-center mt-10">
                <span className="text-2xl block mb-2">🤖</span>
                Posez-moi une question foncière, ou envoyez une image ou un audio !
              </div>
            )}
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`px-4 py-2.5 rounded-2xl max-w-[80%] shadow-sm ${
                    msg.role === "user" ? "bubble-user rounded-br-md" : "bubble-bot rounded-bl-md"
                  }`}
                  style={{ wordBreak: "break-word" }}
                >
                  {msg.file && msg.file.type === "image" && (
                    <img
                      src={msg.file.url}
                      alt={msg.file.name}
                      className="rounded-lg mb-2 max-w-full max-h-40 border border-muted shadow"
                      style={{ objectFit: "contain" }}
                    />
                  )}
                  {msg.file && msg.file.type === "audio" && (
                    <audio
                      controls
                      src={msg.file.url}
                      className="w-full mb-2"
                      style={{ outline: "none" }}
                    />
                  )}
                  {msg.text && <span>{msg.text}</span>}
                </div>
              </div>
            ))}
            {/* Messenger-like pending response */}
            {(loading || streaming) && (
              <div className="flex justify-start">
                <div className={`bubble-bot px-4 py-2.5 rounded-2xl max-w-[80%] rounded-bl-md flex items-center`}>
                  {streaming ? (
                    <span>
                      {streamedText}
                      <span className="inline-block animate-pulse ml-1" style={{ opacity: 0.5 }}>▍</span>
                    </span>
                  ) : (
                    <span className="flex gap-1 items-center h-5">
                      <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "0ms", opacity: .8 }}></span>
                      <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "120ms", opacity: .6 }}></span>
                      <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "240ms", opacity: .45 }}></span>
                    </span>
                  )}
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>
          {/* Input Area */}
          <form
            onSubmit={sendMessage}
            className="flex items-center gap-2 px-5 py-3 border-t border-muted bg-surface/80 rounded-b-2xl backdrop-blur-sm"
          >
            {/* File input button */}
            <div className="relative">
              <button
                type="button"
                aria-label="Joindre un fichier"
                className="p-2 rounded-lg bg-muted/50 hover:bg-muted text-primary transition"
                onClick={() => {
                  fileInputRef.current?.click();
                  console.log("[Chatbot] File input button clicked");
                }}
                disabled={loading || streaming}
                tabIndex={-1}
              >
                <svg width="22" height="22" fill="none" viewBox="0 0 24 24">
                  <rect x="4" y="11" width="16" height="2" rx="1" fill="currentColor"/>
                  <rect x="11" y="4" width="2" height="16" rx="1" fill="currentColor"/>
                </svg>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,audio/*"
                className="absolute left-0 top-0 w-full h-full opacity-0 cursor-pointer"
                style={{ display: "none" }}
                onChange={handleFileChange}
                disabled={loading || streaming}
                tabIndex={-1}
              />
            </div>
            {/* File preview */}
            {file && filePreview && (
              <div className="flex items-center gap-1">
                {getFileType(file.type) === "image" ? (
                  <img
                    src={filePreview}
                    alt={file.name}
                    className="w-8 h-8 object-cover rounded shadow border border-muted"
                  />
                ) : (
                  <span className="inline-flex items-center text-primary">
                    <svg width="20" height="20" fill="none" viewBox="0 0 20 20">
                      <circle cx="10" cy="10" r="9" stroke="currentColor" strokeWidth="1.5"/>
                      <path d="M7 7v6l6-3-6-3z" fill="currentColor"/>
                    </svg>
                  </span>
                )}
                <span className="text-xs text-foreground/70 max-w-[80px] truncate">{file.name}</span>
                <button
                  type="button"
                  aria-label="Supprimer le fichier"
                  className="ml-1 text-foreground/50 hover:text-danger"
                  onClick={handleRemoveFile}
                  tabIndex={-1}
                >
                  <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
                    <path d="M6 6l8 8M14 6l-8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  </svg>
                </button>
              </div>
            )}
            {/* Text input */}
            <input
              ref={inputRef}
              type="text"
              className="flex-1 input text-[15px] bg-surface/90"
              placeholder="Votre question, ou envoyez un fichier…"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                console.log("[Chatbot] Input changed:", e.target.value);
              }}
              disabled={loading || streaming}
              onKeyDown={e => {
                if (e.key === "Enter" && !e.shiftKey) {
                  sendMessage();
                  console.log("[Chatbot] Enter pressed in input");
                }
              }}
              autoComplete="off"
            />
            <button
              type="submit"
              disabled={loading || streaming || (!input.trim() && !file)}
              className="btn btn-primary px-4 py-2 text-sm disabled:opacity-50"
           >
              Envoyer
            </button>
          </form>
        </div>
      )}
    </>
  );
}

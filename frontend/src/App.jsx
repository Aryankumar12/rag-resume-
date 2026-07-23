import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { Toaster, toast } from 'react-hot-toast';
import { AnimatePresence, motion } from 'framer-motion';
import {
  MessageSquareText,
  FileStack,
  Activity,
  PanelLeftClose,
  PanelLeft,
} from 'lucide-react';

import ThemeToggle from './components/ThemeToggle';
import UploadZone from './components/UploadZone';
import ChatMessage from './components/ChatMessage';
import ChatInput from './components/ChatInput';

const API_BASE = 'http://localhost:5000';

function App() {
  // ── State ──
  const [isDark, setIsDark] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [file, setFile] = useState(null);
  const [uploadStatus, setUploadStatus] = useState('idle');
  const [chatHistory, setChatHistory] = useState([]);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);

  const chatEndRef = useRef(null);

  // ── Theme persistence ──
  useEffect(() => {
    const saved = localStorage.getItem('rag-theme');
    if (saved === 'light') {
      setIsDark(false);
      document.body.classList.replace('dark', 'light');
    }
  }, []);

  const toggleTheme = () => {
    setIsDark((prev) => {
      const next = !prev;
      document.body.classList.replace(
        next ? 'light' : 'dark',
        next ? 'dark' : 'light'
      );
      localStorage.setItem('rag-theme', next ? 'dark' : 'light');
      return next;
    });
  };

  // ── Auto-scroll chat ──
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, loading]);

  // ── Upload handler ──
  const handleUpload = async () => {
    if (!file) {
      toast.error('Select a PDF first');
      return;
    }

    const formData = new FormData();
    formData.append('document', file);

    setUploadStatus('uploading');
    try {
      const res = await axios.post(`${API_BASE}/api/upload`, formData);
      const msg = res.data.message || '';
      if (msg.toLowerCase().includes('duplicate') || msg.toLowerCase().includes('already')) {
        setUploadStatus('duplicate');
        toast('Document already indexed', { icon: '⚡' });
      } else {
        setUploadStatus('success');
        toast.success('Document embedded successfully');
      }
    } catch {
      setUploadStatus('error');
      toast.error('Upload failed');
    }
  };

  // ── Ask handler ──
  const handleAsk = async () => {
    if (!question.trim()) return;

    const userMsg = { role: 'user', content: question };
    setChatHistory((prev) => [...prev, userMsg]);
    setQuestion('');
    setLoading(true);

    try {
      const res = await axios.post(`${API_BASE}/api/ask`, { question });
      const botMsg = {
        role: 'bot',
        content: res.data.answer,
        cached: res.data.cached,
      };
      setChatHistory((prev) => [...prev, botMsg]);

      if (res.data.cached) {
        toast('Served from cache', { icon: '⚡', duration: 2000 });
      }
    } catch {
      toast.error('Failed to get response');
      setChatHistory((prev) => [
        ...prev,
        { role: 'bot', content: 'Sorry, something went wrong. Please try again.' },
      ]);
    }
    setLoading(false);
  };

  return (
    <>
      {/* Grain overlay for texture */}
      <div className="grain-overlay" />

      {/* Toast notifications */}
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: isDark ? '#1a1a25' : '#ffffff',
            color: isDark ? '#e5e7eb' : '#374151',
            border: `1px solid ${isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'}`,
            borderRadius: '12px',
            fontSize: '14px',
          },
        }}
      />

      <div className="flex h-screen overflow-hidden relative">
        {/* ── Background Gradient Orbs ── */}
        <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10">
          <div className="absolute top-[-20%] left-[-10%] w-[600px] h-[600px] rounded-full bg-emerald-500/[0.04] blur-[120px] animate-float-slow" />
          <div className="absolute bottom-[-20%] right-[-10%] w-[500px] h-[500px] rounded-full bg-teal-500/[0.03] blur-[100px] animate-float-slow-reverse" />
        </div>

        {/* ── Sidebar ── */}
        <AnimatePresence>
          {sidebarOpen && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 340, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: 'easeInOut' }}
              className="h-screen border-r border-white/10 bg-surface-raised/50 backdrop-blur-xl flex flex-col overflow-hidden shrink-0"
            >
              <div className="p-5 flex flex-col h-full min-w-[340px]">
                {/* Sidebar Header */}
                <div className="flex items-center justify-between mb-8">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center">
                      <FileStack className="w-4 h-4 text-white" />
                    </div>
                    <h1 className="text-base font-semibold text-white tracking-tight">
                      DocuMind
                    </h1>
                  </div>
                  <ThemeToggle isDark={isDark} onToggle={toggleTheme} />
                </div>

                {/* Upload Section */}
                <div className="mb-6">
                  <h2 className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-3">
                    Document
                  </h2>
                  <UploadZone
                    onFileSelect={setFile}
                    uploadStatus={uploadStatus}
                    fileName={file?.name}
                    onUpload={handleUpload}
                  />
                </div>

                {/* Divider */}
                <div className="border-t border-white/[0.06] my-2" />

                {/* Info cards */}
                <div className="mt-4 space-y-3">
                  <h2 className="text-xs font-medium text-gray-500 uppercase tracking-wider mb-3">
                    System
                  </h2>
                  <InfoCard
                    icon={Activity}
                    label="Pipeline"
                    value="LangChain + Groq"
                  />
                  <InfoCard
                    icon={MessageSquareText}
                    label="Search"
                    value="Hybrid (Semantic + BM25)"
                  />
                </div>

                {/* Bottom Branding */}
                <div className="mt-auto pt-4 border-t border-white/[0.06]">
                  <p className="text-[11px] text-gray-600 text-center">
                    Powered by Pinecone · Groq · Redis
                  </p>
                </div>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* ── Main Chat Area ── */}
        <main className="flex-1 flex flex-col min-w-0 h-screen">
          {/* Top Bar */}
          <div className="shrink-0 flex items-center gap-3 px-5 py-3 border-b border-white/[0.06]">
            <button
              onClick={() => setSidebarOpen((p) => !p)}
              className="p-2 rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
              aria-label="Toggle sidebar"
            >
              {sidebarOpen ? (
                <PanelLeftClose className="w-4 h-4 text-gray-400" />
              ) : (
                <PanelLeft className="w-4 h-4 text-gray-400" />
              )}
            </button>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-gray-300">
                Document Q&A
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                RAG
              </span>
            </div>

            {/* Mobile theme toggle */}
            {!sidebarOpen && (
              <div className="ml-auto">
                <ThemeToggle isDark={isDark} onToggle={toggleTheme} />
              </div>
            )}
          </div>

          {/* Chat Messages */}
          <div className="flex-1 overflow-y-auto px-5 py-6">
            {chatHistory.length === 0 && !loading ? (
              <EmptyState />
            ) : (
              <div className="max-w-3xl mx-auto space-y-5">
                {chatHistory.map((msg, i) => (
                  <ChatMessage
                    key={i}
                    role={msg.role}
                    content={msg.content}
                    cached={msg.cached}
                  />
                ))}
                {loading && <ChatMessage isTyping />}
                <div ref={chatEndRef} />
              </div>
            )}
          </div>

          {/* Input Bar */}
          <div className="shrink-0 px-5 pb-5 pt-2">
            <div className="max-w-3xl mx-auto">
              <ChatInput
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onSubmit={handleAsk}
                disabled={loading}
              />
              <p className="text-[11px] text-gray-600 text-center mt-2">
                Responses are generated from your uploaded documents only
              </p>
            </div>
          </div>
        </main>
      </div>
    </>
  );
}

// ── Small info card component ──
function InfoCard({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/[0.02] border border-white/[0.06]">
      <Icon className="w-4 h-4 text-gray-500 shrink-0" />
      <div className="min-w-0">
        <p className="text-[11px] text-gray-500">{label}</p>
        <p className="text-xs text-gray-300 truncate">{value}</p>
      </div>
    </div>
  );
}

// ── Empty state illustration ──
function EmptyState() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.1 }}
      className="flex flex-col items-center justify-center h-full text-center px-4"
    >
      <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-500/10 to-teal-600/10 border border-emerald-500/10 flex items-center justify-center mb-6">
        <MessageSquareText className="w-7 h-7 text-emerald-400/60" />
      </div>
      <h3 className="text-lg font-medium text-gray-300 mb-2">
        Start a conversation
      </h3>
      <p className="text-sm text-gray-500 max-w-sm leading-relaxed">
        Upload a PDF document using the sidebar, then ask any question about its
        contents. Your answers are powered by AI with hybrid search.
      </p>

      <div className="flex flex-wrap justify-center gap-2 mt-6">
        {[
          'What is this document about?',
          'Summarize the key points',
          'List all technical terms',
        ].map((q) => (
          <span
            key={q}
            className="text-xs px-3 py-1.5 rounded-full bg-white/[0.03] border border-white/[0.08] text-gray-400"
          >
            {q}
          </span>
        ))}
      </div>
    </motion.div>
  );
}

export default App;
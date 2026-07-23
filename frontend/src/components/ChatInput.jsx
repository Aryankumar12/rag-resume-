import { useRef, useEffect } from 'react';
import { ArrowUp } from 'lucide-react';
import { motion } from 'framer-motion';

export default function ChatInput({ value, onChange, onSubmit, disabled }) {
  const textareaRef = useRef(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = Math.min(el.scrollHeight, 128) + 'px';
    }
  }, [value]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (value.trim() && !disabled) onSubmit();
    }
  };

  return (
    <div className="flex items-end gap-2 p-1.5 rounded-2xl bg-white/[0.03] border border-white/[0.08] backdrop-blur-sm">
      <textarea
        ref={textareaRef}
        value={value}
        onChange={onChange}
        onKeyDown={handleKeyDown}
        placeholder="Ask a question about your document..."
        rows={1}
        disabled={disabled}
        className="flex-1 bg-transparent text-sm text-gray-200 placeholder:text-gray-500 resize-none px-3 py-2.5 outline-none disabled:opacity-50"
      />
      <motion.button
        onClick={onSubmit}
        disabled={!value.trim() || disabled}
        whileTap={{ scale: 0.9 }}
        className="shrink-0 w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white disabled:opacity-30 disabled:cursor-not-allowed hover:from-emerald-400 hover:to-teal-500 transition-all duration-300 cursor-pointer"
      >
        <ArrowUp className="w-4 h-4" />
      </motion.button>
    </div>
  );
}

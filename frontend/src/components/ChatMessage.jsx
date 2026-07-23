import { motion } from 'framer-motion';
import { User, Bot, Zap } from 'lucide-react';
import ReactMarkdown from 'react-markdown';

export default function ChatMessage({ role, content, cached, isTyping }) {
  const isUser = role === 'user';

  if (isTyping) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-start gap-3 max-w-[80%]"
      >
        <div className="shrink-0 w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center">
          <Bot className="w-4 h-4 text-emerald-400" />
        </div>
        <div className="px-4 py-3 rounded-2xl rounded-tl-sm bg-white/[0.03] border border-white/[0.06]">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 bg-emerald-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
            <span className="w-2 h-2 bg-emerald-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
            <span className="w-2 h-2 bg-emerald-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse max-w-[80%] ml-auto' : 'max-w-[80%]'}`}
    >
      <div className={`shrink-0 w-8 h-8 rounded-lg flex items-center justify-center ${
        isUser
          ? 'bg-gradient-to-br from-emerald-500 to-teal-600'
          : 'bg-white/5 border border-white/10'
      }`}>
        {isUser ? (
          <User className="w-4 h-4 text-white" />
        ) : (
          <Bot className="w-4 h-4 text-emerald-400" />
        )}
      </div>

      <div className={`relative group ${
        isUser
          ? 'px-4 py-3 rounded-2xl rounded-tr-sm bg-gradient-to-br from-emerald-500/20 to-teal-600/20 border border-emerald-500/20'
          : 'px-4 py-3 rounded-2xl rounded-tl-sm bg-white/[0.03] border border-white/[0.06]'
      }`}>
        {isUser ? (
          <p className="text-sm text-gray-200 leading-relaxed">{content}</p>
        ) : (
          <div className="text-sm text-gray-300 leading-relaxed prose prose-invert prose-sm max-w-none prose-p:my-1 prose-headings:my-2 prose-ul:my-1 prose-ol:my-1 prose-li:my-0.5 prose-code:text-emerald-300 prose-code:bg-white/5 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-pre:bg-white/5 prose-pre:border prose-pre:border-white/10">
            <ReactMarkdown>{content}</ReactMarkdown>
          </div>
        )}

        {cached && (
          <div className="flex items-center gap-1 mt-2 text-xs text-amber-400/70">
            <Zap className="w-3 h-3" />
            <span>Cached response</span>
          </div>
        )}
      </div>
    </motion.div>
  );
}

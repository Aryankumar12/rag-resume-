import { useState, useRef } from 'react';
import { Upload, FileText, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export default function UploadZone({ onFileSelect, uploadStatus, fileName, onUpload }) {
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef(null);

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => setIsDragOver(false);

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragOver(false);
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile?.type === 'application/pdf') {
      onFileSelect(droppedFile);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files[0]) onFileSelect(e.target.files[0]);
  };

  const statusConfig = {
    idle: null,
    uploading: { icon: Loader2, text: 'Processing document...', color: 'text-blue-400', spin: true },
    success: { icon: CheckCircle2, text: 'Document embedded successfully', color: 'text-emerald-400', spin: false },
    error: { icon: AlertCircle, text: 'Upload failed. Try again.', color: 'text-red-400', spin: false },
    duplicate: { icon: CheckCircle2, text: 'Document already indexed', color: 'text-amber-400', spin: false },
  };

  const status = statusConfig[uploadStatus];

  return (
    <div className="space-y-4">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`relative group cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition-all duration-300 ${
          isDragOver
            ? 'border-emerald-400 bg-emerald-400/5 scale-[1.02]'
            : 'border-white/10 dark:hover:border-white/25 hover:border-gray-300 hover:bg-white/[0.02]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf"
          onChange={handleFileChange}
          className="hidden"
        />
        <div className="flex flex-col items-center gap-3">
          <div className={`p-3 rounded-xl transition-colors duration-300 ${
            isDragOver ? 'bg-emerald-400/10' : 'bg-white/5 group-hover:bg-white/10'
          }`}>
            <Upload className={`w-6 h-6 transition-colors duration-300 ${
              isDragOver ? 'text-emerald-400' : 'text-gray-400 group-hover:text-gray-300'
            }`} />
          </div>
          <div>
            <p className="text-sm font-medium text-gray-300 dark:text-gray-300">
              Drop your PDF here or <span className="text-emerald-400 underline underline-offset-2">browse</span>
            </p>
            <p className="text-xs text-gray-500 mt-1">Supports PDF documents up to 50MB</p>
          </div>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {fileName && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white/5 border border-white/10"
          >
            <div className="flex items-center gap-3 min-w-0">
              <FileText className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="text-sm text-gray-300 truncate">{fileName}</span>
            </div>
            <button
              onClick={(e) => { e.stopPropagation(); onUpload(); }}
              disabled={uploadStatus === 'uploading'}
              className="shrink-0 px-4 py-1.5 text-sm font-medium rounded-lg bg-gradient-to-r from-emerald-500 to-teal-500 text-white hover:from-emerald-400 hover:to-teal-400 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300 cursor-pointer"
            >
              {uploadStatus === 'uploading' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                'Embed'
              )}
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {status && (
          <motion.div
            key={uploadStatus}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`flex items-center gap-2 text-sm ${status.color}`}
          >
            <status.icon className={`w-4 h-4 ${status.spin ? 'animate-spin' : ''}`} />
            <span>{status.text}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

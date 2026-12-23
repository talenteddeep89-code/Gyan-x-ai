import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { Check, Copy } from 'lucide-react';

interface MarkdownRendererProps {
  content: string;
}

function isSafeHttpUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url, 'https://localhost');
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const CodeBlock: React.FC<{ language?: string; codeText: string }> = ({
  language,
  codeText,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="my-3.5 overflow-hidden rounded-xl border border-slate-300/60 dark:border-sky-400/20 bg-[#080D18] text-slate-100 shadow-sm">
      <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#0E1627] px-4 py-2 text-xs text-slate-300">
        <span className="font-mono lowercase text-sky-400">{language || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy code</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-[13.5px] leading-relaxed font-mono custom-scrollbar">
        <code>{codeText}</code>
      </pre>
    </div>
  );
};

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  return (
    <div className="gyanx-markdown text-[15.5px] leading-[1.7] text-[#0F172A] dark:text-[#F1F5F9] break-words space-y-3">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          h1: ({ children }) => (
            <h1 className="text-xl font-semibold text-slate-950 dark:text-white mt-5 mb-2">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-lg font-semibold text-slate-950 dark:text-white mt-4 mb-2">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-base font-semibold text-slate-950 dark:text-white mt-3.5 mb-1.5">
              {children}
            </h3>
          ),
          p: ({ children }) => <p className="leading-[1.7]">{children}</p>,
          ul: ({ children }) => (
            <ul className="list-disc pl-5 space-y-1.5 my-2.5">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 space-y-1.5 my-2.5">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-[1.65]">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="rounded-xl border border-sky-500/20 dark:border-sky-400/20 bg-sky-500/[0.05] dark:bg-sky-400/[0.06] px-4 py-2.5 text-slate-700 dark:text-slate-300 my-2.5">
              {children}
            </blockquote>
          ),
          a: ({ href, children }) =>
            isSafeHttpUrl(href) ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-600 dark:text-sky-400 underline underline-offset-2 hover:opacity-80 font-medium"
              >
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
          code: ({ className, children, ...props }) => {
            const match = /language-(\w+)/.exec(className || '');
            const rawText = String(children).replace(/\n$/, '');
            const isBlock = Boolean(match) || rawText.includes('\n');
            if (isBlock) {
              return <CodeBlock language={match?.[1]} codeText={rawText} />;
            }
            return (
              <code
                className="rounded-md bg-slate-200/80 dark:bg-white/10 px-1.5 py-0.5 text-[13.5px] font-mono text-sky-800 dark:text-sky-300"
                {...props}
              >
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};

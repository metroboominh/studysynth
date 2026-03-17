"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export default function MarkdownContent({ content }: { content: string }) {
  return (
    <div className="prose prose-sm prose-invert max-w-none
      prose-headings:font-semibold prose-headings:text-white
      prose-p:text-zinc-300 prose-p:leading-relaxed
      prose-li:text-zinc-300
      prose-strong:text-white
      prose-code:text-violet-300 prose-code:bg-zinc-800 prose-code:px-1 prose-code:rounded
      prose-pre:bg-zinc-800 prose-pre:rounded-lg
      prose-blockquote:border-violet-500 prose-blockquote:text-zinc-400
      prose-hr:border-zinc-700">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
    </div>
  );
}

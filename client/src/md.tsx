import { marked } from 'marked';

marked.setOptions({ gfm: true, breaks: false });

// Content is authored locally and trusted; no sanitizer needed for a personal app.
export function Markdown({ source, className }: { source: string; className?: string }) {
  return (
    <div
      className={`md ${className ?? ''}`}
      dangerouslySetInnerHTML={{ __html: marked.parse(source) as string }}
    />
  );
}

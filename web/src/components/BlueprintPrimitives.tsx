import React from 'react';

interface DimensionHeadingProps {
  sheetNo: string;
  title: string;
  measurement: string;
  as?: 'h1' | 'h2';
}

/**
 * Uppercase Saira headline underscored with a blueprint dimension line:
 * left/right arrowheads, crisp hairline rule, and centered mono measurement label.
 */
export const DimensionHeading: React.FC<DimensionHeadingProps> = ({
  sheetNo,
  title,
  measurement,
  as = 'h2',
}) => {
  const Tag = as;
  return (
    <div className="mb-5">
      <div className="flex flex-wrap items-center gap-3 mb-1.5">
        <span className="bp-circle-num bp-circle-num-active">{sheetNo}</span>
        <Tag
          className={
            as === 'h1'
              ? 'font-display font-bold uppercase tracking-[0.12em] text-[#EAF3FF] text-2xl sm:text-3xl md:text-4xl leading-none'
              : 'font-display font-bold uppercase tracking-[0.12em] text-[#EAF3FF] text-lg sm:text-xl md:text-2xl leading-none'
          }
        >
          {title}
        </Tag>
      </div>
      {/* Blueprint dimension-line underline */}
      <div className="relative flex items-center gap-2 mt-2" aria-hidden="true">
        <span className="block w-[1px] h-2.5 bg-[#9FC6FF] shrink-0" />
        <div className="relative flex-1 flex items-center">
          <svg className="w-2.5 h-2.5 shrink-0 text-[#9FC6FF]" viewBox="0 0 10 10" fill="none">
            <path d="M9 1.5L1.5 5L9 8.5" stroke="currentColor" strokeWidth="1.2" />
          </svg>
          <span className="h-[1px] flex-1 bg-[#9FC6FF]" />
          <span className="px-2.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#9FC6FF] whitespace-nowrap">
            {measurement}
          </span>
          <span className="h-[1px] flex-1 bg-[#9FC6FF]" />
          <svg className="w-2.5 h-2.5 shrink-0 text-[#9FC6FF]" viewBox="0 0 10 10" fill="none">
            <path d="M1 1.5L8.5 5L1 8.5" stroke="currentColor" strokeWidth="1.2" />
          </svg>
        </div>
        <span className="block w-[1px] h-2.5 bg-[#9FC6FF] shrink-0" />
      </div>
    </div>
  );
};

/**
 * Tiny '+' registration marks pinned to the four corners of the viewport.
 */
export const RegistrationMarks: React.FC = () => {
  const Mark = () => (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="text-[#9FC6FF] opacity-85">
      <line x1="8" y1="0" x2="8" y2="16" stroke="currentColor" strokeWidth="1" />
      <line x1="0" y1="8" x2="16" y2="8" stroke="currentColor" strokeWidth="1" />
      <circle cx="8" cy="8" r="2.5" stroke="currentColor" strokeWidth="0.8" />
    </svg>
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-40" aria-hidden="true">
      <div className="absolute top-2.5 left-2.5">
        <Mark />
      </div>
      <div className="absolute top-2.5 right-2.5">
        <Mark />
      </div>
      <div className="absolute bottom-2.5 left-2.5">
        <Mark />
      </div>
      <div className="absolute bottom-2.5 right-2.5 hidden lg:block">
        <Mark />
      </div>
    </div>
  );
};

interface TitleBlockProps {
  activeSheet: string;
}

/**
 * Ruled bottom-right engineering title block:
 * PROJECT: MESHWEAVER | SHEET: 01/04 | PROTOCOL: KADEMLIA-160 | REV: 2.0
 * Fixed bottom-right on desktop; cleanly stacked inline on mobile so it never obscures controls.
 */
export const TitleBlock: React.FC<TitleBlockProps> = ({ activeSheet }) => {
  const blockContent = (
    <table className="w-full border-collapse font-mono text-[10px] uppercase tracking-[0.1em] text-[#EAF3FF]">
      <tbody>
        <tr>
          <td className="border border-[#9FC6FF] px-2.5 py-1 text-[#9FC6FF]">PROJECT</td>
          <td className="border border-[#9FC6FF] px-2.5 py-1 font-semibold">MESHWEAVER</td>
          <td className="border border-[#9FC6FF] px-2.5 py-1 text-[#9FC6FF]">SHEET</td>
          <td className="border border-[#9FC6FF] px-2.5 py-1 font-semibold">{activeSheet}/04</td>
        </tr>
        <tr>
          <td className="border border-[#9FC6FF] px-2.5 py-1 text-[#9FC6FF]">PROTOCOL</td>
          <td className="border border-[#9FC6FF] px-2.5 py-1 font-semibold">KADEMLIA-160</td>
          <td className="border border-[#9FC6FF] px-2.5 py-1 text-[#9FC6FF]">REV</td>
          <td className="border border-[#9FC6FF] px-2.5 py-1 font-semibold">2.0</td>
        </tr>
      </tbody>
    </table>
  );

  return (
    <>
      {/* Desktop pinned bottom-right fixture */}
      <aside
        className="hidden lg:block fixed bottom-5 right-7 z-30 bg-[#173A66]"
        aria-label="Engineering Title Block"
      >
        {blockContent}
      </aside>
      {/* Mobile / tablet inline bottom fixture */}
      <aside className="lg:hidden mt-8 mb-6 px-4" aria-label="Engineering Title Block">
        <div className="max-w-sm ml-auto bg-[#173A66]">{blockContent}</div>
      </aside>
    </>
  );
};

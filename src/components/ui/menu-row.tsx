import React from "react";
import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";

interface MenuRowProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  tone?: "default" | "danger";
  /** Diawali "/" memakai navigasi Next; selain itu menjadi tautan biasa (wa.me, tel:, mailto:). */
  href?: string;
  onClick?: () => void;
}

/** Tanpa `href` dan `onClick`, baris hanya menampilkan informasi. */
export function MenuRow({
  icon: Icon,
  title,
  description,
  tone = "default",
  href,
  onClick,
}: MenuRowProps) {
  const isDanger = tone === "danger";
  const isInteractive = Boolean(href || onClick);
  const className = `w-full min-h-[64px] flex items-center gap-4 px-4 py-3 text-left transition-colors duration-150 ${
    isInteractive
      ? "hover:bg-slate-50 dark:hover:bg-slate-800/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400"
      : ""
  }`;
  const content = (
    <>
      <span
        className={`w-10 h-10 shrink-0 inline-flex items-center justify-center rounded-full border ${
          isDanger
            ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-400"
            : "border-campus-navyLine bg-campus-navySoft text-campus-navy dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-400"
        }`}
      >
        <Icon className="w-5 h-5" aria-hidden="true" />
      </span>
      <span className="flex-1 min-w-0">
        <span
          className={`block text-sm font-bold ${
            isDanger
              ? "text-red-700 dark:text-red-400"
              : "text-slate-900 dark:text-slate-100"
          }`}
        >
          {title}
        </span>
        {description ? (
          <span className="block mt-0.5 text-xs text-slate-600 dark:text-slate-400 break-words">
            {description}
          </span>
        ) : null}
      </span>
      {isInteractive ? (
        <ChevronRight
          className="w-4 h-4 shrink-0 text-slate-500 dark:text-slate-400"
          aria-hidden="true"
        />
      ) : null}
    </>
  );

  if (href?.startsWith("/")) {
    return (
      <Link href={href} className={className}>
        {content}
      </Link>
    );
  }
  if (href) {
    const opensTab = href.startsWith("https://");
    return (
      <a
        href={href}
        className={className}
        target={opensTab ? "_blank" : undefined}
        rel={opensTab ? "noopener noreferrer" : undefined}
      >
        {content}
      </a>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={className}>
        {content}
      </button>
    );
  }
  return <div className={className}>{content}</div>;
}

export function MenuList({
  children,
  label,
}: {
  children: React.ReactNode;
  label: string;
}) {
  return (
    <ul
      role="list"
      aria-label={label}
      className="rounded-xl border border-slate-200 bg-white overflow-hidden divide-y divide-slate-200 dark:border-slate-800 dark:bg-slate-900 dark:divide-slate-800"
    >
      {React.Children.map(children, (child) =>
        child ? <li>{child}</li> : null
      )}
    </ul>
  );
}

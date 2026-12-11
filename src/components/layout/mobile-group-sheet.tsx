"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { ChevronDown, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  isNavLinkActive,
  isNavParent,
  type NavGroup,
  type NavLinkItem,
  type NavParentItem,
} from "@/lib/navigation/nav-config";

interface MobileGroupSheetProps {
  group: NavGroup;
  pathname: string;
  onClose: () => void;
}

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-campus-navy dark:focus-visible:ring-sky-400";
const ROW_CLASS = `w-full min-h-[52px] flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-left transition-colors duration-150 ${FOCUS_RING}`;
const ROW_ACTIVE =
  "bg-campus-navySoft text-campus-navy font-bold dark:bg-sky-950/50 dark:text-sky-300";
const ROW_IDLE =
  "text-slate-800 font-medium hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800";

function RowContent({ item }: { item: NavLinkItem | NavParentItem }) {
  const Icon = item.icon;
  return (
    <>
      <span className="w-9 h-9 shrink-0 inline-flex items-center justify-center rounded-full border border-campus-navyLine bg-campus-navySoft text-campus-navy dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-400">
        <Icon className="w-4 h-4" aria-hidden="true" />
      </span>
      <span className="flex-1 min-w-0">{item.label}</span>
      {item.badgeCount ? (
        <Badge tone={item.badgeTone} className="font-mono">
          {item.badgeCount}
        </Badge>
      ) : null}
    </>
  );
}

export function MobileGroupSheet({
  group,
  pathname,
  onClose,
}: MobileGroupSheetProps) {
  const titleId = useId();
  const subMenuId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [expandedKey, setExpandedKey] = useState<string | null>(() => {
    const active = group.entries.find(
      (entry) => isNavParent(entry) && pathname.startsWith(entry.activePrefix)
    );
    return active && isNavParent(active) ? active.key : null;
  });

  useEffect(() => {
    closeButtonRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      const dialogs = document.querySelectorAll('[role="dialog"]');
      if (dialogs[dialogs.length - 1] !== dialogRef.current) return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const renderLink = (item: NavLinkItem) => {
    const isActive = isNavLinkActive(item, pathname);
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          onClick={onClose}
          aria-current={isActive ? "page" : undefined}
          className={`${ROW_CLASS} ${isActive ? ROW_ACTIVE : ROW_IDLE}`}
        >
          <RowContent item={item} />
        </Link>
      </li>
    );
  };

  const renderParent = (parent: NavParentItem) => {
    const isOpen = parent.key === expandedKey;
    const listId = `${subMenuId}-${parent.key}`;
    return (
      <li key={parent.key}>
        <button
          type="button"
          onClick={() => setExpandedKey(isOpen ? null : parent.key)}
          aria-expanded={isOpen}
          aria-controls={isOpen ? listId : undefined}
          className={`${ROW_CLASS} ${ROW_IDLE}`}
        >
          <RowContent item={parent} />
          <ChevronDown
            className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
              isOpen ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
        </button>
        {isOpen ? (
          <ul
            id={listId}
            role="list"
            className="mt-1 ml-7 pl-2 space-y-1 border-l border-slate-200 dark:border-slate-700"
          >
            {parent.children.map(renderLink)}
          </ul>
        ) : null}
      </li>
    );
  };

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex flex-col justify-end lg:hidden"
    >
      <div
        className="absolute inset-0 bg-slate-950/75"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative flex flex-col max-h-[80dvh] rounded-t-xl border-t border-slate-300 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3 pl-5 pr-2 py-2 border-b border-slate-200 dark:border-slate-800">
          <h2
            id={titleId}
            className="text-base font-bold text-slate-900 dark:text-slate-100"
          >
            {group.label}
          </h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label={`Tutup menu ${group.label}`}
            className={`min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white ${FOCUS_RING}`}
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        <ul
          role="list"
          className="p-3 pb-6 space-y-1 overflow-y-auto overscroll-contain"
        >
          {group.entries.map((entry) =>
            isNavParent(entry) ? renderParent(entry) : renderLink(entry)
          )}
        </ul>
      </div>
    </div>,
    document.body
  );
}

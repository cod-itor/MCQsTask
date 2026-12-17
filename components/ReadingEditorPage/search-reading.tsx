"use client";

import type React from "react";
import { useState, useEffect, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Check, X, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ReadingPassage } from "@/lib/types";
import { useT } from "@/lib/i18n/client";

interface SearchReadingProps {
  passages: ReadingPassage[];
  onFilterChange: (filtered: ReadingPassage[]) => void;
  darkMode: boolean;
}

const filterPassages = (passages: ReadingPassage[], query: string, content: boolean, questions: boolean) => {
  const lowerQuery = query.toLowerCase();
  return passages.filter((passage) => {
    const matchesContent =
      content && (passage.header.toLowerCase().includes(lowerQuery) || passage.content.toLowerCase().includes(lowerQuery));
    const matchesQuestions =
      questions &&
      passage.questions.some((q) => q.text.toLowerCase().includes(lowerQuery) || (q.options ?? []).some((opt) => opt.toLowerCase().includes(lowerQuery)));
    return matchesContent || matchesQuestions;
  });
};

/** A pill that switches one search field on or off. State is shown by a check, not only by colour. */
function SearchToggle({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "inline-flex h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 md:h-8 md:px-3",
        pressed
          ? "border-emerald-600/30 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/30 dark:text-emerald-300"
          : "bg-background text-muted-foreground hover:bg-accent hover:text-accent-foreground"
      )}
    >
      {pressed && <Check className="size-3.5" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function SearchReading({
  passages,
  onFilterChange,
}: SearchReadingProps) {
  const t = useT();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchInContent, setSearchInContent] = useState(true);
  const [searchInQuestions, setSearchInQuestions] = useState(true);

  useEffect(() => {
    if (!searchQuery.trim()) {
      onFilterChange(passages);
      return;
    }
    onFilterChange(filterPassages(passages, searchQuery, searchInContent, searchInQuestions));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passages]);

  const handleSearch = (query: string, content: boolean, questions: boolean) => {
    setSearchQuery(query);

    if (!query.trim()) {
      onFilterChange(passages);
      return;
    }

    onFilterChange(filterPassages(passages, query, content, questions));
  };

  const handleClear = () => {
    setSearchQuery("");
    onFilterChange(passages);
  };

  const shownCount = useMemo(
    () =>
      searchQuery.trim()
        ? filterPassages(passages, searchQuery, searchInContent, searchInQuestions).length
        : passages.length,
    [passages, searchQuery, searchInContent, searchInQuestions]
  );

  return (
    <div role="search" className="rounded-xl border bg-card p-3 shadow-xs sm:p-4">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          aria-label={t("readingEditor.searchLabel")}
          placeholder={t("readingEditor.searchPlaceholder")}
          value={searchQuery}
          onChange={(e) => handleSearch(e.target.value, searchInContent, searchInQuestions)}
          className="h-11 pr-11 pl-10 text-base md:h-9 md:text-sm"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={handleClear}
            aria-label={t("readingEditor.clearSearch")}
            className="absolute top-1/2 right-0 flex size-11 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 md:size-9"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground" id="reading-search-in">
          {t("readingEditor.searchIn")}
        </span>
        <div role="group" aria-labelledby="reading-search-in" className="flex flex-wrap gap-2">
          <SearchToggle
            pressed={searchInContent}
            onClick={() => {
              const next = !searchInContent;
              setSearchInContent(next);
              handleSearch(searchQuery, next, searchInQuestions);
            }}
          >
            {t("readingEditor.searchInPassages")}
          </SearchToggle>
          <SearchToggle
            pressed={searchInQuestions}
            onClick={() => {
              const next = !searchInQuestions;
              setSearchInQuestions(next);
              handleSearch(searchQuery, searchInContent, next);
            }}
          >
            {t("readingEditor.searchInQuestions")}
          </SearchToggle>
        </div>
        <p aria-live="polite" className="ml-auto text-xs text-muted-foreground">
          {searchQuery.trim()
            ? shownCount > 0
              ? t("readingEditor.searchShown", { shown: shownCount, total: passages.length })
              : t("readingEditor.searchNoMatches")
            : ""}
        </p>
      </div>
    </div>
  );
}

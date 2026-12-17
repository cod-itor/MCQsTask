"use client";

import { useState, useEffect, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Check, X, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import type { MCQ } from "@/lib/types";

interface SearchMcqsProps {
  mcqs: MCQ[];
  onFilterChange: (filtered: MCQ[]) => void;
  darkMode: boolean;
}

const filterMcqs = (mcqs: MCQ[], query: string, inQuestion: boolean, inAnswers: boolean) => {
  const lowerQuery = query.toLowerCase();
  return mcqs.filter((mcq) => {
    const matchesQuestion = inQuestion && mcq.q.toLowerCase().includes(lowerQuery);
    const matchesAnswers =
      inAnswers && mcq.opts.some((opt) => opt.toLowerCase().includes(lowerQuery));
    return matchesQuestion || matchesAnswers;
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
          ? "border-blue-600/30 bg-blue-500/10 text-blue-700 dark:border-blue-400/30 dark:text-blue-300"
          : "bg-background text-muted-foreground hover:bg-accent hover:text-accent-foreground"
      )}
    >
      {pressed && <Check className="size-3.5" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function SearchMcqs({
  mcqs,
  onFilterChange,
}: SearchMcqsProps) {
  const t = useT();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchInQuestion, setSearchInQuestion] = useState(true);
  const [searchInAnswers, setSearchInAnswers] = useState(true);

  useEffect(() => {
    if (!searchQuery.trim()) {
      onFilterChange(mcqs);
      return;
    }
    onFilterChange(filterMcqs(mcqs, searchQuery, searchInQuestion, searchInAnswers));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mcqs]);

  // Takes the toggle values explicitly, so a toggle click filters with its new value.
  const handleSearch = (query: string, inQuestion: boolean, inAnswers: boolean) => {
    setSearchQuery(query);

    if (!query.trim()) {
      onFilterChange(mcqs);
      return;
    }

    onFilterChange(filterMcqs(mcqs, query, inQuestion, inAnswers));
  };

  const handleClear = () => {
    setSearchQuery("");
    onFilterChange(mcqs);
  };

  const shownCount = useMemo(
    () =>
      searchQuery.trim()
        ? filterMcqs(mcqs, searchQuery, searchInQuestion, searchInAnswers).length
        : mcqs.length,
    [mcqs, searchQuery, searchInQuestion, searchInAnswers]
  );

  return (
    <div role="search" className="rounded-xl border bg-card p-3 shadow-xs sm:p-4">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          aria-label={t("mcqEditor.searchLabel")}
          placeholder={t("mcqEditor.searchPlaceholder")}
          value={searchQuery}
          onChange={(e) => handleSearch(e.target.value, searchInQuestion, searchInAnswers)}
          className="h-11 pr-11 pl-10 text-base md:h-9 md:text-sm"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={handleClear}
            aria-label={t("mcqEditor.clearSearch")}
            className="absolute top-1/2 right-0 flex size-11 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 md:size-9"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground" id="mcq-search-in">
          {t("mcqEditor.searchIn")}
        </span>
        <div role="group" aria-labelledby="mcq-search-in" className="flex flex-wrap gap-2">
          <SearchToggle
            pressed={searchInQuestion}
            onClick={() => {
              const next = !searchInQuestion;
              setSearchInQuestion(next);
              handleSearch(searchQuery, next, searchInAnswers);
            }}
          >
            {t("mcqEditor.searchQuestions")}
          </SearchToggle>
          <SearchToggle
            pressed={searchInAnswers}
            onClick={() => {
              const next = !searchInAnswers;
              setSearchInAnswers(next);
              handleSearch(searchQuery, searchInQuestion, next);
            }}
          >
            {t("mcqEditor.searchAnswers")}
          </SearchToggle>
        </div>
        <p aria-live="polite" className="ml-auto text-xs text-muted-foreground">
          {searchQuery.trim()
            ? shownCount > 0
              ? t("mcqEditor.shownOf", { shown: shownCount, total: mcqs.length })
              : t("mcqEditor.noMatches")
            : ""}
        </p>
      </div>
    </div>
  );
}

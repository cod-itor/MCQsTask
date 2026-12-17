"use client";

import type React from "react";
import { useState, useEffect, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Check, X, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ListeningQuestion } from "@/lib/types";
import { useT } from "@/lib/i18n/client";

interface SearchListeningProps {
  questions: ListeningQuestion[];
  onFilterChange: (filtered: ListeningQuestion[]) => void;
  darkMode: boolean;
}

const filterWords = (questions: ListeningQuestion[], query: string, word: boolean, answer: boolean) => {
  const lowerQuery = query.toLowerCase();
  return questions.filter((q) => {
    const matchesWord = word && q.q.toLowerCase().includes(lowerQuery);
    const matchesAnswer = answer && q.a?.toLowerCase().includes(lowerQuery);
    return matchesWord || matchesAnswer;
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
          ? "border-violet-600/30 bg-violet-500/10 text-violet-700 dark:border-violet-400/30 dark:text-violet-300"
          : "bg-background text-muted-foreground hover:bg-accent hover:text-accent-foreground"
      )}
    >
      {pressed && <Check className="size-3.5" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function SearchListening({
  questions,
  onFilterChange,
}: SearchListeningProps) {
  const t = useT();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchInWord, setSearchInWord] = useState(true);
  const [searchInAnswer, setSearchInAnswer] = useState(true);

  useEffect(() => {
    if (!searchQuery.trim()) {
      onFilterChange(questions);
      return;
    }
    onFilterChange(filterWords(questions, searchQuery, searchInWord, searchInAnswer));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questions]);

  const handleSearch = (query: string, word: boolean, answer: boolean) => {
    setSearchQuery(query);

    if (!query.trim()) {
      onFilterChange(questions);
      return;
    }

    onFilterChange(filterWords(questions, query, word, answer));
  };

  const handleClear = () => {
    setSearchQuery("");
    onFilterChange(questions);
  };

  const shownCount = useMemo(
    () =>
      searchQuery.trim()
        ? filterWords(questions, searchQuery, searchInWord, searchInAnswer).length
        : questions.length,
    [questions, searchQuery, searchInWord, searchInAnswer]
  );

  return (
    <div role="search" className="rounded-xl border bg-card p-3 shadow-xs sm:p-4">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          aria-label={t("listeningEditor.searchLabel")}
          placeholder={t("listeningEditor.searchPlaceholder")}
          value={searchQuery}
          onChange={(e) => handleSearch(e.target.value, searchInWord, searchInAnswer)}
          className="h-11 pr-11 pl-10 text-base md:h-9 md:text-sm"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={handleClear}
            aria-label={t("listeningEditor.clearSearch")}
            className="absolute top-1/2 right-0 flex size-11 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 md:size-9"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground" id="listening-search-in">
          {t("listeningEditor.searchIn")}
        </span>
        <div role="group" aria-labelledby="listening-search-in" className="flex flex-wrap gap-2">
          <SearchToggle
            pressed={searchInWord}
            onClick={() => {
              const next = !searchInWord;
              setSearchInWord(next);
              handleSearch(searchQuery, next, searchInAnswer);
            }}
          >
            {t("listeningEditor.searchInWords")}
          </SearchToggle>
          <SearchToggle
            pressed={searchInAnswer}
            onClick={() => {
              const next = !searchInAnswer;
              setSearchInAnswer(next);
              handleSearch(searchQuery, searchInWord, next);
            }}
          >
            {t("listeningEditor.searchInTranslations")}
          </SearchToggle>
        </div>
        <p aria-live="polite" className="ml-auto text-xs text-muted-foreground">
          {searchQuery.trim()
            ? shownCount > 0
              ? t("listeningEditor.searchShown", { shown: shownCount, total: questions.length })
              : t("listeningEditor.searchNoMatches")
            : ""}
        </p>
      </div>
    </div>
  );
}

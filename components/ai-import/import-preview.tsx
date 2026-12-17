"use client";

import { memo, useState } from "react";
import { AlertTriangle, Check, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/client";
import type { MessageKey, TFunction } from "@/lib/i18n/translate";
import { isReady, type ImportKind, type ListeningDraft, type McqDraft, type Problem, type ReadingDraft } from "@/lib/import";
import { indexLetter } from "@/lib/import/text-utils";
import type { DraftEntry } from "./use-import-drafts";

const PAGE = 30;

export interface PreviewActions {
  remove: (id: string) => void;
  setMcqAnswer: (id: string, answer: number) => void;
  setReadingAnswer: (id: string, question: number, answer: string) => void;
  removeReadingQuestion: (id: string, question: number) => void;
}

/** Strips tags for the preview: content is shown as plain text here (it's rendered safely in practice). */
const plain = (s: string | undefined) => (s ?? "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "");

function problemText(t: TFunction, p: Problem, hasChoices = true): string {
  const message =
    p.code === "answerUnmatched"
      ? t("aiImport.problem.answerUnmatched", { answer: p.answer ?? "" })
      : p.code === "noAnswer" && !hasChoices
        ? t("aiImport.problem.noAnswerText")
        : t(`aiImport.problem.${p.code}` as MessageKey);
  return p.question !== undefined ? t("aiImport.questionPrefix", { n: p.question + 1, message }) : message;
}

function ProblemLine({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-1.5 text-sm font-medium text-amber-700 dark:text-amber-400">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

function DeleteButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="size-10 shrink-0 text-muted-foreground hover:text-destructive md:size-8"
    >
      <Trash2 aria-hidden="true" />
    </Button>
  );
}

/** Options as tappable rows; the correct one is highlighted. */
function OptionList({
  options,
  correct,
  onPick,
  t,
}: {
  options: string[];
  correct: number | null;
  onPick?: (index: number) => void;
  t: TFunction;
}) {
  return (
    <ul className="grid gap-1">
      {options.map((opt, i) => {
        const isCorrect = i === correct;
        const letter = indexLetter(i);
        return (
          <li key={i}>
            <button
              type="button"
              disabled={!onPick}
              onClick={() => onPick?.(i)}
              aria-pressed={isCorrect}
              aria-label={`${t("aiImport.setCorrect", { letter })}: ${plain(opt)}`}
              className={cn(
                "flex min-h-10 w-full items-start gap-2 rounded-md border px-2.5 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 md:min-h-8 md:py-1.5",
                isCorrect
                  ? "border-emerald-500/60 bg-emerald-500/10 font-medium text-emerald-800 dark:text-emerald-300"
                  : "border-transparent bg-muted/50 hover:border-border hover:bg-muted",
                !onPick && "cursor-default"
              )}
            >
              <span className="w-4 shrink-0 font-semibold">{letter}</span>
              <span className="min-w-0 flex-1 break-words">{plain(opt)}</span>
              {isCorrect && (
                <Check className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-label={t("aiImport.correct")} />
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

const McqCard = memo(function McqCard({
  entry,
  actions,
}: {
  entry: DraftEntry<"mcq">;
  actions: PreviewActions;
}) {
  const t = useT();
  const d: McqDraft = entry.draft;
  const label = d.number ?? entry.position;
  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 min-w-7 shrink-0 rounded bg-muted px-1.5 py-0.5 text-center text-xs font-semibold tabular-nums text-muted-foreground">
          {label}
        </span>
        <p className="min-w-0 flex-1 text-sm font-medium break-words">{plain(d.q) || "…"}</p>
        <DeleteButton label={t("aiImport.deleteItem", { n: label })} onClick={() => actions.remove(entry.id)} />
      </div>
      {d.opts.length > 0 && (
        <OptionList options={d.opts} correct={d.answer} onPick={(i) => actions.setMcqAnswer(entry.id, i)} t={t} />
      )}
      {d.explanation && <p className="line-clamp-2 text-xs text-muted-foreground">{plain(d.explanation)}</p>}
      {d.problems.map((p, i) => (
        <ProblemLine key={i}>{problemText(t, p)}</ProblemLine>
      ))}
    </div>
  );
});

const ReadingCard = memo(function ReadingCard({
  entry,
  actions,
}: {
  entry: DraftEntry<"reading">;
  actions: PreviewActions;
}) {
  const t = useT();
  const d: ReadingDraft = entry.draft;
  const passageProblems = d.problems.filter((p) => p.question === undefined);
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 min-w-7 shrink-0 rounded bg-muted px-1.5 py-0.5 text-center text-xs font-semibold tabular-nums text-muted-foreground">
          {entry.position}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold break-words">{plain(d.title)}</p>
          <p className="mt-1 line-clamp-3 text-sm whitespace-pre-line text-muted-foreground">{plain(d.content)}</p>
        </div>
        <DeleteButton label={t("aiImport.deleteItem", { n: entry.position })} onClick={() => actions.remove(entry.id)} />
      </div>
      {passageProblems.map((p, i) => (
        <ProblemLine key={i}>{problemText(t, p)}</ProblemLine>
      ))}
      {d.wordBank && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">{t("aiImport.wordBank")}:</span>
          {d.wordBank.map((w, i) => (
            <span key={i} className="rounded-full border px-2 py-0.5 text-xs">
              {plain(w)}
            </span>
          ))}
        </div>
      )}
      {d.questions.length > 0 && (
        <ol className="space-y-3 border-l-2 pl-3">
          {d.questions.map((q, qi) => {
            const problems = d.problems.filter((p) => p.question === qi);
            const choices = q.options ?? (q.answer === null ? d.wordBank : undefined);
            const correct = choices && q.answer !== null ? choices.indexOf(q.answer) : null;
            return (
              <li key={qi} className="space-y-1.5">
                <div className="flex items-start gap-2">
                  <p className="min-w-0 flex-1 text-sm break-words">
                    <span className="font-semibold tabular-nums">{qi + 1}.</span> {plain(q.text) || "…"}
                  </p>
                  <DeleteButton
                    label={t("aiImport.deleteQuestion", { n: qi + 1 })}
                    onClick={() => actions.removeReadingQuestion(entry.id, qi)}
                  />
                </div>
                {choices ? (
                  <OptionList
                    options={choices}
                    correct={correct !== null && correct >= 0 ? correct : null}
                    onPick={(i) => actions.setReadingAnswer(entry.id, qi, choices[i])}
                    t={t}
                  />
                ) : (
                  q.answer !== null && (
                    <p className="text-sm">
                      <span className="text-muted-foreground">{t("aiImport.answer")}: </span>
                      <span className="font-medium text-emerald-700 dark:text-emerald-400">{plain(q.answer)}</span>
                    </p>
                  )
                )}
                {problems.map((p, i) => (
                  <ProblemLine key={i}>{problemText(t, p, Boolean(choices))}</ProblemLine>
                ))}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
});

const ListeningRow = memo(function ListeningRow({
  entry,
  actions,
}: {
  entry: DraftEntry<"listening">;
  actions: PreviewActions;
}) {
  const t = useT();
  const d: ListeningDraft = entry.draft;
  const label = d.number ?? entry.position;
  return (
    <div className="space-y-1">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 min-w-7 shrink-0 rounded bg-muted px-1.5 py-0.5 text-center text-xs font-semibold tabular-nums text-muted-foreground">
          {label}
        </span>
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-semibold break-words">{plain(d.q) || "…"}</p>
          <p className={cn("break-words", d.a ? "" : "italic text-muted-foreground")}>
            {d.a ? plain(d.a) : t("aiImport.noMeaning")}
          </p>
          {d.easy && <p className="line-clamp-1 text-xs text-muted-foreground">{plain(d.easy)}</p>}
        </div>
        <DeleteButton label={t("aiImport.deleteItem", { n: label })} onClick={() => actions.remove(entry.id)} />
      </div>
      {d.problems.map((p, i) => (
        <ProblemLine key={i}>{problemText(t, p)}</ProblemLine>
      ))}
    </div>
  );
});

/**
 * The detected items as a compact list. Renders 30 at a time ("Show more"), so
 * 300–1,000 items stay fast.
 */
export function ImportPreview<K extends ImportKind>({
  kind,
  entries,
  actions,
  problemsOnly,
}: {
  kind: K;
  entries: DraftEntry<K>[];
  actions: PreviewActions;
  problemsOnly: boolean;
}) {
  const t = useT();
  const [limit, setLimit] = useState(PAGE);
  const shown = problemsOnly ? entries.filter((e) => !isReady(e.draft)) : entries;
  const visible = shown.slice(0, limit);
  const rest = shown.length - visible.length;

  if (problemsOnly && shown.length === 0) {
    return <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">{t("aiImport.noProblems")}</p>;
  }

  return (
    <div className="space-y-2">
      <ul className="space-y-2">
        {visible.map((entry) => (
          <li
            key={entry.id}
            className={cn(
              "rounded-xl border bg-card p-3",
              !isReady(entry.draft) && "border-amber-500/50 bg-amber-500/5"
            )}
          >
            {kind === "mcq" ? (
              <McqCard entry={entry as DraftEntry<"mcq">} actions={actions} />
            ) : kind === "reading" ? (
              <ReadingCard entry={entry as DraftEntry<"reading">} actions={actions} />
            ) : (
              <ListeningRow entry={entry as DraftEntry<"listening">} actions={actions} />
            )}
          </li>
        ))}
      </ul>
      {rest > 0 && (
        <Button type="button" variant="outline" className="h-11 w-full md:h-9" onClick={() => setLimit((l) => l + PAGE * 2)}>
          {t("aiImport.showMore", { count: Math.min(rest, PAGE * 2) })}
        </Button>
      )}
    </div>
  );
}

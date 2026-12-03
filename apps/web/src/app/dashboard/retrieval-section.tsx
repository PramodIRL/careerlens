"use client";

import { useEffect, useState } from "react";

import {
  ApiError,
  getRetrievalEvaluation,
  type RetrievalEvaluationResponse,
} from "@/lib/api-client";

/**
 * How the semantic evidence search works, and how it scored on the
 * benchmark.
 *
 * EVERY NUMBER COMES FROM THE API, which serves the checked-in
 * baseline.json. Nothing is typed in here, so this page cannot drift from
 * what `make evaluate-check` guards.
 */

const LABELS: Record<string, { name: string; meaning: string }> = {
  relevant_paraphrase: {
    name: "Relevant paraphrase",
    meaning: "Relevant, shares no key word with the job phrase",
  },
  relevant_lexical: {
    name: "Relevant lexical",
    meaning: "Relevant and shares words with it",
  },
  lexical_distractor: {
    name: "Lexical distractor",
    meaning: "Shares words but means something else",
  },
  unrelated: { name: "Unrelated", meaning: "Neither" },
};

const METRIC_ROWS: {
  key: "ndcg" | "recall" | "precision";
  name: string;
  meaning: string;
}[] = [
  {
    key: "ndcg",
    name: "NDCG",
    meaning: "Relevant lines are ranked near the top (1.0 = perfect order).",
  },
  {
    key: "recall",
    name: "Recall",
    meaning: "Share of all relevant lines that appear in the top K.",
  },
  {
    key: "precision",
    name: "Precision",
    meaning: "Share of the top K that is relevant.",
  },
];

/** Rounds half up before formatting: toFixed alone turns 0.6625 into
 * "0.662", because 0.6625 is stored as slightly less in binary. */
function fixed(value: number, digits = 3): string {
  const scale = 10 ** digits;
  return (Math.round(value * scale) / scale).toFixed(digits).replace("-", "−");
}

export default function RetrievalSection() {
  const [data, setData] = useState<RetrievalEvaluationResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getRetrievalEvaluation()
      .then((next) => {
        if (!cancelled) setData(next);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof ApiError ? err.message : "something went wrong",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <p role="alert" className="text-sm text-muted">
        Could not load the benchmark results: {error}
      </p>
    );
  }

  if (!data) {
    return (
      <p role="status" className="text-sm text-muted">
        Loading benchmark results…
      </p>
    );
  }

  const byK = Object.fromEntries(data.metrics.map((m) => [m.k, m]));
  const ks = data.metrics.map((m) => m.k);
  const top = data.top_k;

  return (
    <div className="flex flex-col gap-6">
      <section className="card p-5 sm:p-6">
        <h2 className="text-lg font-semibold tracking-tight">How it works</h2>
        <p className="mt-1 text-sm text-muted">
          Keyword matching misses evidence that says the same thing in other
          words. This layer finds it by meaning and shows it next to each job.
        </p>
        <ol className="mt-4 flex list-decimal flex-col gap-2 pl-5 text-sm">
          <li>
            Your evidence and each job description are turned into vectors by{" "}
            <code className="text-xs">{data.model_identifier}</code> and stored
            in PostgreSQL (pgvector).
          </li>
          <li>
            Your evidence is ranked by cosine similarity to the job, only ever
            within your own account.
          </li>
          <li>
            The top {top} lines with similarity of at least{" "}
            {data.similarity_floor.toFixed(2)} are shown under the job.
          </li>
        </ol>
        <p className="mt-4 rounded-lg bg-surface-2 px-3 py-2 text-sm">
          <span className="font-medium">
            Semantic results never decide a skill.
          </span>{" "}
          The match score and gaps come only from deterministic skill matching;
          this layer only points you to evidence worth reading.
        </p>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="text-lg font-semibold tracking-tight">
          Benchmark results
        </h2>
        <p className="mt-1 text-sm text-muted">
          {data.case_count} job phrases, {data.item_count} labelled evidence
          lines ({data.dataset_version}).
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="py-2 pr-4 font-medium">Metric</th>
                {ks.map((k) => (
                  <th key={k} className="py-2 pr-4 font-medium">
                    Top {k}
                  </th>
                ))}
                <th className="py-2 font-medium">What it means</th>
              </tr>
            </thead>
            <tbody>
              {METRIC_ROWS.map((row) => (
                <tr key={row.key} className="border-t border-border">
                  <td className="py-2 pr-4 font-medium">{row.name}</td>
                  {ks.map((k) => (
                    <td key={k} className="py-2 pr-4 tabular-nums">
                      {fixed(byK[k][row.key])}
                    </td>
                  ))}
                  <td className="py-2 text-muted">{row.meaning}</td>
                </tr>
              ))}
              <tr className="border-t border-border">
                <td className="py-2 pr-4 font-medium">
                  Best possible precision
                </td>
                {ks.map((k) => (
                  <td key={k} className="py-2 pr-4 tabular-nums">
                    {fixed(byK[k].precision_ceiling)}
                  </td>
                ))}
                <td className="py-2 text-muted">
                  Cases have only a few relevant lines, so the top K cannot all
                  be relevant.
                </td>
              </tr>
              <tr className="border-t border-border">
                <td className="py-2 pr-4 font-medium">Coverage</td>
                {ks.map((k) => (
                  <td key={k} className="py-2 pr-4 tabular-nums">
                    {Math.round(byK[k].coverage * data.case_count)}/
                    {data.case_count}
                  </td>
                ))}
                <td className="py-2 text-muted">
                  Cases where something clears the floor.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="text-lg font-semibold tracking-tight">
          Where the {data.similarity_floor.toFixed(2)} floor sits
        </h2>
        <p className="mt-1 text-sm text-muted">
          Similarity of each kind of evidence to its job phrase.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="py-2 pr-4 font-medium">Evidence</th>
                <th className="py-2 pr-4 font-medium">Lines</th>
                <th className="py-2 pr-4 font-medium">Lowest</th>
                <th className="py-2 pr-4 font-medium">Median</th>
                <th className="py-2 pr-4 font-medium">Highest</th>
                <th className="py-2 font-medium">
                  At or above {data.similarity_floor.toFixed(2)}
                </th>
              </tr>
            </thead>
            <tbody>
              {data.similarity_by_label.map((row) => (
                <tr key={row.label} className="border-t border-border">
                  <td className="py-2 pr-4">
                    <p className="font-medium">
                      {LABELS[row.label]?.name ?? row.label}
                    </p>
                    <p className="text-xs text-muted">
                      {LABELS[row.label]?.meaning}
                      {row.relevant ? " · counts as relevant" : ""}
                    </p>
                  </td>
                  <td className="py-2 pr-4 tabular-nums">{row.count}</td>
                  <td className="py-2 pr-4 tabular-nums">
                    {fixed(row.minimum)}
                  </td>
                  <td className="py-2 pr-4 tabular-nums">
                    {fixed(row.median)}
                  </td>
                  <td className="py-2 pr-4 tabular-nums">
                    {fixed(row.maximum)}
                  </td>
                  <td className="py-2 tabular-nums">
                    {row.admitted_at_floor} / {row.count}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-sm text-muted">
          The floor keeps relevant lines and drops unrelated ones. It cannot
          remove lexical distractors, which score in the same range as real
          paraphrases, so ranking has to push them down instead.{" "}
          {data.duplicate_slots_lost} top-{top} slots across all cases go to
          near-duplicate evidence.
        </p>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="text-lg font-semibold tracking-tight">
          NDCG@5 for each case
        </h2>
        <ul className="mt-4 flex flex-col gap-1.5 text-sm">
          {data.per_case_ndcg_at_5.map((row) => (
            <li key={row.query} className="flex items-center gap-3">
              <span className="w-12 shrink-0 tabular-nums">
                {fixed(row.ndcg_at_5, 2)}
              </span>
              <span
                aria-hidden="true"
                className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-surface-2"
              >
                <span
                  className="block h-full rounded-full bg-accent"
                  style={{ width: `${Math.max(0, row.ndcg_at_5) * 100}%` }}
                />
              </span>
              <span className="min-w-0 text-muted">{row.query}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="text-lg font-semibold tracking-tight">
          What these numbers are, and are not
        </h2>
        <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-sm text-muted">
          <li>
            The benchmark is small, synthetic and written by the developer, so
            the job phrases and the evidence were chosen together. It shows the
            layer behaves as intended; it is not proof of hiring accuracy.
          </li>
          <li>
            Any change that drops precision, recall or NDCG by more than{" "}
            {data.regression_tolerance} fails{" "}
            <code className="text-xs">make evaluate-check</code>.
          </li>
          <li>
            These are the checked-in results, not a live measurement of your own
            evidence.
          </li>
        </ul>
      </section>
    </div>
  );
}

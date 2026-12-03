import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getRetrievalEvaluationMock = vi.fn();

vi.mock("@/lib/api-client", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/api-client")>(
      "@/lib/api-client",
    );
  return {
    ...actual,
    getRetrievalEvaluation: (...args: unknown[]) =>
      getRetrievalEvaluationMock(...args),
  };
});

import { ApiError } from "@/lib/api-client";
import RetrievalSection from "./retrieval-section";

function evaluation() {
  return {
    model_identifier: "sentence-transformers/all-MiniLM-L6-v2",
    dataset_version: "retrieval-eval-v1",
    case_count: 12,
    item_count: 56,
    similarity_floor: 0.2,
    similarity_ceil: 0.6,
    top_k: 5,
    regression_tolerance: 0.02,
    metrics: [
      {
        k: 3,
        precision: 0.75,
        precision_ceiling: 0.8333,
        recall: 0.8958,
        ndcg: 0.9228,
        coverage: 1,
      },
      {
        k: 5,
        precision: 0.5167,
        precision_ceiling: 0.5167,
        recall: 1,
        ndcg: 0.9719,
        coverage: 1,
      },
    ],
    similarity_by_label: [
      {
        label: "relevant_paraphrase",
        relevant: true,
        count: 19,
        minimum: 0.2316,
        median: 0.3583,
        maximum: 0.6133,
        admitted_at_floor: 19,
      },
      {
        label: "relevant_lexical",
        relevant: true,
        count: 12,
        minimum: 0.3814,
        median: 0.6625,
        maximum: 0.8247,
        admitted_at_floor: 12,
      },
      {
        label: "unrelated",
        relevant: false,
        count: 14,
        minimum: -0.0541,
        median: 0.0329,
        maximum: 0.1861,
        admitted_at_floor: 0,
      },
    ],
    duplicate_slots_lost: 3,
    per_case_ndcg_at_5: [
      { query: "Experience with container orchestration", ndcg_at_5: 0.906 },
      { query: "Experience building REST APIs", ndcg_at_5: 1 },
    ],
  };
}

beforeEach(() => {
  getRetrievalEvaluationMock.mockReset();
});

describe("RetrievalSection", () => {
  it("shows the benchmark numbers it was given", async () => {
    getRetrievalEvaluationMock.mockResolvedValue(evaluation());

    render(<RetrievalSection />);

    const ndcgRow = (await screen.findByText("NDCG")).closest("tr")!;
    expect(within(ndcgRow).getByText("0.923")).toBeInTheDocument();
    expect(within(ndcgRow).getByText("0.972")).toBeInTheDocument();

    const recallRow = screen.getByText("Recall").closest("tr")!;
    expect(within(recallRow).getByText("1.000")).toBeInTheDocument();

    const coverageRow = screen.getByText("Coverage").closest("tr")!;
    expect(within(coverageRow).getAllByText("12/12")).toHaveLength(2);
  });

  it("explains the floor with each label's similarity range", async () => {
    getRetrievalEvaluationMock.mockResolvedValue(evaluation());

    render(<RetrievalSection />);

    const paraphrase = (await screen.findByText("Relevant paraphrase")).closest(
      "tr",
    )!;
    expect(within(paraphrase).getByText("0.232")).toBeInTheDocument();
    expect(within(paraphrase).getByText("19 / 19")).toBeInTheDocument();

    // 0.6625 is stored as slightly less in binary; it must still read 0.663.
    const lexical = screen.getByText("Relevant lexical").closest("tr")!;
    expect(within(lexical).getByText("0.663")).toBeInTheDocument();

    const unrelated = screen.getByText("Unrelated").closest("tr")!;
    expect(within(unrelated).getByText("−0.054")).toBeInTheDocument();
    expect(within(unrelated).getByText("0 / 14")).toBeInTheDocument();
  });

  it("never claims a semantic hit decides a skill, and says what the benchmark is not", async () => {
    getRetrievalEvaluationMock.mockResolvedValue(evaluation());

    render(<RetrievalSection />);

    expect(
      await screen.findByText("Semantic results never decide a skill."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/not proof of hiring accuracy/),
    ).toBeInTheDocument();
  });

  it("lists every case's NDCG@5", async () => {
    getRetrievalEvaluationMock.mockResolvedValue(evaluation());

    render(<RetrievalSection />);

    expect(
      await screen.findByText("Experience with container orchestration"),
    ).toBeInTheDocument();
    expect(screen.getByText("0.91")).toBeInTheDocument();
  });

  it("says so when the results cannot be loaded", async () => {
    getRetrievalEvaluationMock.mockRejectedValue(
      new ApiError(503, "service unavailable"),
    );

    render(<RetrievalSection />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "service unavailable",
    );
  });
});

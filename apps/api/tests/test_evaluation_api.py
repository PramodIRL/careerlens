"""GET /api/v1/evaluation/retrieval serves the checked-in benchmark
results. No model and no database: it reads baseline.json."""

from pathlib import Path

from fastapi.testclient import TestClient

from app.evaluation.report import from_json

BASELINE_PATH = Path(__file__).resolve().parents[1] / "app" / "evaluation" / "baseline.json"


def test_it_serves_the_committed_baseline_without_logging_in(client: TestClient) -> None:
    response = client.get("/api/v1/evaluation/retrieval")

    assert response.status_code == 200
    body = response.json()
    baseline = from_json(BASELINE_PATH.read_text())
    assert body["model_identifier"] == baseline.model_identifier
    assert (body["case_count"], body["item_count"]) == (12, 56)
    assert (body["similarity_floor"], body["similarity_ceil"], body["top_k"]) == (0.2, 0.6, 5)
    assert body["regression_tolerance"] == 0.02

    at = {row["k"]: row for row in body["metrics"]}
    assert set(at) == {3, 5}
    assert at[5]["ndcg"] == baseline.metrics[5].ndcg
    assert at[5]["recall"] == baseline.metrics[5].recall
    assert at[5]["precision"] == at[5]["precision_ceiling"]


def test_labels_come_relevant_first_and_cases_worst_first(client: TestClient) -> None:
    body = client.get("/api/v1/evaluation/retrieval").json()

    labels = [(row["label"], row["relevant"]) for row in body["similarity_by_label"]]
    assert labels == [
        ("relevant_paraphrase", True),
        ("relevant_lexical", True),
        ("lexical_distractor", False),
        ("unrelated", False),
    ]
    scores = [row["ndcg_at_5"] for row in body["per_case_ndcg_at_5"]]
    assert len(scores) == 12
    assert scores == sorted(scores)

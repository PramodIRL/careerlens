"""The semantic retrieval benchmark results, for the app to show.

SERVES THE CHECKED-IN BASELINE, MEASURES NOTHING. The numbers come from
app/evaluation/baseline.json, written by `make evaluate-baseline` and
checked by `make evaluate-check`. Running the model here would make a
page view slow and could show numbers nobody reviewed.

NO LOGIN NEEDED. The file holds benchmark results over fictional,
developer-written text (app/evaluation/dataset.py); there is no user
data in it.
"""

from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter

from app.evaluation.dataset import Label, is_relevant
from app.evaluation.policy import METRIC_TOLERANCE
from app.evaluation.report import from_json
from app.schemas.evaluation import (
    CaseNdcg,
    LabelSimilarityOut,
    RetrievalEvaluationResponse,
    RetrievalMetrics,
)

BASELINE_PATH = Path(__file__).resolve().parents[2] / "evaluation" / "baseline.json"

router = APIRouter()


@lru_cache(maxsize=1)
def _load() -> RetrievalEvaluationResponse:
    """Read and reshape the baseline once; it only changes with a deploy."""
    report = from_json(BASELINE_PATH.read_text())
    return RetrievalEvaluationResponse(
        model_identifier=report.model_identifier,
        dataset_version=report.dataset_version,
        case_count=report.case_count,
        item_count=report.item_count,
        similarity_floor=report.config["floor"],
        similarity_ceil=report.config["ceil"],
        top_k=int(report.config["top_k"]),
        regression_tolerance=METRIC_TOLERANCE,
        metrics=[
            RetrievalMetrics(
                k=k,
                precision=metric.precision,
                precision_ceiling=metric.precision_ceiling,
                recall=metric.recall,
                ndcg=metric.ndcg,
                coverage=metric.coverage,
            )
            for k, metric in sorted(report.metrics.items())
        ],
        # Label order, not alphabetical: relevant first, then the two that
        # should not be admitted, so the table reads top to bottom.
        similarity_by_label=[
            LabelSimilarityOut(
                label=label.value,
                relevant=is_relevant(label),
                count=stats.count,
                minimum=stats.minimum,
                median=stats.median,
                maximum=stats.maximum,
                admitted_at_floor=stats.admitted_at_floor,
            )
            for label in Label
            if (stats := report.similarity_by_label.get(label.value)) is not None
        ],
        duplicate_slots_lost=report.duplicate_slots_lost,
        per_case_ndcg_at_5=[
            CaseNdcg(query=query, ndcg_at_5=value)
            for query, value in sorted(report.per_case_ndcg_at_5.items(), key=lambda p: p[1])
        ],
    )


@router.get("/retrieval", response_model=RetrievalEvaluationResponse)
def read_retrieval_evaluation() -> RetrievalEvaluationResponse:
    """The checked-in benchmark results for semantic retrieval."""
    return _load()

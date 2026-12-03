"""Response shape for the published retrieval benchmark results."""

from pydantic import BaseModel


class RetrievalMetrics(BaseModel):
    k: int
    precision: float
    # The best precision this benchmark allows at k: cases have only 2-4
    # relevant lines, so precision@5 can never reach 1.0.
    precision_ceiling: float
    recall: float
    ndcg: float
    coverage: float


class LabelSimilarityOut(BaseModel):
    label: str
    relevant: bool
    count: int
    minimum: float
    median: float
    maximum: float
    admitted_at_floor: int


class CaseNdcg(BaseModel):
    query: str
    ndcg_at_5: float


class RetrievalEvaluationResponse(BaseModel):
    model_identifier: str
    dataset_version: str
    case_count: int
    item_count: int
    similarity_floor: float
    similarity_ceil: float
    top_k: int
    # A change that drops precision, recall or NDCG by more than this fails.
    regression_tolerance: float
    metrics: list[RetrievalMetrics]
    similarity_by_label: list[LabelSimilarityOut]
    duplicate_slots_lost: int
    per_case_ndcg_at_5: list[CaseNdcg]

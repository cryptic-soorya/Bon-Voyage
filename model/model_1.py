"""
AegisMarineBrain — Fused Model -1 (Fixed v3)
==============================
Scout  : SGDOneClassSVM      (unsupervised, incremental)
Judge  : XGBoost native API  (supervised/synthetic, incremental)
Output : risk_score 0-100, triggered_flags[], summary

Fixes v3:
  1. summarize_ships() — MMSI-level lifetime risk profile from voyage summary
  2. inference_pipeline() — now outputs both voyage_risk_summary.csv and ship_risk_summary.csv
"""

import polars as pl
import numpy as np
import xgboost as xgb
import joblib
import logging

from pathlib import Path
from typing import Optional, List, Dict, Any, Tuple
from dataclasses import dataclass
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import SGDOneClassSVM

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# ── Flag Rules ────────────────────────────────────────────────────────────────
FLAG_RULES = [
    "LOITERING",
    "SUDDEN_STOP",
    "ERRATIC_COURSE",
    "HIGH_TURN_RATE",
    "EXCESSIVE_SPEED",
    "ANOMALOUS_TRAJECTORY",
    "TELEPORTATION",
    "IMPOSSIBLE_SPEED",
    "ROUTE_DEVIATION",
]


@dataclass
class Config:
    features: List[str]
    scout_path: Path
    scaler_path: Path
    judge_path: Path
    anomaly_bonus: int = 10
    batch_size: int = 100_000
    xgb_params: Dict[str, Any] = None

    def __post_init__(self):
        if self.xgb_params is None:
            device = "cuda" if xgb.build_info().get("CUDA", False) else "cpu"
            self.xgb_params = {
                "objective": "reg:squarederror",
                "learning_rate": 0.1,
                "max_depth": 5,
                "tree_method": "hist",
                "device": device,
            }

    @classmethod
    def from_env(cls, **kwargs) -> 'Config':
        defaults = {
            "features": [
                "SOG", "COG", "Heading", "ROT",
                "LAT", "LON",
                "speed_change", "course_change", "turn_rate",
                "distance_km",
                "actual_speed_kmh"
            ],
            "scout_path": Path("models/scout_model.pkl"),
            "scaler_path": Path("models/scaler.pkl"),
            "judge_path": Path("models/judge_model.ubj"),
            "batch_size": 100_000,
        }
        defaults.update(kwargs)
        for path in [defaults["scout_path"], defaults["scaler_path"], defaults["judge_path"]]:
            path.parent.mkdir(parents=True, exist_ok=True)
        return cls(**defaults)


class FlagEngine:
    """Vectorized flag computation engine"""

    def compute_flags(self, df: pl.DataFrame, anomaly_mask: np.ndarray) -> Tuple[List[List[str]], np.ndarray]:
        rule_masks = {
            "LOITERING":       (df["SOG"] < 0.5).to_numpy(),
            "SUDDEN_STOP":     (df["speed_change"] < -5.0).to_numpy(),
            "ERRATIC_COURSE":  (df["course_change"].abs() > 60.0).to_numpy(),
            "HIGH_TURN_RATE":  (df["turn_rate"].abs() > 45.0).to_numpy(),
            "EXCESSIVE_SPEED": (df["SOG"] > 30.0).to_numpy(),
            "TELEPORTATION":   (df["teleportation"] == 1).to_numpy(),
            "IMPOSSIBLE_SPEED":(df["impossible_speed"] == 1).to_numpy(),
            "ROUTE_DEVIATION": (df["route_deviation"] == 1).to_numpy(),
        }

        rule_names  = list(rule_masks.keys())
        mask_matrix = np.stack(list(rule_masks.values()))
        flag_matrix = np.vstack([mask_matrix, anomaly_mask])
        all_names   = rule_names + ["ANOMALOUS_TRAJECTORY"]

        flag_counts = flag_matrix.sum(axis=0).astype(int)
        active_cols = [np.where(flag_matrix[:, i])[0] for i in range(df.height)]
        flags_list  = [[all_names[j] for j in cols] for cols in active_cols]

        return flags_list, flag_counts


class AegisMarineBrain:

    def __init__(self, config: Config):
        self.config = config
        self.logger = logging.getLogger(f"{__name__}.AegisMarineBrain")

        self.scaler = StandardScaler()
        self.scout  = SGDOneClassSVM(nu=0.02, tol=1e-3, random_state=42)
        self.judge: Optional[xgb.Booster] = None

        self._scout_fitted  = False
        self._scaler_fitted = False

        self.flag_engine = FlagEngine()
        self._load()

    def _validate_features(self, df: pl.DataFrame) -> None:
        missing = set(self.config.features) - set(df.columns)
        if missing:
            raise ValueError(f"Missing required features: {missing}")

    def _handle_missing_values(self, df: pl.DataFrame) -> pl.DataFrame:
        return df.fill_null(strategy="forward").fill_null(strategy="backward")

    def _compute_synthetic_risk(self, df: pl.DataFrame) -> np.ndarray:
        risk = (
            df["SOG"] * 0.5 +
            df["turn_rate"].abs() * 2.0 +
            df["speed_change"].abs() * 1.5 +
            df["actual_speed_kmh"] * 0.3 +
            df["distance_km"] * 0.1
        )
        return np.clip(risk.to_numpy(), 0, 100)

    def _scale(self, X: np.ndarray, fit: bool = False) -> np.ndarray:
        if fit:
            self.scaler.partial_fit(X)
            self._scaler_fitted = True
        else:
            if not self._scaler_fitted:
                raise RuntimeError("Scaler must be fitted before transform")
        return self.scaler.transform(X)

    def _save(self) -> None:
        try:
            joblib.dump(self.scout,  self.config.scout_path)
            joblib.dump(self.scaler, self.config.scaler_path)
            if self.judge:
                self.judge.save_model(str(self.config.judge_path))
            self.logger.info(f"Models saved to {self.config.scout_path.parent}")
        except Exception as e:
            self.logger.error(f"Failed to save models: {e}")
            raise

    def _load(self) -> None:
        try:
            if self.config.scout_path.exists():
                self.scout          = joblib.load(self.config.scout_path)
                self.scaler         = joblib.load(self.config.scaler_path)
                self._scout_fitted  = True
                self._scaler_fitted = True
                self.logger.info("Scout + Scaler loaded.")
            else:
                self.logger.info("No saved scout found — starting fresh.")
        except Exception as e:
            self.logger.warning(f"Failed to load scout/scaler: {e}")

        try:
            if self.config.judge_path.exists():
                self.judge = xgb.Booster()
                self.judge.load_model(str(self.config.judge_path))
                self.logger.info("Judge loaded.")
            else:
                self.logger.info("No saved judge found — starting fresh.")
        except Exception as e:
            self.logger.warning(f"Failed to load judge: {e}")

    def train_batch(self, df: pl.DataFrame) -> Dict[str, Any]:
        try:
            df       = self._handle_missing_values(df)
            self._validate_features(df)

            X        = df.select(self.config.features).to_numpy()
            X_scaled = self._scale(X, fit=True)

            self.scout.partial_fit(X_scaled)
            self._scout_fitted = True

            y      = self._compute_synthetic_risk(df)
            dtrain = xgb.DMatrix(X_scaled, label=y)
            self.judge = xgb.train(
                self.config.xgb_params,
                dtrain,
                num_boost_round=5,
                xgb_model=self.judge,
                verbose_eval=False,
            )

            self.logger.info(f"Batch trained: {len(df):,} rows")
            return {"rows_processed": len(df), "scout_fitted": True, "judge_rounds": 5}

        except Exception as e:
            self.logger.error(f"Training failed: {e}")
            raise

    def assess(self, df: pl.DataFrame) -> pl.DataFrame:
        try:
            df       = self._handle_missing_values(df)
            self._validate_features(df)

            X        = df.select(self.config.features).to_numpy()
            X_scaled = self._scale(X, fit=False)

            scout_preds = self.scout.predict(X_scaled) if self._scout_fitted else np.ones(len(df))

            if self.judge:
                judge_scores = np.clip(self.judge.predict(xgb.DMatrix(X_scaled)), 0, 100)
            else:
                judge_scores = np.zeros(len(df))
                self.logger.warning("Judge not fitted — using zero scores")

            anomaly_mask  = scout_preds == -1
            anomaly_bonus = np.where(anomaly_mask, self.config.anomaly_bonus, 0)
            risk_scores   = np.clip(judge_scores + anomaly_bonus, 0, 100)

            flags_list, flag_counts = self.flag_engine.compute_flags(df, anomaly_mask)

            summaries = [
                _build_summary(flags, score)
                for flags, score in zip(flags_list, risk_scores)
            ]

            return df.with_columns([
                pl.Series("risk_score",      risk_scores.round(2)),
                pl.Series("flag_count",      flag_counts),
                pl.Series("triggered_flags", flags_list),
                pl.Series("summary",         summaries),
            ])

        except Exception as e:
            self.logger.error(f"Assessment failed: {e}")
            raise

    def summarize_voyages(self, scored_df: pl.DataFrame) -> pl.DataFrame:
        """Aggregates point-level risk into voyage-level risk profile."""
        return (
            scored_df.group_by("VoyageID")
            .agg([
                pl.col("MMSI").first(),
                pl.col("risk_score").mean().round(2).alias("avg_risk"),
                pl.col("risk_score").max().alias("max_risk"),
                pl.col("triggered_flags").list.explode().unique().alias("unique_voyage_flags"),
                pl.len().alias("data_points"),
            ])
            .sort("max_risk", descending=True)
        )

    def summarize_ships(self, voyage_summary: pl.DataFrame) -> pl.DataFrame:
        """
        Aggregates voyage-level summary into MMSI-level lifetime risk profile.
        Input  : output of summarize_voyages() — one row per VoyageID
        Output : one row per MMSI, sorted by lifetime_avg_risk descending

        Columns:
          MMSI                  — vessel identifier
          total_voyages         — number of voyages tracked
          lifetime_avg_risk     — mean of per-voyage avg_risk
          lifetime_max_risk     — highest single risk score ever recorded
          high_risk_voyages     — count of voyages where max_risk > 70
          all_flags             — union of all flags seen across all voyages
          total_data_points     — total AIS pings processed for this vessel
        """
        return (
            voyage_summary.group_by("MMSI")
            .agg([
                pl.len().alias("total_voyages"),
                pl.col("avg_risk").mean().round(2).alias("lifetime_avg_risk"),
                pl.col("max_risk").max().alias("lifetime_max_risk"),
                (pl.col("max_risk") > 70).sum().alias("high_risk_voyages"),
                pl.col("unique_voyage_flags").list.explode().unique().alias("all_flags"),
                pl.col("data_points").sum().alias("total_data_points"),
            ])
            .sort("lifetime_avg_risk", descending=True)
        )


# ── Summary Builder ───────────────────────────────────────────────────────────
def _build_summary(flags: List[str], score: float) -> str:
    if not flags:
        return "Normal operation."
    primary = flags[0].replace("_", " ").title()
    extras  = len(flags) - 1
    if extras:
        flag_word = "flags" if extras > 1 else "flag"
        return f"{primary} (+{extras} more {flag_word}). Risk score: {score:.0f}/100."
    return f"{primary}. Risk score: {score:.0f}/100."


# ── Pipelines ─────────────────────────────────────────────────────────────────
def train_pipeline(csv_path: str, config: Optional[Config] = None, checkpoint_frequency: int = 10) -> AegisMarineBrain:
    if config is None:
        config = Config.from_env()

    brain  = AegisMarineBrain(config)
    reader = pl.read_csv_batched(csv_path, batch_size=config.batch_size)
    total  = 0

    while True:
        batches = reader.next_batches(checkpoint_frequency)
        if not batches:
            break
        for chunk in batches:
            metrics = brain.train_batch(chunk)
            total  += metrics["rows_processed"]
        brain._save()
        logger.info(f"Checkpoint — {total:,} rows processed")

    logger.info(f"Training complete — {total:,} total rows")
    return brain


def inference_pipeline(
    csv_path: str,
    voyage_out_path: str = "voyage_risk_summary.csv",
    ship_out_path: str   = "ship_risk_summary.csv",
    config: Optional[Config] = None
) -> Tuple[pl.DataFrame, pl.DataFrame]:
    """
    Streams CSV, scores each batch, aggregates into voyage summary on the fly.
    After all batches are processed, derives ship-level summary from voyage summary.

    Returns: (voyage_summary, ship_summary)
    """
    if config is None:
        config = Config.from_env()

    brain        = AegisMarineBrain(config)
    reader       = pl.read_csv_batched(csv_path, batch_size=config.batch_size)
    voyage_accum: Optional[pl.DataFrame] = None

    while True:
        batches = reader.next_batches(10)
        if not batches:
            break

        for chunk in batches:
            scored        = brain.assess(chunk)
            batch_summary = brain.summarize_voyages(scored)

            if voyage_accum is None:
                voyage_accum = batch_summary
            else:
                voyage_accum = (
                    pl.concat([voyage_accum, batch_summary])
                    .group_by("VoyageID")
                    .agg([
                        pl.col("MMSI").first(),
                        pl.col("avg_risk").mean().round(2),
                        pl.col("max_risk").max(),
                        pl.col("unique_voyage_flags").list.explode().unique(),
                        pl.col("data_points").sum(),
                    ])
                    .sort("max_risk", descending=True)
                )

        logger.info(f"Voyages tracked so far: {len(voyage_accum) if voyage_accum is not None else 0}")

    if voyage_accum is None:
        logger.warning("No data processed")
        return pl.DataFrame(), pl.DataFrame()

    # Stringify flags for CSV compatibility
    voyage_accum = voyage_accum.with_columns(
        pl.col("unique_voyage_flags").list.join(", ")
    )

    # Ship-level summary derived from completed voyage accumulator
    ship_summary = brain.summarize_ships(voyage_accum)
    ship_summary = ship_summary.with_columns(
        pl.col("all_flags").list.join(", ")
    )

    voyage_accum.write_csv(voyage_out_path)
    ship_summary.write_csv(ship_out_path)

    logger.info(f"Voyage summary → {voyage_out_path}")
    logger.info(f"Ship summary   → {ship_out_path}")

    return voyage_accum, ship_summary


# ── Main ──────────────────────────────────────────────────────────────────────
def main():
    try:
        config = Config.from_env()
        brain  = train_pipeline("/home/xnreaper/Music/Hackathon/2012/clean_ais_data_4.csv", config)

        voyage_report, ship_report = inference_pipeline(
            "/home/xnreaper/Music/Hackathon/2012/clean_ais_data_4.csv",
            config=config
        )

        print("\n" + "="*60)
        print("VOYAGE-LEVEL RISK REPORT (Top 5)")
        print("="*60)
        for voyage in voyage_report.head(5).iter_rows(named=True):
            print(f"\nVoyage ID  : {voyage['VoyageID']}")
            print(f"  MMSI       : {voyage['MMSI']}")
            print(f"  Avg Risk   : {voyage['avg_risk']}")
            print(f"  Max Risk   : {voyage['max_risk']}")
            print(f"  Flags      : {voyage['unique_voyage_flags']}")
            print(f"  Confidence : Based on {voyage['data_points']} points")

        print("\n" + "="*60)
        print("SHIP-LEVEL LIFETIME RISK REPORT (Top 5 Problematic Ships)")
        print("="*60)
        for ship in ship_report.head(5).iter_rows(named=True):
            print(f"\nMMSI              : {ship['MMSI']}")
            print(f"  Total Voyages     : {ship['total_voyages']}")
            print(f"  Lifetime Avg Risk : {ship['lifetime_avg_risk']}")
            print(f"  Lifetime Max Risk : {ship['lifetime_max_risk']}")
            print(f"  High Risk Voyages : {ship['high_risk_voyages']}")
            print(f"  All Flags         : {ship['all_flags']}")
            print(f"  Total AIS Points  : {ship['total_data_points']}")

    except Exception as e:
        logger.error(f"Pipeline failed: {e}", exc_info=True)


if __name__ == "__main__":
    main()
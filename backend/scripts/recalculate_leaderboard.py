"""Recalculate all active batch and course leaderboard snapshots from historical data."""

from app.db.session import SessionLocal
from app.services.leaderboard_service import LeaderboardService


def main() -> None:
    db = SessionLocal()
    try:
        result = LeaderboardService(db).recalculate_all_snapshots()
        print(
            "Leaderboard recalculation complete:",
            f"batches={result['batches_recalculated']}",
            f"courses={result['courses_recalculated']}",
            f"snapshots={result['snapshot_rows']}",
        )
    finally:
        db.close()


if __name__ == "__main__":
    main()

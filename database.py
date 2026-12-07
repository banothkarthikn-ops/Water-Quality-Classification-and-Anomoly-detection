import os

from dotenv import load_dotenv
from sqlalchemy import (
    Column,
    DateTime,
    Float,
    Integer,
    JSON,
    MetaData,
    String,
    Table,
    URL,
    create_engine,
    func,
    insert,
    inspect,
    select,
    text,
)

load_dotenv()

url = URL.create(
    drivername="mysql+pymysql",
    username=os.getenv("DB_USER"),
    password=os.getenv("DB_PASSWORD"),
    host=os.getenv("DB_HOST"),
    port=int(os.getenv("DB_PORT", "3306")),
    database=os.getenv("DB_NAME"),
)

engine = create_engine(url, pool_pre_ping=True, connect_args={"connect_timeout": 5})
metadata = MetaData()
prediction_records = Table(
    "prediction_records",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("created_at", DateTime, nullable=False, server_default=func.current_timestamp()),
    Column("predicted_class", String(64), nullable=True),
    Column("confidence", Float, nullable=True),
    Column("anomaly_status", String(32), nullable=True),
    Column("sample_json", JSON, nullable=False),
    Column("prediction_json", JSON, nullable=False),
    Column("source", String(32), nullable=False, server_default="api"),
)


def ensure_prediction_source_column() -> None:
    """Create the table and add the source marker to older installations."""
    metadata.create_all(engine, tables=[prediction_records])
    columns = {column["name"] for column in inspect(engine).get_columns("prediction_records")}
    if "source" not in columns:
        with engine.begin() as connection:
            connection.exec_driver_sql(
                "ALTER TABLE prediction_records "
                "ADD COLUMN `source` VARCHAR(32) NOT NULL DEFAULT 'api'"
            )


def check_database_connection() -> bool:
    """Return whether MySQL answers a lightweight SELECT 1 check."""
    try:
        with engine.connect() as connection:
            return connection.execute(text("SELECT 1")).scalar_one() == 1
    except Exception:
        return False


def get_recent_prediction_records(limit: int = 10) -> list[dict]:
    """Return a small, newest-first view of stored predictions."""
    with engine.connect() as connection:
        if not inspect(connection).has_table("prediction_records"):
            return []

        available_columns = {
            column["name"] for column in inspect(connection).get_columns("prediction_records")
        }
        selected_columns = [
            prediction_records.c.id,
            prediction_records.c.created_at,
            prediction_records.c.predicted_class,
            prediction_records.c.confidence,
            prediction_records.c.anomaly_status,
            prediction_records.c.sample_json,
            prediction_records.c.prediction_json,
        ]
        if "source" in available_columns:
            selected_columns.append(prediction_records.c.source)

        statement = (
            select(*selected_columns)
            .order_by(
                prediction_records.c.created_at.desc(),
                prediction_records.c.id.desc(),
            )
            .limit(limit)
        )
        return [dict(row) for row in connection.execute(statement).mappings().all()]

def save_prediction_record(sample_data: dict, prediction_data: dict, source: str = "api") -> bool:
    """Create the prediction table if needed and save one API result."""
    water_quality = prediction_data.get("water_quality", {})
    anomaly = prediction_data.get("anomaly_detection", {})
    try:
        ensure_prediction_source_column()
        statement = insert(prediction_records).values(
            predicted_class=water_quality.get("predicted_class"),
            confidence=water_quality.get("confidence"),
            anomaly_status=anomaly.get("status"),
            sample_json=sample_data,
            prediction_json=prediction_data,
            source=source[:32],
        )
        with engine.begin() as connection:
            connection.execute(statement)
        return True
    except Exception:
        # Keep database errors from interrupting the existing prediction API.
        return False

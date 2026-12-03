from app.db.session import Base, engine
from app.models import Execution  # noqa: F401


def init_db() -> None:
    # Creates missing tables; it does not alter existing tables or delete legacy columns.
    Base.metadata.create_all(bind=engine)

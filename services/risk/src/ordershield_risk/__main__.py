import uvicorn

from ordershield_risk.config import Settings


def main() -> None:
    settings = Settings()
    uvicorn.run(
        "ordershield_risk.main:app",
        host="0.0.0.0",  # bind all interfaces inside the container
        port=settings.port,
        log_level=settings.log_level,
    )


if __name__ == "__main__":
    main()

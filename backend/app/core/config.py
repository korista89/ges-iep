import os
import re
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env")


def sheet_id(url: str) -> str:
    match = re.fullmatch(r"https://docs\.google\.com/spreadsheets/d/([\w-]+)(?:[/?#].*)?", url)
    if not match:
        raise ValueError("Google 시트 URL을 확인하세요.")
    return match[1]


class Settings:
    SHEET_URL = os.getenv("SHEET_URL", "")
    ACCOUNTS_SHEET_URL = os.getenv("ACCOUNTS_SHEET_URL", "")
    CURRICULUM_SHEET_URL = os.getenv("CURRICULUM_SHEET_URL", "")
    AUTH_SECRET = os.getenv("AUTH_SECRET", "")
    SSO_SECRET = os.getenv("SSO_SECRET", "")
    AUTH_TOKEN_TTL_MINUTES = 480
    AUTH_COOKIE_NAME = "ges_iep_session"
    ENVIRONMENT = os.getenv("ENVIRONMENT", "production" if os.getenv("VERCEL") else "development")
    GOOGLE_CREDENTIALS_FILE = ROOT / "service_account.json"

    def validate(self):
        if sheet_id(self.SHEET_URL) == sheet_id(self.ACCOUNTS_SHEET_URL):
            raise ValueError("IEP 전용 시트와 계정 시트는 서로 달라야 합니다.")
        if len(self.AUTH_SECRET) < 32:
            raise ValueError("앱 전용 AUTH_SECRET이 필요합니다.")


settings = Settings()

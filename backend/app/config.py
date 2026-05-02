"""
Application Configuration
"""
from pydantic_settings import BaseSettings
from typing import List
import os


class Settings(BaseSettings):
    """Application settings and environment variables"""
    
    # Application
    APP_NAME: str = "Smart Greenhouse Monitoring API"
    VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    API_PREFIX: str = "/api/v1"
    
    # AWS DynamoDB Configuration
    AWS_REGION: str = "ap-southeast-2"
    AWS_ACCESS_KEY_ID: str = ""
    AWS_SECRET_ACCESS_KEY: str = ""
    DYNAMODB_TABLE_NAME: str = "GreenhouseReadings"
    DYNAMODB_DEVICE_ID: str = "greenhouse-esp32"
    
    # CORS - Parse from comma-separated string or list
    ALLOWED_ORIGINS: str = "http://localhost:3000,http://localhost:5173,http://localhost:5174,http://127.0.0.1:3000,http://127.0.0.1:5173,http://127.0.0.1:5174"
    
    # MongoDB Configuration
    MONGODB_URI: str = ""
    DATABASE_NAME: str = "greenhouse_db"
    
    # JWT Configuration
    JWT_SECRET_KEY: str = "greenhouse-super-secret-jwt-key-2026"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days
    
    # AI Configuration
    OPENAI_API_KEY: str = ""
    GROQ_API_KEY: str = ""
    GOOGLE_API_KEY: str = ""
    
    # Data paths
    DATA_PATH: str = "../output/cleaned_dataset.csv"
    
    @property
    def allowed_origins_list(self) -> List[str]:
        """Parse ALLOWED_ORIGINS into a list"""
        if isinstance(self.ALLOWED_ORIGINS, str):
            return [origin.strip() for origin in self.ALLOWED_ORIGINS.split(",")]
        return self.ALLOWED_ORIGINS
    
    class Config:
        env_file = ".env"
        case_sensitive = True


settings = Settings()

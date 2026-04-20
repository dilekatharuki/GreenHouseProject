"""
MongoDB Database Connection
"""
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import MongoClient
from app.config import settings
import logging

logger = logging.getLogger(__name__)


class Database:
    """MongoDB database connection manager"""
    
    client: AsyncIOMotorClient = None
    sync_client: MongoClient = None
    
    @classmethod
    def connect(cls):
        """Connect to MongoDB"""
        try:
            cls.client = AsyncIOMotorClient(settings.MONGODB_URI)
            cls.sync_client = MongoClient(settings.MONGODB_URI)
            logger.info(f"✅ Connected to MongoDB: {settings.DATABASE_NAME}")
        except Exception as e:
            logger.error(f"❌ MongoDB connection error: {e}")
            raise
    
    @classmethod
    def close(cls):
        """Close MongoDB connection"""
        if cls.client:
            cls.client.close()
        if cls.sync_client:
            cls.sync_client.close()
        logger.info("MongoDB connection closed")
    
    @classmethod
    def get_database(cls):
        """Get database instance"""
        if not cls.client:
            cls.connect()
        return cls.client[settings.DATABASE_NAME]
    
    @classmethod
    def get_sync_database(cls):
        """Get synchronous database instance"""
        if not cls.sync_client:
            cls.connect()
        return cls.sync_client[settings.DATABASE_NAME]


# Initialize connection
db = Database()


def get_database():
    """Dependency for getting database"""
    return db.get_database()


def get_sync_database():
    """Get synchronous database"""
    return db.get_sync_database()

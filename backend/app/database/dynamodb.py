"""
DynamoDB Database Connection
Manages AWS DynamoDB client connections
"""
import boto3
from botocore.exceptions import ClientError
from app.config import settings
import os


class DynamoDBConnection:
    """DynamoDB connection manager"""
    
    def __init__(self):
        """Initialize DynamoDB connection"""
        self._client = None
        self._resource = None
        self._table = None
        
    def get_client(self):
        """Get DynamoDB client (low-level API)"""
        if self._client is None:
            # Check if running locally with credentials or on AWS with IAM role
            if settings.AWS_ACCESS_KEY_ID and settings.AWS_SECRET_ACCESS_KEY:
                self._client = boto3.client(
                    'dynamodb',
                    region_name=settings.AWS_REGION,
                    aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
                    aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY
                )
            else:
                # Use default credential chain (useful for EC2/Lambda with IAM roles)
                self._client = boto3.client(
                    'dynamodb',
                    region_name=settings.AWS_REGION
                )
        return self._client
    
    def get_resource(self):
        """Get DynamoDB resource (high-level API)"""
        if self._resource is None:
            # Check if running locally with credentials or on AWS with IAM role
            if settings.AWS_ACCESS_KEY_ID and settings.AWS_SECRET_ACCESS_KEY:
                self._resource = boto3.resource(
                    'dynamodb',
                    region_name=settings.AWS_REGION,
                    aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
                    aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY
                )
            else:
                # Use default credential chain
                self._resource = boto3.resource(
                    'dynamodb',
                    region_name=settings.AWS_REGION
                )
        return self._resource
    
    def get_table(self):
        """Get DynamoDB table object"""
        if self._table is None:
            resource = self.get_resource()
            self._table = resource.Table(settings.DYNAMODB_TABLE_NAME)
        return self._table
    
    def test_connection(self):
        """Test DynamoDB connection"""
        try:
            table = self.get_table()
            # Try to get table description
            table.table_status
            print(f"✓ Connected to DynamoDB table: {settings.DYNAMODB_TABLE_NAME}")
            print(f"✓ Region: {settings.AWS_REGION}")
            return True
        except ClientError as e:
            print(f"❌ DynamoDB connection failed: {e}")
            return False
        except Exception as e:
            print(f"❌ DynamoDB error: {e}")
            return False


# Global connection instance
_dynamodb_connection = None


def get_dynamodb_connection() -> DynamoDBConnection:
    """Get or create DynamoDB connection singleton"""
    global _dynamodb_connection
    if _dynamodb_connection is None:
        _dynamodb_connection = DynamoDBConnection()
    return _dynamodb_connection


def get_dynamodb_table():
    """Get DynamoDB table object"""
    connection = get_dynamodb_connection()
    return connection.get_table()


def get_dynamodb_client():
    """Get DynamoDB client"""
    connection = get_dynamodb_connection()
    return connection.get_client()

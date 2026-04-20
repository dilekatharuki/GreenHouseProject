"""
Authentication API
Handles user registration, login, and JWT token management.
"""
from fastapi import APIRouter, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr, field_validator
from typing import Optional
from datetime import datetime, timedelta, timezone
import bcrypt
from jose import JWTError, jwt
from app.config import settings
from app.database.mongodb import Database

router = APIRouter()
security = HTTPBearer()


# ── Helpers ────────────────────────────────────────────────────────────────────

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode(), hashed.encode())
    except Exception:
        return False


# ── Pydantic models ────────────────────────────────────────────────────────────

class SignupRequest(BaseModel):
    name: str
    email: EmailStr
    password: str

    @field_validator("password")
    @classmethod
    def password_length(cls, v: str) -> str:
        if len(v) < 6:
            raise ValueError("Password must be at least 6 characters")
        return v

    @field_validator("name")
    @classmethod
    def name_not_empty(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Name cannot be empty")
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict


class UserUpdateRequest(BaseModel):
    name: Optional[str] = None
    email: Optional[EmailStr] = None


class PasswordChangeRequest(BaseModel):
    current_password: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def password_length(cls, v: str) -> str:
        if len(v) < 6:
            raise ValueError("New password must be at least 6 characters")
        return v


def create_access_token(user_id: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.JWT_EXPIRE_MINUTES)
    payload = {"sub": user_id, "exp": expire}
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def _user_doc_to_dict(doc: dict) -> dict:
    """Safely convert MongoDB user document to API-safe dict."""
    return {
        "id": str(doc["_id"]),
        "name": doc.get("name", ""),
        "email": doc.get("email", ""),
        "created_at": doc.get("created_at", ""),
    }


async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    """JWT dependency — returns the current user document."""
    token = credentials.credentials
    try:
        payload = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        user_id: str = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid token")
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    from bson import ObjectId
    db = Database.get_database()
    user = await db["users"].find_one({"_id": ObjectId(user_id)})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


# ── Endpoints ──────────────────────────────────────────────────────────────────

@router.post("/signup", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def signup(req: SignupRequest):
    db = Database.get_database()
    existing = await db["users"].find_one({"email": req.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    user_doc = {
        "name": req.name.strip(),
        "email": req.email.lower(),
        "password_hash": hash_password(req.password),
        "created_at": datetime.now(timezone.utc).isoformat(),
        "notifications": {
            "critical_alerts": True,
            "warning_alerts": True,
            "daily_summary": True,
            "weekly_report": True,
            "recommended_actions": True,
        },
        "thresholds": {
            "soil_moisture_min": 30,
            "temperature_max": 35,
            "humidity_min": 40,
            "humidity_max": 80,
            "light_min": 20,
        }
    }
    result = await db["users"].insert_one(user_doc)
    token = create_access_token(str(result.inserted_id))
    user_doc["_id"] = result.inserted_id
    return {"access_token": token, "token_type": "bearer", "user": _user_doc_to_dict(user_doc)}


@router.post("/login", response_model=TokenResponse)
async def login(req: LoginRequest):
    db = Database.get_database()
    user = await db["users"].find_one({"email": req.email.lower()})
    if not user or not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    token = create_access_token(str(user["_id"]))
    return {"access_token": token, "token_type": "bearer", "user": _user_doc_to_dict(user)}


@router.get("/me")
async def get_me(current_user: dict = Depends(get_current_user)):
    db = Database.get_database()
    # fetch latest user data (includes notifications/thresholds)
    from bson import ObjectId
    user = await db["users"].find_one({"_id": current_user["_id"]})
    result = _user_doc_to_dict(user)
    result["notifications"] = user.get("notifications", {})
    result["thresholds"] = user.get("thresholds", {})
    return result


@router.put("/me")
async def update_me(req: UserUpdateRequest, current_user: dict = Depends(get_current_user)):
    db = Database.get_database()
    updates: dict = {}
    if req.name is not None:
        updates["name"] = req.name.strip()
    if req.email is not None:
        existing = await db["users"].find_one({"email": req.email.lower(), "_id": {"$ne": current_user["_id"]}})
        if existing:
            raise HTTPException(status_code=400, detail="Email already in use")
        updates["email"] = req.email.lower()

    if updates:
        await db["users"].update_one({"_id": current_user["_id"]}, {"$set": updates})

    from bson import ObjectId
    updated = await db["users"].find_one({"_id": current_user["_id"]})
    return _user_doc_to_dict(updated)


@router.put("/me/password")
async def change_password(req: PasswordChangeRequest, current_user: dict = Depends(get_current_user)):
    if not verify_password(req.current_password, current_user["password_hash"]):
        raise HTTPException(status_code=400, detail="Current password is incorrect")

    db = Database.get_database()
    await db["users"].update_one(
        {"_id": current_user["_id"]},
        {"$set": {"password_hash": hash_password(req.new_password)}}
    )
    return {"message": "Password updated successfully"}


@router.put("/me/notifications")
async def update_notifications(notifications: dict, current_user: dict = Depends(get_current_user)):
    db = Database.get_database()
    await db["users"].update_one(
        {"_id": current_user["_id"]},
        {"$set": {"notifications": notifications}}
    )
    return {"message": "Notification preferences saved"}


@router.put("/me/thresholds")
async def update_thresholds(thresholds: dict, current_user: dict = Depends(get_current_user)):
    db = Database.get_database()
    await db["users"].update_one(
        {"_id": current_user["_id"]},
        {"$set": {"thresholds": thresholds}}
    )
    return {"message": "Alert thresholds saved"}

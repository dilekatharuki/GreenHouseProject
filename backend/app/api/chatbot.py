"""
Chatbot API Endpoints
LLM-powered conversational agent for data exploration
"""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Optional
from app.services.chatbot_service import ChatbotService

router = APIRouter()
chatbot_service = ChatbotService()


class ChatMessage(BaseModel):
    """Chat message model"""
    message: str
    session_id: Optional[str] = None


class ChatResponse(BaseModel):
    """Chat response model"""
    response: str
    session_id: str
    data: Optional[dict] = None
    suggested_questions: Optional[List[str]] = None


@router.post("/chat", response_model=ChatResponse)
async def chat(message: ChatMessage):
    """
    Send a message to the chatbot
    Returns AI-generated response with optional data context
    """
    try:
        response = await chatbot_service.process_message(
            message.message,
            message.session_id
        )
        return response
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/suggested-questions")
async def get_suggested_questions():
    """
    Get suggested questions based on current data state
    """
    try:
        questions = chatbot_service.get_suggested_questions()
        return {
            "questions": questions
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/session/{session_id}")
async def clear_session(session_id: str):
    """
    Clear chat history for a specific session
    """
    try:
        chatbot_service.clear_session(session_id)
        return {"message": "Session cleared successfully"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/capabilities")
async def get_chatbot_capabilities():
    """
    Get information about chatbot capabilities
    Returns what the chatbot can help with
    """
    return {
        "capabilities": [
            "Answer questions about current sensor readings",
            "Explain environmental trends and patterns",
            "Provide plant care recommendations",
            "Identify anomalies and stress conditions",
            "Compare historical data",
            "Predict future environmental conditions",
            "Explain dashboard visualizations",
            "Guide users through data exploration"
        ],
        "example_questions": [
            "What is the current soil moisture level?",
            "Why is the plant health score low?",
            "When should I water my plants?",
            "What caused the temperature spike yesterday?",
            "Compare humidity levels from last week",
            "Is my greenhouse environment stable?",
            "What factors affect plant health the most?",
            "Explain the stress timeline visualization"
        ]
    }

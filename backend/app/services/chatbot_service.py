"""
Chatbot Service
LLM-powered conversational agent for greenhouse data exploration.
Uses Groq (llama-3.3-70b) as primary LLM, OpenAI gpt-3.5-turbo as fallback,
and a pattern-matching mock as last resort.
"""
import os
import json
from typing import Dict, List, Optional, Any
from datetime import datetime
import uuid

# â”€â”€ Groq (primary) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
try:
    from groq import AsyncGroq
    GROQ_AVAILABLE = True
except ImportError:
    GROQ_AVAILABLE = False

# â”€â”€ OpenAI via LangChain (fallback) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
try:
    from langchain_openai import ChatOpenAI
    from langchain.schema import HumanMessage, SystemMessage, AIMessage
    LANGCHAIN_AVAILABLE = True
except ImportError:
    try:
        from langchain.chat_models import ChatOpenAI
        from langchain.schema import HumanMessage, SystemMessage, AIMessage
        LANGCHAIN_AVAILABLE = True
    except ImportError:
        LANGCHAIN_AVAILABLE = False

from app.services.data_service import DataService
from app.services.analytics_service import AnalyticsService
from app.config import settings


class ChatbotService:
    """Conversational AI service for greenhouse monitoring"""

    def __init__(self):
        self.data_service = DataService()
        self.analytics_service = AnalyticsService()
        self.sessions: Dict[str, List] = {}

        # Decide which backend to use
        self.backend = "mock"

        if GROQ_AVAILABLE and settings.GROQ_API_KEY and not settings.GROQ_API_KEY.startswith("paste_"):
            try:
                self.groq_client = AsyncGroq(api_key=settings.GROQ_API_KEY)
                self.backend = "groq"
                print("âœ“ Chatbot backend: Groq (llama-3.3-70b-versatile)")
            except Exception as e:
                print(f"Warning: Groq init failed: {e}")

        if self.backend == "mock" and LANGCHAIN_AVAILABLE and settings.OPENAI_API_KEY:
            try:
                self.llm = ChatOpenAI(
                    model="gpt-3.5-turbo",
                    temperature=0.7,
                    openai_api_key=settings.OPENAI_API_KEY
                )
                self.backend = "openai"
                print("âœ“ Chatbot backend: OpenAI gpt-3.5-turbo")
            except Exception as e:
                print(f"Warning: OpenAI init failed: {e}")

        if self.backend == "mock":
            print("âš  Chatbot backend: mock (set GROQ_API_KEY for LLM responses)")

    async def process_message(
        self,
        message: str,
        session_id: Optional[str] = None
    ) -> Dict[str, Any]:
        if not session_id:
            session_id = str(uuid.uuid4())
        if session_id not in self.sessions:
            self.sessions[session_id] = []

        context = self._get_data_context()

        if self.backend == "groq":
            response = await self._groq_response(message, context, session_id)
        elif self.backend == "openai":
            response = await self._openai_response(message, context, session_id)
        else:
            response = self._mock_response(message, context)

        self.sessions[session_id].append({
            "role": "user", "content": message,
            "timestamp": datetime.now().isoformat()
        })
        self.sessions[session_id].append({
            "role": "assistant", "content": response["response"],
            "timestamp": datetime.now().isoformat()
        })

        response["session_id"] = session_id
        return response

    def _get_data_context(self) -> Dict[str, Any]:
        try:
            latest = self.data_service.get_latest_readings()
            health = self.analytics_service.calculate_plant_health()
            alerts = self.analytics_service.get_active_alerts()
            return {
                "current_readings": latest,
                "plant_health": health,
                "active_alerts": alerts,
                "timestamp": datetime.now().isoformat()
            }
        except Exception as e:
            print(f"Error getting context: {e}")
            return {}

    def _build_system_prompt(self, context: Dict) -> str:
        latest = context.get("current_readings", {})
        health = context.get("plant_health", {})
        alerts = context.get("active_alerts", [])

        sm_raw = latest.get('soilMoisture', 0)
        sm_pct = round(sm_raw / 4095 * 100, 1) if sm_raw else 'N/A'

        return f"""You are a specialized Greenhouse Monitoring AI Assistant. Your knowledge and scope are STRICTLY LIMITED to greenhouse management, plant health, sensor data analysis, and ML insights.

DOMAIN CONSTRAINTS:
- You ONLY answer questions related to the greenhouse, plant care, environmental sensors, and the ML models listed below.
- If a user asks about politics, celebrities, general history, sports, or ANY topic outside of greenhouse monitoring, you must politely refuse: "I am specialized only in greenhouse monitoring and cannot answer questions outside that domain."
- DO NOT provide general knowledge or trivia even if you know it. Stay focused on the data provided.

CURRENT GREENHOUSE STATUS (live data):
- Soil Moisture: {sm_pct}% ({latest.get('moisture_status', 'N/A')})
- Air Temperature: {latest.get('temperature', 'N/A')}°C ({latest.get('temperature_status', 'N/A')})
- Humidity: {latest.get('humidity', 'N/A')}%
- Light Level: {latest.get('lightPercent', 'N/A')}% ({latest.get('light_condition', 'N/A')})
- Soil Temperature: {latest.get('soilTemperature', 'N/A')}°C
- Plant Health Score: {health.get('overall_score', 'N/A')}/100 ({health.get('status', 'N/A')})
- Stress Level: {latest.get('stress_level', 'N/A')}

ACTIVE ALERTS ({len(alerts)}):
{chr(10).join(f"- {a['message']} → {a['action']}" for a in alerts) if alerts else "None"}

ML MODELS RUNNING ON THIS SYSTEM:
- GradientBoosting: 3-hour soil dryness forecast
- IsolationForest: anomaly detection with learned thresholds
- K-Means (k=5): behavior pattern clustering
- RandomForest (Edge AI on ESP32): 30-min dryness forecast on-device

INSTRUCTIONS:
- Answer concisely (under 120 words).
- ALWAYS reference actual sensor values from the data above.
- Explain ML insights in plain language.
- If the question is off-topic, trigger the DOMAIN CONSTRAINTS refusal immediately.
"""

    async def _groq_response(self, message: str, context: Dict, session_id: str) -> Dict[str, Any]:
        try:
            system_prompt = self._build_system_prompt(context)
            history = self.sessions.get(session_id, [])

            messages = [{"role": "system", "content": system_prompt}]
            for msg in history[-6:]:
                messages.append({"role": msg["role"], "content": msg["content"]})
            messages.append({"role": "user", "content": message})

            completion = await self.groq_client.chat.completions.create(
                model="llama-3.3-70b-versatile",
                messages=messages,
                temperature=0.7,
                max_tokens=300,
            )
            reply = completion.choices[0].message.content

            return {
                "response": reply,
                "data": context.get("current_readings"),
                "suggested_questions": self.get_suggested_questions()[:3],
                "model": "llama-3.3-70b (Groq)"
            }
        except Exception as e:
            print(f"Groq error: {e}")
            return self._mock_response(message, context)

    async def _openai_response(self, message: str, context: Dict, session_id: str) -> Dict[str, Any]:
        try:
            system_prompt = self._build_system_prompt(context)
            history = self.sessions.get(session_id, [])

            messages = [SystemMessage(content=system_prompt)]
            for msg in history[-5:]:
                if msg["role"] == "user":
                    messages.append(HumanMessage(content=msg["content"]))
                else:
                    messages.append(AIMessage(content=msg["content"]))
            messages.append(HumanMessage(content=message))

            response = self.llm(messages)
            return {
                "response": response.content,
                "data": context.get("current_readings"),
                "suggested_questions": self.get_suggested_questions()[:3],
                "model": "gpt-3.5-turbo (OpenAI)"
            }
        except Exception as e:
            print(f"OpenAI error: {e}")
            return self._mock_response(message, context)

    def _mock_response(self, message: str, context: Dict) -> Dict[str, Any]:
        message_lower = message.lower()
        latest = context.get("current_readings", {})
        sm_raw = latest.get('soilMoisture', 0)
        sm_pct = round(sm_raw / 4095 * 100, 1) if sm_raw else 0

        if any(w in message_lower for w in ["soil", "moisture", "water"]):
            status = latest.get("moisture_status", "Unknown")
            txt = f"Soil moisture is {sm_pct}% ({status}). "
            txt += "Water plants soon." if sm_pct < 35 else ("Moisture is fine." if sm_pct < 70 else "Soil is wet.")
            return {"response": txt, "data": {"soilMoisture": sm_pct}}

        elif any(w in message_lower for w in ["temperature", "temp", "hot", "cold"]):
            temp = latest.get("temperature", 0)
            status = latest.get("temperature_status", "Unknown")
            txt = f"Temperature is {temp}Â°C ({status}). "
            txt += "Consider ventilation." if temp > 30 else ("Good range." if temp >= 20 else "Too cool for optimal growth.")
            return {"response": txt, "data": {"temperature": temp}}

        elif any(w in message_lower for w in ["health", "score"]):
            health = context.get("plant_health", {})
            score = health.get("overall_score", 0)
            status = health.get("status", "Unknown")
            return {"response": f"Plant health score is {score}/100 ({status}).", "data": health}

        elif any(w in message_lower for w in ["humidity", "humid"]):
            hum = latest.get("humidity", 0)
            txt = f"Humidity is {hum}%. "
            txt += "Too high â€” improve air circulation." if hum > 80 else ("Good level." if hum >= 50 else "A bit low.")
            return {"response": txt, "data": {"humidity": hum}}

        elif any(w in message_lower for w in ["alert", "warning", "problem"]):
            alerts = context.get("active_alerts", [])
            if not alerts:
                return {"response": "No active alerts. Your greenhouse is stable.", "data": {}}
            txt = f"{len(alerts)} active alert(s):\n" + "\n".join(f"- {a['message']}" for a in alerts)
            return {"response": txt, "data": {"alerts": alerts}}

        elif any(w in message_lower for w in ["anomaly", "anomalies", "unusual"]):
            return {"response": "Anomaly detection runs via IsolationForest trained on 43,000+ real readings. Check the ML Analytics â†’ Anomalies tab for details.", "data": {}}

        elif any(w in message_lower for w in ["predict", "forecast", "dry", "dryness"]):
            return {"response": "A GradientBoosting model forecasts soil moisture for the next 3 hours. Check the Predictive Insights card on the Dashboard.", "data": {}}

        elif any(w in message_lower for w in ["cluster", "pattern", "behavior"]):
            return {"response": "K-Means clustering (k=5) identifies 5 behavior patterns: Humid & Stable, Well Watered, Sensor Offline, Normal Operation, Active Light Period. See ML Analytics â†’ Clusters.", "data": {}}

        return {
            "response": "I'm your AI greenhouse assistant! Ask me about soil moisture, temperature, humidity, plant health, alerts, ML predictions, or anomalies.",
            "suggested_questions": [
                "What's the current soil moisture?",
                "Is my plant healthy?",
                "Are there any active alerts?",
                "What does the dryness forecast say?",
                "Explain the behavior clusters"
            ]
        }

    def get_suggested_questions(self) -> List[str]:
        context = self._get_data_context()
        alerts = context.get("active_alerts", [])
        health = context.get("plant_health", {})

        questions = [
            "What's the current status of my greenhouse?",
            "Should I water my plants today?",
            "What's my plant health score?",
            "How's the temperature looking?",
            "Are there any environmental problems?",
            "What does the dryness forecast predict?",
            "Explain the anomaly detection results",
            "What behavior patterns were found in my data?"
        ]

        if alerts:
            questions.insert(0, "What are my current alerts?")
        if health.get("overall_score", 100) < 70:
            questions.insert(1, "Why is my plant health score low?")

        return questions

    def clear_session(self, session_id: str):
        if session_id in self.sessions:
            del self.sessions[session_id]


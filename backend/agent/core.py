from langchain_groq import ChatGroq
from langgraph.prebuilt import create_react_agent
from langchain_core.messages import HumanMessage
from langchain_core.tools import tool
from tools.mock_apis import get_weather, get_hotels, estimate_daily_cost
from rag.retriever import retriever
import os
from dotenv import load_dotenv

load_dotenv(override=True)

@tool
def search_local_guide(query: str) -> str:
    """Search the local city guides for attractions, food, transport, neighborhoods, and travel tips. Covers Paris, Tokyo, Barcelona, Dubai, and Tunis."""
    if not retriever:
        return "Local guide is currently unavailable."
    docs = retriever.invoke(query)
    return "\n".join([doc.page_content for doc in docs])

class TravelAgent:
    def __init__(self):
        # Initialize Groq LLM
        api_key = os.getenv("GROQ_API_KEY", "gsk_mock_key")
        self.llm = ChatGroq(
            temperature=0,
            groq_api_key=api_key,
            model_name="llama-3.3-70b-versatile"
        )
        
        self.tools = [get_weather, get_hotels, estimate_daily_cost, search_local_guide]
        
        system_prompt = "You are an expert AI Travel Planner. Use the provided tools to fetch weather, hotel options, daily cost estimates, and local guide information to create a detailed daily itinerary. Always call search_local_guide with the destination name to find attractions, food recommendations, and local tips — guides are available for Paris, Tokyo, Barcelona, Dubai, and Tunis. Use all relevant tool results in your final itinerary."
        
        self.agent_executor = create_react_agent(self.llm, self.tools, prompt=system_prompt)

    async def generate_plan(self, destination: str, days: int, budget: float, currency: str, preferences: str):
        try:
            # Check if using mock key
            if os.getenv("GROQ_API_KEY") == "your_groq_api_key_here":
                # Provide a mock response to avoid failing when the user hasn't set their key yet
                return f"Mock Plan for {destination} ({days} days, {budget} {currency}).\nDay 1: Arrive, check in to a nice hotel within budget.\nDay 2: Explore {preferences} sites.\nNote: Please set a valid GROQ_API_KEY in backend/.env to get real AI generated plans!"
                
            prompt = f"Destination: {destination}\nDays: {days}\nBudget: {budget} {currency}\nPreferences: {preferences}"
            response = await self.agent_executor.ainvoke({"messages": [HumanMessage(content=prompt)]})
            return response["messages"][-1].content
        except Exception as e:
            print(f"Agent generation failed: {e}")
            print(f"Error type: {type(e).__name__}") 
            # Fallback to a mock plan if the API fails (e.g., due to model capacity or invalid key)
            fallback_plan = f"""
### 🌟 Your Custom Itinerary for {destination}

**Overview**: A {days}-day trip within your budget of {budget} {currency}.
**Preferences**: {preferences}

**Day 1: Arrival & Exploration**
- **Morning**: Arrive at your destination, check into your accommodation.
- **Afternoon**: Familiarize yourself with the local surroundings and enjoy a nice lunch.
- **Evening**: Relaxing dinner near your hotel.

**Day 2: Highlights & Activities**
- **Morning**: Visit the main attractions matching your preferences ({preferences}).
- **Afternoon**: Enjoy local cuisine and continue exploring.
- **Evening**: Experience the local nightlife or a special event.

**Day 3: Departure**
- **Morning**: Last-minute shopping or a relaxing morning stroll.
- **Afternoon**: Head to the airport/station for departure.

*(Note: This is a fallback itinerary because the AI model is currently at capacity or the API key is invalid. Please try again later for a fully AI-generated plan.)*
"""
            return fallback_plan.strip()

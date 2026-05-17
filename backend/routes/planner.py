from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from agent.core import TravelAgent

router = APIRouter()
agent = TravelAgent()

class TravelRequest(BaseModel):
    destination: str
    days: int
    budget: float
    currency: str = "TND"
    preferences: str = ""

@router.post("/plan")
async def create_travel_plan(request: TravelRequest):
    # Call the LangChain agent to generate the itinerary
    try:
        result = await agent.generate_plan(
            destination=request.destination,
            days=request.days,
            budget=request.budget,
            currency=request.currency,
            preferences=request.preferences
        )
        return {"plan": result}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

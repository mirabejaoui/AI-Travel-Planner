from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routes import planner, simple_rag

app = FastAPI(title="AI Travel Planner API", version="1.0.0")

# Setup CORS to allow Next.js frontend to communicate with FastAPI
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(planner.router)
app.include_router(simple_rag.router, prefix="/rag", tags=["RAG"])

@app.get("/")
def read_root():
    return {"message": "Welcome to the AI Travel Planner API"}

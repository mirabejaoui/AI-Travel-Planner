from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from rag.retriever import retriever
import os
from dotenv import load_dotenv
from langchain_groq import ChatGroq
from langchain_core.prompts import PromptTemplate
from langchain_core.runnables import RunnablePassthrough
from langchain_core.output_parsers import StrOutputParser

load_dotenv(override=True)
router = APIRouter()

class QuestionRequest(BaseModel):
    question: str

@router.post("/ask")
async def ask_question(request: QuestionRequest):
    if not retriever:
        raise HTTPException(status_code=500, detail="Retriever not initialized.")

    api_key = os.getenv("GROQ_API_KEY", "your_groq_api_key_here")
    if api_key == "your_groq_api_key_here":
        return {"answer": "Please configure your GROQ_API_KEY in the .env file to use the LLM."}

    try:
        # Initialize the LLM
        llm = ChatGroq(
            temperature=0,
            groq_api_key=api_key,
            model_name="llama3-8b-8192"
        )

        # Define the prompt template for RAG
        template = """Use the following pieces of retrieved context to answer the question. 
If you don't know the answer, just say that you don't know. 
Use three sentences maximum and keep the answer concise.

Context:
{context}

Question: {question}

Answer:"""
        prompt = PromptTemplate.from_template(template)

        # Format docs to string
        def format_docs(docs):
            return "\n\n".join(doc.page_content for doc in docs)

        # Create the simple RAG chain
        rag_chain = (
            {"context": retriever | format_docs, "question": RunnablePassthrough()}
            | prompt
            | llm
            | StrOutputParser()
        )

        # Generate response
        response = rag_chain.invoke(request.question)
        
        return {"answer": response}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

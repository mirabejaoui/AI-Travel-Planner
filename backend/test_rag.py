import os
from dotenv import load_dotenv
import asyncio

# Setup environment variables
load_dotenv(override=True)

# Important: Initialize retriever after loading environment variables
from rag.retriever import retriever
from langchain_groq import ChatGroq
from langchain_core.prompts import PromptTemplate
from langchain_core.runnables import RunnablePassthrough
from langchain_core.output_parsers import StrOutputParser

async def test_simple_rag():
    print("====================================")
    print("   TEST DU SYSTEME RAG (OPTION 1)   ")
    print("====================================")
    
    if not retriever:
        print("Erreur: Le retriever n'est pas initialisé. Vérifiez le chargement des documents.")
        return
        
    print("1. Retriever initialisé avec succès.")
    
    # Test simple search
    test_query = "What is Brik?"
    print(f"\n2. Test de recherche vectorielle (FAISS) pour la question: '{test_query}'")
    docs = retriever.invoke(test_query)
    
    for i, doc in enumerate(docs):
        print(f"\n--- Document {i+1} pertinent ---")
        print(doc.page_content)
        
    print("\n3. Génération avec le LLM (Groq)...")
    
    api_key = os.getenv("GROQ_API_KEY", "your_groq_api_key_here")
    if api_key == "your_groq_api_key_here":
        print("Erreur: Clé API Groq manquante dans le fichier .env")
        return

    llm = ChatGroq(
        temperature=0,
        groq_api_key=api_key,
        model_name="llama3-8b-8192"
    )

    template = """Utilise le contexte suivant pour répondre à la question. 
Si tu ne connais pas la réponse, dis simplement que tu ne sais pas. 
Réponds en français et de manière concise.

Contexte:
{context}

Question: {question}

Réponse:"""
    prompt = PromptTemplate.from_template(template)

    def format_docs(docs):
        return "\n\n".join(doc.page_content for doc in docs)

    rag_chain = (
        {"context": retriever | format_docs, "question": RunnablePassthrough()}
        | prompt
        | llm
        | StrOutputParser()
    )

    response = rag_chain.invoke(test_query)
    print(f"\n[Réponse du LLM] :\n{response}\n")
    print("====================================")
    print("   PIPELINE RAG COMPLET VALIDE !    ")
    print("====================================")

if __name__ == "__main__":
    asyncio.run(test_simple_rag())

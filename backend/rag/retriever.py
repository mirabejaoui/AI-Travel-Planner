import os
import glob
from langchain_community.document_loaders import TextLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.vectorstores import FAISS
from langchain_community.embeddings import FastEmbedEmbeddings


def setup_retriever():
    current_dir = os.path.dirname(os.path.abspath(__file__))
    data_dir = os.path.join(current_dir, "..", "data")

    guide_files = sorted(glob.glob(os.path.join(data_dir, "*.txt")))
    if not guide_files:
        print(f"No guide files found in {data_dir}")
        return None

    all_documents = []
    for path in guide_files:
        try:
            loader = TextLoader(path, encoding="utf-8")
            all_documents.extend(loader.load())
        except Exception as e:
            print(f"Failed to load {os.path.basename(path)}: {e}")

    if not all_documents:
        return None

    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=300,
        chunk_overlap=50,
        separators=["\n\n", "\n", " ", ""],
    )
    docs = text_splitter.split_documents(all_documents)

    embeddings = FastEmbedEmbeddings(model_name="BAAI/bge-small-en-v1.5")
    vectorstore = FAISS.from_documents(docs, embeddings)

    cities = [os.path.splitext(os.path.basename(p))[0].replace("_guide", "") for p in guide_files]
    print(f"RAG loaded {len(guide_files)} city guides ({', '.join(cities)}), {len(docs)} chunks total")

    # k=5 to get more relevant passages across multiple city guides
    return vectorstore.as_retriever(search_kwargs={"k": 5})


# Initialize once at import time
retriever = setup_retriever()

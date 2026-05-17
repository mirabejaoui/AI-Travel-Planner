import sys

sys.path.insert(0, ".")

from rag.retriever import retriever  # noqa: E402

tests = [
    ("Paris food", "paris"),
    ("Tokyo transportation", "tokyo"),
    ("Barcelona attractions", "barcelona"),
    ("Dubai souks", "dubai"),
    ("Tunis medina", "tunis"),
]

print()
for query, city in tests:
    docs = retriever.invoke(query)
    combined = " ".join(d.page_content for d in docs).lower()
    status = "OK  " if city in combined else "MISS"
    print(f'  [{status}]  query="{query}" -> "{city}" found: {city in combined}')

print()
print(f"Total chunks in index: {retriever.vectorstore.index.ntotal}")

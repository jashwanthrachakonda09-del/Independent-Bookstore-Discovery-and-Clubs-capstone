#!/usr/bin/env bash
# Runs the automated tests against a LOCAL mongod (never Atlas) with fake embeddings.
#   1) start a local MongoDB on port 27018  (mongod --dbpath ./tmp-data --port 27018)
#   2) bash tests/run-local.sh
export DB_URL="mongodb://127.0.0.1:27018/bookstore_test"
export VECTOR_BACKEND=local EMBEDDING_PROVIDER=fake EMBEDDING_DIMENSIONS=256
export RATE_LIMIT_DISABLED=true MIN_RAG_SCORE=0.5
node --test tests/*.test.js

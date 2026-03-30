#!/bin/bash

# Spatia — AI Interior Design Generator
# Starts both frontend and backend servers

echo ""
echo "🏠 Spatia — AI Interior Design Generator"
echo "========================================="
echo ""

# Check if .env exists in backend
if [ ! -f "backend/.env" ]; then
  echo "⚠️  No backend/.env found."
  echo "   Copying from .env.example..."
  cp backend/.env.example backend/.env
  echo ""
  echo "   ➤ Edit backend/.env and add your API key:"
  echo "     REPLICATE_API_TOKEN=r8_your_token"
  echo "     OR"
  echo "     STABILITY_API_KEY=sk-your_key"
  echo ""
fi

# Install dependencies
echo "📦 Installing backend dependencies..."
cd backend && npm install --silent
cd ..

echo "📦 Installing frontend dependencies..."
cd frontend && npm install --silent
cd ..

echo ""
echo "🚀 Starting servers..."
echo ""

# Start backend in background
cd backend && node server.js &
BACKEND_PID=$!
cd ..

sleep 2

# Start frontend
cd frontend && npm run dev &
FRONTEND_PID=$!
cd ..

echo ""
echo "✅ Servers started!"
echo "   Frontend: http://localhost:5173"
echo "   Backend:  http://localhost:3001"
echo ""
echo "Press Ctrl+C to stop both servers."
echo ""

# Cleanup on exit
trap "echo ''; echo 'Stopping servers...'; kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit" SIGINT SIGTERM

wait

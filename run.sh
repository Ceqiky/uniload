#!/bin/bash
# Запуск веб-қосымшасы UniLoad

SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$SCRIPT_DIR"

if [ ! -d "venv" ]; then
    echo "Виртуалды орта жасалуда (venv)..."
    python3 -m venv venv
    ./venv/bin/pip install -r requirements.txt
fi

if [ ! -f "workload.db" ]; then
    echo "Деректер қорын инициализациялау және нақты деректерді жүктеу..."
    ./venv/bin/python seed_data.py
fi

echo "=========================================================="
echo "  UniLoad — Оқу жүктемесін бөлу ақпараттық жүйесі"
echo "  Сервер іске қосылуда: http://127.0.0.1:5001"
echo "=========================================================="
./venv/bin/python app.py

#!/bin/bash
# Скрипт для создания бесплатного защищенного онлайн-туннеля (HTTPS)
# Позволяет открыть Telegram Mini App на любом iPhone и Android онлайн.

echo "=========================================================="
echo "  UniLoad Online Tunnel Setup (Cloudflare / Ngrok)"
echo "=========================================================="

if command -v cloudflared &> /dev/null; then
    echo "Запуск Cloudflare Tunnel для http://127.0.0.1:5001..."
    echo "Скопируйте полученную https://*.trycloudflare.com ссылку"
    echo "и вставьте её в бота или BotFather (Menu Button WebApp URL)"
    cloudflared tunnel --url http://127.0.0.1:5001
elif command -v ngrok &> /dev/null; then
    echo "Запуск ngrok для http://127.0.0.1:5001..."
    ngrok http 5001
else
    echo "Инструмент туннелирования не установлен."
    echo ""
    echo "Рекомендуемый бесплатный способ (Cloudflare Tunnel - без регистрации):"
    echo "  brew install cloudflared"
    echo "  cloudflared tunnel --url http://127.0.0.1:5001"
    echo ""
    echo "Либо через ngrok:"
    echo "  brew install ngrok"
    echo "  ngrok http 5001"
fi

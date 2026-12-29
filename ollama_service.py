import requests

OLLAMA_BASE_URL = "http://localhost:11434"
MODEL_NAME = "qwen2.5:1.5b"


def check_ollama_status():
    """Checks if Ollama is running locally and if the required model is available."""
    try:
        response = requests.get(f"{OLLAMA_BASE_URL}/api/tags", timeout=3)
        if response.status_code != 200:
            return {"connected": False, "model_available": False, "model": MODEL_NAME}

        data = response.json()
        models = [m.get("name", "") for m in data.get("models", [])]
        model_available = any(MODEL_NAME in m for m in models)

        return {
            "connected": True,
            "model_available": model_available,
            "model": MODEL_NAME,
            "installed_models": models,
        }
    except requests.RequestException:
        return {"connected": False, "model_available": False, "model": MODEL_NAME}


def ask_ollama(user_message):
    """Sends the user's message to the local Ollama model and returns the AI response."""
    url = f"{OLLAMA_BASE_URL}/api/generate"

    # Keep answers concise and natural for voice output
    system_prompt = (
        "You are a helpful, professional, intelligent AI voice assistant. "
        "Keep your responses clear, concise, and natural for spoken conversation. "
        "Avoid using excessive markdown symbols like asterisks or hashtags."
    )

    payload = {
        "model": MODEL_NAME,
        "prompt": user_message,
        "system": system_prompt,
        "stream": False,
    }

    try:
        response = requests.post(url, json=payload, timeout=120)
        response.raise_for_status()
        data = response.json()
        return data.get("response", "").strip()
    except requests.exceptions.ConnectionError:
        raise RuntimeError(
            "Cannot connect to Ollama. Please make sure Ollama is running on your computer."
        )
    except requests.exceptions.Timeout:
        raise RuntimeError("Ollama took too long to respond. Please try again.")
    except requests.RequestException as exc:
        raise RuntimeError(f"Ollama API error: {str(exc)}")
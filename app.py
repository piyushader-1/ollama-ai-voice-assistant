from flask import Flask, jsonify, render_template, request
from database import (
    clear_all_conversations,
    delete_conversation,
    get_all_conversations,
    init_db,
    save_conversation,
)
from ollama_service import MODEL_NAME, ask_ollama, check_ollama_status

app = Flask(__name__)

# Initialize SQLite database on startup
init_db()


@app.route("/")
def index():
    """Serves the main dashboard page."""
    return render_template("index.html", model_name=MODEL_NAME)


@app.route("/api/status", methods=["GET"])
def status():
    """Checks Ollama server connection and model availability."""
    result = check_ollama_status()
    return jsonify(result)


@app.route("/api/chat", methods=["POST"])
def chat():
    """Receives user message, sends it to Ollama, saves to SQLite, and returns AI reply."""
    data = request.get_json(silent=True) or {}
    user_message = data.get("message", "").strip()

    if not user_message:
        return jsonify({"error": "Message cannot be empty."}), 400

    try:
        ai_response = ask_ollama(user_message)
        if not ai_response:
            ai_response = "I received your message, but I did not generate a response."

        conv_id, timestamp = save_conversation(user_message, ai_response)

        return jsonify({
            "id": conv_id,
            "user_message": user_message,
            "ai_response": ai_response,
            "timestamp": timestamp,
        })
    except RuntimeError as err:
        return jsonify({"error": str(err)}), 503
    except Exception as err:
        return jsonify({"error": f"Server error: {str(err)}"}), 500


@app.route("/api/history", methods=["GET"])
def get_history():
    """Returns all saved conversation history."""
    try:
        conversations = get_all_conversations()
        return jsonify({"conversations": conversations})
    except Exception as err:
        return jsonify({"error": f"Database error: {str(err)}"}), 500


@app.route("/api/history/<int:conv_id>", methods=["DELETE"])
def remove_single_history(conv_id):
    """Deletes a single conversation by its ID."""
    try:
        deleted = delete_conversation(conv_id)
        if not deleted:
            return jsonify({"error": "Conversation not found."}), 404
        return jsonify({"success": True, "deleted_id": conv_id})
    except Exception as err:
        return jsonify({"error": f"Database error: {str(err)}"}), 500


@app.route("/api/history", methods=["DELETE"])
def clear_history():
    """Clears all saved conversation history."""
    try:
        clear_all_conversations()
        return jsonify({"success": True, "message": "All conversation history cleared."})
    except Exception as err:
        return jsonify({"error": f"Database error: {str(err)}"}), 500


if __name__ == "__main__":
    print("==============================================")
    print("  Ollama AI Voice Assistant is starting...    ")
    print(f"  Model: {MODEL_NAME}")
    print("  Open:  http://127.0.0.1:5000")
    print("==============================================")
    app.run(host="127.0.0.1", port=5000, debug=True)